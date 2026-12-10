"use client"
import { ObservationMobileView } from "@/components/pwa/ObservationMobileView";
import { RowActionMenu } from "@/components/ui/RowActionMenu";
// @ts-nocheck
// Forced Vercel Deployment: 2026-08-28T15:53:02.733Z

import { CreateObservationModal } from './components/CreateObservationModal';
import { ObservationRegistrationSection } from './components/ObservationRegistrationSection';
import { ObservationDetailDrawer } from './components/ObservationDetailDrawer';
import { ReceivedEvaluationsTab } from './components/ReceivedEvaluationsTab';
import { TTCMDepartmentSummaryTab } from './components/TTCMDepartmentSummaryTab';
import { PrintObservationEvaluationModal } from './components/PrintObservationEvaluationModal';
import { QuickCommentPresets } from './components/QuickCommentPresets';
import { TeacherTargetTracker } from './components/TeacherTargetTracker';
import { TeacherExperienceConfirmModal } from './components/TeacherExperienceConfirmModal';
import { AdminObservationKpiCards } from './components/AdminObservationKpiCards';
import { AdminObservationDashboard } from './components/AdminObservationDashboard';
import { TeacherObservationReportTab } from './components/TeacherObservationReportTab';
import { getSlotChallengeInfo } from '@/app/teacher/ai-growth/actions';
import { getAssignedCreatorTeacherId, isAssignedSlotCreator } from './utils';
import { useCampusTheme, CAMPUS_THEMES, CampusThemeType } from "@/hooks/useCampusTheme";
import { useState, useEffect, useTransition, useMemo, useRef, useCallback } from "react"
import { createPortal } from "react-dom"
import { useRouter, usePathname, useSearchParams } from "next/navigation"
import { Zap, ShieldCheck, Save, Calendar, Clock, MapPin, User, Users, BookOpen, Plus, PlusCircle, Search, X, Check,
  AlertCircle, Trash2, Info, Layers, FileText, ChevronDown, ChevronUp,
  ClipboardList, CheckCircle, Clock3, Building2, Shield, Filter, RotateCcw, SlidersHorizontal, Award,
  Eye, TrendingUp, TrendingDown, Target, Star, Sparkles, CheckSquare, Mail, History, Send, ChevronRight, UserCheck, FileCheck,
  CheckCircle2, XCircle, AlertTriangle, ExternalLink, Bookmark, HelpCircle, ArrowRight, UserPlus, CheckCheck,
  BarChart3, PieChart, Printer, Download, FileSpreadsheet, Edit, LayoutDashboard, Loader2
} from "lucide-react"
import { ACADEMIC_DIVISIONS, normalizeDivisionCode } from "@/config/divisions";

const maxScoresK12 = [1.5, 1.5, 2.0, 2.0, 1.0, 2.0, 3.0, 2.0, 2.0, 2.0, 1.0];
const k12Labels = [
  "Y1: Chuẩn bị giáo án, bám sát kiến thức kỹ năng",
  "Y2: Sử dụng đồ dùng, thiết bị dạy học phù hợp",
  "Y3: Nội dung bài giảng chính xác, khoa học",
  "Y4: Đảm bảo tính hệ thống, trọng tâm bài dạy",
  "Y5: Liên hệ thực tế đời sống, tính giáo dục",
  "Y6: Không đọc chép, hỗ trợ kịp thời học sinh",
  "Y7: Tổ chức học tập chủ động, hợp tác nhóm",
  "Y8: Linh hoạt các khâu, phân phối thời gian hợp lý",
  "Y9: Kết hợp các phương pháp, khuyến khích tư duy",
  "Y10: Đánh giá quá trình học, học sinh nắm vững bài",
  "Y11: Tiết dạy nhuần nhuyễn, sinh động, sáng tạo"
];

const preschoolLabels = [
  "T1: Nội dung bài dạy phù hợp, chính xác",
  "T2: Phương pháp giảng dạy hiệu quả, sáng tạo",
  "T3: Tổ chức hoạt động học tập tích cực",
  "T4: Sử dụng CNTT và phương tiện dạy học",
  "T5: Kết quả học tập và tương tác của học sinh"
];

export const getK12RankingDetails = (scores: number[]) => {
  const sum = Math.round(scores.reduce((a, b) => a + b, 0) * 100) / 100;
  if (sum === 0) {
    return {
      rating: "Chưa xếp loại",
      reason: "Vui lòng chọn điểm các tiêu chí để hệ thống tự động tính điểm và xếp loại tiết dạy.",
      color: "slate"
    };
  }

  const yq1 = scores[0] || 0;
  const yq3 = scores[2] || 0;
  const yq6 = scores[5] || 0;
  const yq7 = scores[6] || 0;

  const maxScores = [1.5, 1.5, 2.0, 2.0, 1.0, 2.0, 3.0, 2.0, 2.0, 2.0, 1.0];
  const failed50 = scores
    .map((s, idx) => (s < maxScores[idx] * 0.5 ? `Y${idx + 1} (${s}/${maxScores[idx]}đ)` : null))
    .filter(Boolean);

  const zeroScores = scores
    .map((s, idx) => (s === 0 ? `Y${idx + 1}` : null))
    .filter(Boolean);

  // Danh sách các tiêu chí chưa đạt Max cho từng mức
  const missingMaxGioi = [
    yq1 < 1.5 ? "Y1 (1.5đ)" : null,
    yq3 < 2.0 ? "Y3 (2.0đ)" : null,
    yq6 < 2.0 ? "Y6 (2.0đ)" : null,
    yq7 < 3.0 ? "Y7 (3.0đ)" : null,
  ].filter(Boolean);

  const missingMaxKha = [
    yq1 < 1.5 ? "Y1 (1.5đ)" : null,
    yq3 < 2.0 ? "Y3 (2.0đ)" : null,
    yq6 < 2.0 ? "Y6 (2.0đ)" : null,
  ].filter(Boolean);

  const missingMaxTB = [
    yq1 < 1.5 ? "Y1 (1.5đ)" : null,
    yq3 < 2.0 ? "Y3 (2.0đ)" : null,
  ].filter(Boolean);

  // 1. Giỏi: sum >= 17, Y1=1.5, Y3=2.0, Y6=2.0, Y7=3.0, không có tiêu chí < 50%
  if (sum >= 17.0 && missingMaxGioi.length === 0 && failed50.length === 0) {
    return {
      rating: "Giỏi",
      reason: `Tổng điểm đạt ${sum.toFixed(2)}/20.00đ (≥ 17.0đ); đạt điểm tối đa (Max) ở cả 4 tiêu chí bắt buộc: Y1 (1.5đ), Y3 (2.0đ), Y6 (2.0đ), Y7 (3.0đ); tất cả các yêu cầu còn lại đều đạt từ 50% điểm tối đa trở lên.`,
      color: "emerald"
    };
  }

  // 2. Khá: sum >= 14, Y1=1.5, Y3=2.0, Y6=2.0, không có tiêu chí < 50%
  if (sum >= 14.0 && missingMaxKha.length === 0 && failed50.length === 0) {
    let note = `Tổng điểm đạt ${sum.toFixed(2)}/20.00đ (≥ 14.0đ); đạt điểm tối đa (Max) ở 3 tiêu chí bắt buộc: Y1 (1.5đ), Y3 (2.0đ), Y6 (2.0đ); các yêu cầu khác đều đạt từ 50% trở lên.`;
    if (sum >= 17.0) {
      const reasons = [];
      if (missingMaxGioi.length > 0) reasons.push(`chưa đạt Max ở ${missingMaxGioi.join(", ")}`);
      if (failed50.length > 0) reasons.push(`có yêu cầu dưới 50%: ${failed50.join(", ")}`);
      note += ` (Hạ từ loại Giỏi xuống Khá do: ${reasons.join("; ")})`;
    }
    return {
      rating: "Khá",
      reason: note,
      color: "sky"
    };
  }

  // 3. Trung bình: sum >= 12, Y1=1.5, Y3=2.0, không có tiêu chí 0đ
  if (sum >= 12.0 && missingMaxTB.length === 0 && zeroScores.length === 0) {
    let note = `Tổng điểm đạt ${sum.toFixed(2)}/20.00đ (≥ 12.0đ); đạt điểm tối đa (Max) ở 2 tiêu chí bắt buộc: Y1 (1.5đ), Y3 (2.0đ) và không có yêu cầu nào bị điểm 0.`;
    if (sum >= 14.0) {
      const reasons = [];
      if (missingMaxKha.length > 0) reasons.push(`chưa đạt Max ở ${missingMaxKha.join(", ")}`);
      if (failed50.length > 0) reasons.push(`có yêu cầu dưới 50%: ${failed50.join(", ")}`);
      note += ` (Hạ xuống loại Trung bình do: ${reasons.join("; ")})`;
    }
    return {
      rating: "Trung bình",
      reason: note,
      color: "amber"
    };
  }

  // 4. Không xếp loại
  let unratedReason = `Tổng điểm đạt ${sum.toFixed(2)}/20.00đ.`;
  if (sum < 12.0) {
    unratedReason += " Điểm tổng kết dưới 12.00 điểm (chưa đạt chuẩn tối thiểu loại Trung bình).";
  } else if (zeroScores.length > 0) {
    unratedReason += ` Có yêu cầu bị điểm 0: ${zeroScores.join(", ")} (theo quy định không được xếp loại khi có tiêu chí 0 điểm).`;
  } else if (missingMaxTB.length > 0) {
    unratedReason += ` Chưa đạt điểm tối đa (Max) ở tiêu chí bắt buộc tối thiểu: ${missingMaxTB.join(", ")} (yêu cầu bắt buộc để đạt loại Trung bình).`;
  } else {
    unratedReason += " Không thỏa mãn điều kiện xếp loại tối thiểu.";
  }

  return {
    rating: "Không xếp loại",
    reason: unratedReason,
    color: "rose"
  };
};

export const getMamNonRankingDetails = (scores: number[]) => {
  const sum = Math.round(scores.reduce((a, b) => a + b, 0) * 100) / 100;
  if (sum === 0) {
    return {
      rating: "Chưa xếp loại",
      reason: "Vui lòng chọn điểm các tiêu chí để hệ thống tự động tính điểm và xếp loại tiết dạy.",
      color: "slate"
    };
  }
  if (sum >= 9.0) {
    return {
      rating: "Tốt",
      reason: `Tổng điểm đạt ${sum.toFixed(2)}/10.00đ (Từ 9.0 điểm trở lên - Đạt chuẩn xếp loại TỐT bậc Mầm non).`,
      color: "emerald"
    };
  }
  if (sum >= 8.0) {
    return {
      rating: "Khá",
      reason: `Tổng điểm đạt ${sum.toFixed(2)}/10.00đ (Từ 8.0 đến dưới 9.0 điểm - Đạt chuẩn xếp loại KHÁ bậc Mầm non).`,
      color: "sky"
    };
  }
  if (sum >= 7.0) {
    return {
      rating: "Đạt",
      reason: `Tổng điểm đạt ${sum.toFixed(2)}/10.00đ (Từ 7.0 đến dưới 8.0 điểm - Đạt chuẩn xếp loại ĐẠT bậc Mầm non).`,
      color: "teal"
    };
  }
  return {
    rating: "Không đạt",
    reason: `Tổng điểm đạt ${sum.toFixed(2)}/10.00đ (Dưới 7.00 điểm - Chưa đạt chuẩn xếp loại tối thiểu bậc Mầm non).`,
    color: "rose"
  };
};

export function getTeacherAllDeptNames(t: any, departments?: any[]): string {
  if (!t) return "";
  const names = new Set<string>();
  if (t.departmentRel?.name) names.add(t.departmentRel.name);
  else if (t.departmentId && departments) {
    const d = departments.find((dept: any) => dept.id === t.departmentId);
    if (d?.name) names.add(d.name);
  }
  if (t.departmentAssignments && Array.isArray(t.departmentAssignments)) {
    t.departmentAssignments.forEach((da: any) => {
      if (da.department?.name) names.add(da.department.name);
      else if (da.departmentId && departments) {
        const d = departments.find((dept: any) => dept.id === da.departmentId);
        if (d?.name) names.add(d.name);
      }
    });
  }
  return Array.from(names).join(", ");
}

export function isTeacherInDepartment(t: any, deptId: string): boolean {
  if (!t || !deptId || deptId === "all") return true;
  if (t.departmentId === deptId) return true;
  if (t.departmentAssignments && Array.isArray(t.departmentAssignments)) {
    return t.departmentAssignments.some((da: any) => da.departmentId === deptId);
  }
  return false;
}

import { 
  createObservationSlot, updateObservationSlot, registerObservation, cancelObservation, getDepartmentTeachers,
  requestObservationSlot, respondToObservationRequest,
  deleteObservationSlot, deleteMultipleObservationSlots, getCreatedCountInMonth, getObservationSlots, triggerSlotReminder,
  approveRegistration, submitEvaluation, updateTeacherObservationTargets, sendPendingEvaluationReminder,
  confirmTeacherExperienceCategory,
  requestReEvaluation, approveReEvaluation, rejectReEvaluation, getReEvaluationRequests,
  createSurpriseObservation, submitSupplementalEvaluation, syncAndReconcileObservationStatuses, acknowledgeAndFeedbackEvaluation
} from "./actions"
import { ReviewSupplementalModal } from "./components/ReviewSupplementalModal"

export function isEvaluationOfficiallyApproved(evaluation: any): boolean {
  if (!evaluation) return false;
  if (evaluation.reEvaluationStatus === "DRAFT") return false;
  if (evaluation.isSupplemental && evaluation.supplementalStatus !== "APPROVED") return false;
  return true;
}

interface TeacherInfo {
  id: string;
  teacherName: string;
  teacherCode: string;
  email: string | null;
  departmentId: string | null;
  campusId: string;
  campus?: any;
  campusCode?: string;
  campusName?: string;
  departmentRel?: any;
  user?: { role: string } | null;
  observerType?: string | null;
  observeeType?: string | null;
  requiredObserved?: number | null;
  observedUnit?: string | null;
  requiredTaught?: number | null;
  taughtUnit?: string | null;
  position?: string | null;
  positions?: any;
  departmentAssignments?: any[];
  targetConfirmed?: boolean;
  targetConfirmedAt?: string | null;
  divisionAssignments?: any[];
  divisionCodes?: string[];
}
interface SubjectInfo { id: string; subjectCode: string; subjectName: string }
interface DeptInfo { id: string; code: string; name: string; divisionCode?: string }
interface CampusInfo { id: string; campusCode: string; campusName: string }
interface ClassInfo { id: string; classCode: string; className: string; level: string; grade: string; campusId: string; academicYearId?: string }

export const isCthsDepartment = (deptNameOrCode: string) => {
  if (!deptNameOrCode) return false;
  const norm = deptNameOrCode
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const raw = deptNameOrCode.toLowerCase().trim();

  return (
    raw.includes("cths") ||
    raw.includes("hdng") ||
    raw.includes("bp_hdng_cths") ||
    norm.includes("cong tac hoc sinh") ||
    norm.includes("hoat dong ngoai gio") ||
    norm.includes("trai nghiem") ||
    norm.includes("to cths") ||
    norm.includes("ban cths") ||
    norm.includes("co van hoc tap") ||
    norm.includes("tam ly hoc duong")
  );
};

export function getSlotCategoryInfo(slot: any): { key: "MAM_NON" | "GVNN_ESL" | "CTHS_WORK" | "K12", label: string, shortCode: string, badgeClass: string } {
  const defaultK12 = {
    key: "K12" as const,
    label: "Khối Phổ thông",
    shortCode: "Khối Phổ thông",
    badgeClass: "bg-emerald-100 text-emerald-900 border-emerald-300 ring-1 ring-emerald-400/30"
  };

  if (!slot) {
    return defaultK12;
  }

  try {
    const subj = (slot?.subjectName || "").toLowerCase();
    const top = (slot?.topic || "").toLowerCase();
    const desc = (slot?.description || "").toLowerCase();
    const teacherName = (slot?.teacher?.teacherName || "").trim();

    // Inspect evaluation if present
    const reg = (slot?.registrations || [])[0];
    const evalComment = reg?.evaluation?.generalComment || "";
    const isWalkthroughEval = evalComment.includes('"criterionScores"') || evalComment.includes('"teacherVoice"') || evalComment.includes('"targetSkills"');

    // 1. Check CTHS Work Log first
    const isCthsLog = evalComment.includes('"CTHS_WORK_LOG"') ||
      slot?.requestOrigin === "CTHS_WORK_LOG" ||
      desc.includes("làm việc tại cơ sở") ||
      desc.includes("công tác học sinh") ||
      desc.includes("tổ cths") ||
      isCthsDepartment(slot?.teacher?.departmentRel?.name || slot?.teacher?.departmentRel?.code || "") ||
      (slot?.targetDeptId && isCthsDepartment(slot?.targetDeptId)) ||
      (slot?.subjectName && isCthsDepartment(slot?.subjectName));

    if (isCthsLog) {
      return { key: "CTHS_WORK", label: "Công tác học sinh (CTHS)", shortCode: "Tổ CTHS", badgeClass: "bg-teal-100 text-teal-900 border-teal-300 ring-1 ring-teal-400/30" };
    }

    // 2. Check Foreign Walkthrough / GVNN
    const isForeignEsl = slot?.requestOrigin === "FOREIGN_WALKTHROUGH" ||
      isWalkthroughEval ||
      desc.includes("dự giờ gvnn") ||
      desc.includes("du gio gvnn") ||
      (desc.includes("gvnn") && (desc.includes("tiếng anh") || desc.includes("foreign") || desc.includes("esl"))) ||
      top.includes("walkthrough") ||
      (top.includes("gvnn") && top.includes("esl")) ||
      (slot?.teacher?.position === "GVNN");

    if (isForeignEsl) {
      return { key: "GVNN_ESL", label: "Giáo viên nước ngoài", shortCode: "GV nước ngoài", badgeClass: "bg-sky-100 text-sky-900 border-sky-300 ring-1 ring-sky-400/30" };
    }

    // 3. Next check Preschool
    const isMN = slot?.level === "Mầm non" ||
      (slot?.grade || "").toLowerCase().includes("mầm non") ||
      (slot?.grade || "").toLowerCase().includes("mẫu giáo") ||
      (slot?.grade || "").toLowerCase().includes("nhà trẻ") ||
      (slot?.teacher?.departmentRel?.blockCM || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mam non") ||
      (slot?.teacher?.departmentRel?.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mam non") ||
      (typeof slot?.className === "string" && (
        slot.className.includes("READY FOR SKY-LINE") ||
        slot.className.includes("WINGS") ||
        slot.className.includes("NEWTON") ||
        slot.className.includes("MONTESSORI")
      ));

    if (isMN) {
      return { key: "MAM_NON", label: "Khối Mầm non", shortCode: "Khối Mầm non", badgeClass: "bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-400/30" };
    }

    // 4. Default to K-12 General Education
    return defaultK12;
  } catch (err) {
    console.error("Error evaluating slot category:", err);
    return defaultK12;
  }
}

export function isMatchPreschoolGrade(classGrade: string, targetGrade: string): boolean {
  if (!targetGrade || targetGrade === "all") return true;
  if (!classGrade) return false;

  const cleanC = (classGrade || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ").toLowerCase().trim();
  const cleanT = (targetGrade || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ").toLowerCase().trim();

  if (cleanC === cleanT) return true;
  if (cleanC.includes(cleanT) || cleanT.includes(cleanC)) return true;

  // Mẫu giáo bé <-> Mầm <-> 3 đến 4 tuổi
  const isBe = (s: string) => s.includes("mau giao be") || s === "mam" || s.includes("3 den 4") || s.includes("3-4");
  if (isBe(cleanC) && isBe(cleanT)) return true;

  // Mẫu giáo nhỡ <-> Chồi <-> 4 đến 5 tuổi
  const isNho = (s: string) => s.includes("mau giao nho") || s === "choi" || s.includes("4 den 5") || s.includes("4-5");
  if (isNho(cleanC) && isNho(cleanT)) return true;

  // Mẫu giáo lớn <-> Lá <-> 5 đến 6 tuổi
  const isLon = (s: string) => s.includes("mau giao lon") || s === "la" || s.includes("5 den 6") || s.includes("5-6");
  if (isLon(cleanC) && isLon(cleanT)) return true;

  // Nhà trẻ <-> 24-36 tháng, 18-24 tháng, 12-18 tháng
  const isNhaTre = (s: string) => s.includes("nha tre") || s.includes("thang");
  if (isNhaTre(cleanC) && isNhaTre(cleanT)) {
    if (cleanT.includes("24-36") || cleanT.includes("24 den 36")) {
      return cleanC.includes("24-36") || cleanC.includes("24 den 36") || cleanC === "nha tre";
    }
    return true;
  }

  return false;
}

interface ObservationClientProps {
  isAdminPage?: boolean
  initialViewMode?: "ADMIN" | "TEACHER"
  isPreschoolPage?: boolean
  initialSlots: any[]
  initialPersonalSlots?: any[]
  currentTeacher?: TeacherInfo | null
  subjects: SubjectInfo[]
  departments: DeptInfo[]
  divisions?: any[]
  teachers: any[]
  campuses: CampusInfo[]
  classes: ClassInfo[]
  initialFilters: { level: string; period: string; grade: string; classId?: string; date: string; month?: string; campusId: string; deptId: string; divisionCode?: string; academicYearId?: string }
  academicYears?: { id: string; name: string; status: string }[]
  selectedYearId?: string
  initialReceivedEvaluations?: any[]
  prefillTkb?: any
}

const CRITERIA_LABELS = [
  "Nội dung bài dạy phù hợp, chính xác",
  "Phương pháp giảng dạy hiệu quả, sáng tạo",
  "Tổ chức hoạt động học tập tích cực",
  "Sử dụng CNTT và phương tiện dạy học",
  "Kết quả học tập và tương tác của học sinh"
]

const RATING_LABELS = ["Tốt", "Khá", "Trung bình", "Yếu"]

const K12_SECTIONS = [
  {
    name: "Tiêu chuẩn 1: Phương tiện (3 điểm)",
    requirements: [
      { 
        id: 1, 
        label: "Yêu cầu 1", 
        max: 1.5, 
        mandatoryFor: ["Giỏi", "Khá", "Trung bình"],
        mandatoryText: "Buộc đạt điểm Max (1.5đ) cho loại Giỏi, Khá, TB",
        text: "Chuẩn bị giáo án tốt, giáo án phải chỉ rõ các hoạt động của trò và thầy, bám sát chuẩn kiến thức, kỹ năng, thể hiện mức độ phù hợp của các hoạt động học với mục tiêu, nội dung và phương pháp dạy học được sử dụng. KH bài dạy thể hiện mức độ rõ ràng, chính xác của mục tiêu, nội dung, sản phẩm, cách thức tổ chức thực hiện mỗi hoạt động học của học sinh." 
      },
      { id: 2, label: "Yêu cầu 2", max: 1.5, text: "Tích cực sử dụng đồ dùng, thiết bị dạy học. Thiết bị, đồ dùng dạy học phải phù hợp với nội dung, phương pháp của kiểu bài lên lớp." }
    ]
  },
  {
    name: "Tiêu chuẩn 2: Nội dung (5 điểm)",
    requirements: [
      { 
        id: 3, 
        label: "Yêu cầu 3", 
        max: 2.0, 
        mandatoryFor: ["Giỏi", "Khá", "Trung bình"],
        mandatoryText: "Buộc đạt điểm Max (2.0đ) cho loại Giỏi, Khá, TB",
        text: "Nội dung bài dạy chính xác, khoa học (bao gồm khoa học bộ môn và phù hợp với quan điểm tư tưởng, lập trường chính trị của Đảng); Hấp dẫn (bao gồm hấp dẫn của nội dung, phương pháp và hình thức giao nhiệm vụ học tập cho học sinh)." 
      },
      { id: 4, label: "Yêu cầu 4", max: 2.0, text: "Bảo đảm tính hệ thống, đủ nội dung theo chuẩn kiến thức, kỹ năng và làm rõ trọng tâm của bài học." },
      { id: 5, label: "Yêu cầu 5", max: 1.0, text: "Liên hệ với thực tế đời sống và sản xuất (nếu có). Nội dung liên hệ thực tế có tính giáo dục và gắn với nội dung bài dạy." }
    ]
  },
  {
    name: "Tiêu chuẩn 3: Phương pháp (9 điểm)",
    requirements: [
      { 
        id: 6, 
        label: "Yêu cầu 6", 
        max: 2.0, 
        mandatoryFor: ["Giỏi", "Khá"],
        mandatoryText: "Buộc đạt điểm Max (2.0đ) cho loại Giỏi, Khá",
        text: "Không dạy học theo lối 'đọc chép', áp đặt đối với học sinh. Thể hiện khả năng quan sát, theo dõi, phát hiện kịp thời những khó khăn của học sinh." 
      },
      { 
        id: 7, 
        label: "Yêu cầu 7", 
        max: 3.0, 
        mandatoryFor: ["Giỏi"],
        mandatoryText: "Buộc đạt điểm Max (3.0đ) cho loại Giỏi",
        text: "Tổ chức học sinh học tập tích cực, chủ động, phù hợp với từng đối tượng trong lớp. Khuyến khích học sinh hợp tác, giúp đỡ nhau khi thực hiện nhiệm vụ học tập. Học sinh được tham gia xây dựng bài và phát huy trí lực tốt, hứng thú học tập, không khí lớp học thân thiện." 
      },
      { id: 8, label: "Yêu cầu 8", max: 2.0, text: "Thực hiện linh hoạt các khâu lên lớp, phân phối thời gian hợp lý (đúng quy trình theo YCCD của CT2018). Dành thời gian thích hợp để củng cố, luyện tập nhằm khắc sâu trọng tâm bài học." },
      { id: 9, label: "Yêu cầu 9", max: 2.0, text: "Kết hợp tốt các phương pháp trong hoạt động dạy và học. Học sinh tiếp nhận, sẵn sàng, chủ động, sáng tạo, hợp tác thực hiện các nhiệm vụ, tích cực trong trình bày, thảo luận về kết quả thực hiện nhiệm vụ." }
    ]
  },
  {
    name: "Tiêu chuẩn 4: Kết quả (3 điểm)",
    requirements: [
      { id: 10, label: "Yêu cầu 10", max: 2.0, text: "Mức độ phù hợp, đúng đắn, chính xác của phương án kiểm tra, đánh giá trong quá trình tổ chức hoạt động dạy và học. Học sinh hiểu bài, dễ nhớ, nắm vững trọng tâm, biết vận dụng kiến thức. Tạo điều kiện để học sinh ghi chép bài đầy đủ." },
      { id: 11, label: "Yêu cầu 11", max: 1.0, text: "Tiết dạy nhuần nhuyễn, hấp dẫn, gây ấn tượng và có tính sáng tạo." }
    ]
  }
];

const MAMNON_SECTIONS = [
  {
    name: "1. Chuẩn bị cho hoạt động (2 điểm)",
    requirements: [
      { id: 1, label: "Yêu cầu 1", max: 1.0, text: "Mục tiêu hoạt động phù hợp với độ tuổi và phù hợp với khả năng của trẻ." },
      { id: 2, label: "Yêu cầu 2", max: 0.5, text: "Các phương tiện dạy học kích thích trẻ hoạt động." },
      { id: 3, label: "Yêu cầu 3", max: 0.5, text: "GV tận dụng các sản phẩm do trẻ làm ra để trẻ được hoạt động." }
    ]
  },
  {
    name: "2. Nội dung hoạt động (3 điểm)",
    requirements: [
      { id: 4, label: "Yêu cầu 4", max: 0.5, text: "Khuyến khích trẻ tham gia hoạt động giáo dục bằng vận động thân thể và các giác quan dưới nhiều hình thức khác nhau." },
      { id: 5, label: "Yêu cầu 5", max: 0.5, text: "Đảm bảo tính chính xác về mặt kiến thức, kỹ năng." },
      { id: 6, label: "Yêu cầu 6", max: 0.5, text: "Kiến thức có hệ thống, gần gũi với cuộc sống thực của trẻ." },
      { id: 7, label: "Yêu cầu 7", max: 0.5, text: "Thiết kế các hoạt động cho trẻ hợp lý, đảm bảo tính phát triển, phù hợp với đặc điểm nhận thức và khả năng tư duy của trẻ." },
      { id: 8, label: "Yêu cầu 8", max: 0.5, text: "Nội dung tích hợp nhẹ nhàng, phù hợp." },
      { id: 9, label: "Yêu cầu 9", max: 0.5, text: "GV hướng dẫn rõ ràng, ngắn gọn, chính xác. GV gợi ý, dẫn dắt trẻ tìm ra câu trả lời, luôn tạo cơ hội cho trẻ tham gia hoạt động." }
    ]
  },
  {
    name: "3. Phương pháp và hình thức tổ chức (3 điểm)",
    requirements: [
      { id: 10, label: "Yêu cầu 10", max: 1.0, text: "Tùy theo từng loại hình tổ chức hoạt động, GV kết hợp các phương pháp một cách linh hoạt và thành thạo. Phân bổ thời gian cho các hoạt động hợp lý." },
      { id: 11, label: "Yêu cầu 11", max: 0.5, text: "Giáo viên tổ chức, điều khiển, hỗ trợ đúng lúc, không làm thay trẻ. Khuyến khích tương tác giữa trẻ với trẻ." },
      { id: 12, label: "Yêu cầu 12", max: 0.5, text: "GV đưa ra những tình huống có vấn đề phù hợp, đúng lúc để tạo hứng thú và kích thích trẻ hoạt động." },
      { id: 13, label: "Yêu cầu 13", max: 0.5, text: "Bao quát lớp tốt, lắng nghe trẻ, khen ngợi trẻ kịp thời. GV có thái độ nhẹ nhàng tình cảm, lôi cuốn trẻ." },
      { id: 14, label: "Yêu cầu 14", max: 0.5, text: "Sử dụng các phương tiện tiện dạy học đạt hiệu quả. Có đa dạng các hình thức cho trẻ hoạt động." }
    ]
  },
  {
    name: "4. Kết quả trên trẻ (2 điểm)",
    requirements: [
      { id: 15, label: "Yêu cầu 15", max: 0.5, text: "Trẻ tích cực, hứng thú trên giờ học." },
      { id: 16, label: "Yêu cầu 16", max: 0.5, text: "Trẻ có nhiều cơ hội để khám phá." },
      { id: 17, label: "Yêu cầu 17", max: 0.5, text: "Mọi trẻ đều được GV hỗ trợ và được tham gia hoạt động." },
      { id: 18, label: "Yêu cầu 18", max: 0.5, text: "Trẻ tự chuẩn bị đồ dùng để hoạt động, GV không làm thay cho trẻ." }
    ]
  }
];

const calculateMamNonRanking = (scores: number[]) => {
  const sum = scores.reduce((a: number, b: number) => a + b, 0);
  if (sum >= 9.0) return "Tốt";
  if (sum >= 8.0) return "Khá";
  if (sum >= 7.0) return "Đạt";
  return "Không đạt";
};

const RATING_COLORS: Record<string, string> = {
  "Tốt": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Giỏi": "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Khá": "bg-sky-50 text-sky-700 border-sky-200",
  "Trung bình": "bg-amber-50 text-amber-700 border-amber-200",
  "Đạt": "bg-teal-50 text-teal-700 border-teal-200",
  "Không đạt": "bg-rose-50 text-rose-700 border-rose-200",
  "Không xếp loại": "bg-rose-50 text-rose-700 border-rose-200",
  "Yếu": "bg-rose-50 text-rose-700 border-rose-200"
}

// Generate consistent avatar color based on name
const getAvatarGradient = (name: string) => {
  const gradients = [
    "from-teal-500 to-emerald-600",
    "from-sky-500 to-blue-600",
    "from-teal-600 to-emerald-600",
    "from-amber-500 to-amber-600",
    "from-rose-500 to-pink-600",
    "from-cyan-500 to-teal-600",
  ];
  let hash = 0;
  for (let i = 0; i < (name || "").length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return gradients[Math.abs(hash) % gradients.length];
};


const mapTabToMainTab = (tab: string | null | undefined, isDefaultAdmin = false): "admin_dashboard" | "my_schedule" | "overview_slots" | "evaluations" | "teacher_report" | "ttcm_summary" | "re_evaluations" => {
  if (!tab) return isDefaultAdmin ? "admin_dashboard" : "my_schedule";
  if (tab === "admin_dashboard" || tab === "dashboard" || tab === "dieu-hanh") return "admin_dashboard";
  if (tab === "my_schedule" || tab === "my-schedule" || tab === "lich-day" || tab === "schedule") return "my_schedule";
  if (tab === "overview_slots" || tab === "tong-quan" || tab === "overview" || tab === "slots" || tab === "danh-sach" || tab === "dang-ky-du-gio" || tab === "dang-ky" || tab === "register_request") return "overview_slots";
  if (tab === "evaluations" || tab === "evaluation" || tab === "danh-gia") return "evaluations";
  if (tab === "teacher_report" || tab === "report" || tab === "bao-cao" || tab === "thong-ke" || tab === "bao-cao-thong-ke") return "teacher_report";
  if (tab === "ttcm_summary" || tab === "ttcm" || tab === "theo-doi-tong-hop" || tab === "tong-hop-ttcm" || tab === "to-chuyen-mon") return "ttcm_summary";
  if (tab === "re_evaluations" || tab === "re-evaluations" || tab === "xet-duyet" || tab === "xet-duyet-danh-gia-lai") return "re_evaluations";
  return isDefaultAdmin ? "admin_dashboard" : "my_schedule";
};

const formatDeptName = (name: string | null | undefined): string => {
  if (!name) return "Tổ chuyên môn";
  const trimmed = name.trim();
  if (trimmed.toLowerCase().startsWith("tổ ")) return trimmed;
  return "Tổ " + trimmed;
};

const isPreschoolDepartment = (deptNameOrCode: string) => {
  if (!deptNameOrCode) return false;
  const norm = deptNameOrCode
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  const raw = deptNameOrCode.toLowerCase().trim();

  return (
    raw.includes("bghmn") ||
    raw.includes("bgh mn") ||
    raw.includes("bgh_mn") ||
    raw.includes("to_tactq_mn") ||
    norm.includes("bghmn") ||
    norm.includes("bgh mn") ||
    norm.includes("ban giam hieu mam non") ||
    norm.includes("mau giao be") ||
    norm.includes("mau giao nho") ||
    norm.includes("mau giao lon") ||
    norm.includes("nha tre") ||
    norm.includes("mam non") ||
    norm.includes("ta mam non") ||
    norm === "mgb" ||
    norm === "mgn" ||
    norm === "mgl" ||
    norm === "nt" ||
    norm.includes("to mau giao") ||
    norm.includes("to nha tre")
  );
};

const getKhacChuyenDeSubjectId = (subjectsList: any[]) => {
  const found = subjectsList.find((s: any) => {
    const name = (s.subjectName || "").toLowerCase().trim();
    const norm = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return (
      name === "chủ đề/chuyên đề" ||
      name === "chủ đề / chuyên đề" ||
      norm === "chu de/chuyen de" ||
      norm === "chu de / chuyen de" ||
      name === "khác/chuyên đề" ||
      name === "khác / chuyên đề" ||
      name === "môn học khác / chuyên đề" ||
      norm === "khac/chuyen de" ||
      norm === "khac / chuyen de" ||
      (norm.includes("chu de") && norm.includes("chuyen de")) ||
      (norm.includes("khac") && norm.includes("chuyen de"))
    );
  });
  return found ? found.id : "Chủ đề/Chuyên đề";
};

const isSurpriseSlot = (slot: any) => {
  if (!slot) return false;
  return (
    slot.requestOrigin === "SURPRISE" ||
    (typeof slot.description === "string" && (slot.description.includes("[SURPRISE]") || slot.description.toLowerCase().includes("dự giờ đột xuất"))) ||
    (typeof slot.topic === "string" && slot.topic.toLowerCase().includes("đột xuất"))
  );
};

const isSlotExpired = (slot: any, todayStart: Date) => {
  if (!slot) return true;
  if (slot.status === "EXPIRED") return true;
  if (!slot.date) return false;
  const slotDate = new Date(slot.date);
  if (isNaN(slotDate.getTime())) return false;
  return slotDate < todayStart;
};

const formatEvalDateTimeVi = (dateVal: string | Date | undefined | null) => {
  if (!dateVal) return "";
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return "";
  const time = d.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  const date = d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `${time} ngày ${date}`;
};

const getSlotMonthStatus = (dateValue: string | Date | undefined | null): "CURRENT" | "PAST" | "FUTURE" => {
  if (!dateValue) return "CURRENT";
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();
  
  let slotYear = currentYear;
  let slotMonth = currentMonth;
  
  if (typeof dateValue === "string" && dateValue.includes("-")) {
    const parts = dateValue.split("T")[0].split("-");
    if (parts.length >= 2) {
      slotYear = parseInt(parts[0], 10);
      slotMonth = parseInt(parts[1], 10) - 1;
    }
  } else {
    const d = new Date(dateValue);
    if (!isNaN(d.getTime())) {
      slotYear = d.getFullYear();
      slotMonth = d.getMonth();
    }
  }
  
  if (slotYear < currentYear || (slotYear === currentYear && slotMonth < currentMonth)) {
    return "PAST";
  }
  if (slotYear > currentYear || (slotYear === currentYear && slotMonth > currentMonth)) {
    return "FUTURE";
  }
  return "CURRENT";
};

export function ObservationClient(props: ObservationClientProps) {
  const {
    initialSlots = [],
    initialPersonalSlots = [],
    currentTeacher = null,
    subjects = [],
    departments = [],
    divisions = [],
    teachers = [],
    campuses = [],
    classes = [],
    initialFilters = {} as any,
    academicYears = [],
    selectedYearId,
    initialReceivedEvaluations = []
  } = props;

  const isMamNonTeacher = typeof props.isPreschoolPage === "boolean"
    ? props.isPreschoolPage
    : (
        currentTeacher?.user?.role === "GV_MN" || 
        currentTeacher?.user?.role === "BGH_MN" ||
        (currentTeacher?.departmentRel?.blockCM || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mam non")
      );

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const activeTabParam = searchParams.get("tab") || "dang-ky"
  const fileInputRef = useRef<HTMLInputElement>(null)

  const isAdminRoute = (typeof pathname === "string" && pathname.startsWith("/admin")) || props.isAdminPage || false;

  // Tự động nhận diện theme cơ sở theo biên chế của Giáo viên:
  // Hill <=> CS4 | Global <=> CS3 | Hệ thống <=> CS1, CS2, CS5 (hoặc mặc định)
  const teacherCampusIdentifier = 
    currentTeacher?.campus?.campusCode || 
    currentTeacher?.campus?.campusName || 
    (currentTeacher as any)?.campusCode || 
    (currentTeacher as any)?.campusName || 
    currentTeacher?.campusId || "";
  const detectedCampusTheme = useCampusTheme(teacherCampusIdentifier);
  const campusTheme = detectedCampusTheme;

  // Header Portal: Render các controls Giáo viên, Cơ sở và Chế độ lên trên cùng dòng SQMS
  const [headerPortalEl, setHeaderPortalEl] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const findSlot = () => {
      const el = document.getElementById("teacher-top-header-slot");
      if (el) setHeaderPortalEl(el);
    };
    findSlot();
    const timer = setTimeout(findSlot, 100);
    return () => clearTimeout(timer);
  }, []);

  const [viewMode, setViewMode] = useState<"ADMIN" | "TEACHER">(() => {
    if (props.initialViewMode) return props.initialViewMode;
    if (isAdminRoute || props.isAdminPage) return "ADMIN";
    return "TEACHER";
  });

  const [slots, setSlots] = useState(initialSlots)
  const [personalSlots, setPersonalSlots] = useState<any[]>(props.initialPersonalSlots || initialSlots)

  useEffect(() => {
    if (props.initialPersonalSlots) {
      setPersonalSlots(props.initialPersonalSlots);
    }
  }, [props.initialPersonalSlots])
  const [activeTab, setActiveTab] = useState(activeTabParam)
  const [drawerSlot, setDrawerSlot] = useState<any | null>(null);
  
  // Re-evaluation States
  const [reEvalModal, setReEvalModal] = useState<{ registration: any; slot: any } | null>(null)
  const [reEvalReason, setReEvalReason] = useState("")
  const [reEvalError, setReEvalError] = useState<string | null>(null)
  const [reEvalSubmitting, setReEvalSubmitting] = useState(false)
  const [adminReEvalModal, setAdminReEvalModal] = useState<{ request: any; action: "approve" | "reject" } | null>(null)
  const [adminReEvalNote, setAdminReEvalNote] = useState("")
  const [adminReEvalSubmitting, setAdminReEvalSubmitting] = useState(false)
  const [reEvalFilterStatus, setReEvalFilterStatus] = useState<"ALL" | "REQUESTED" | "APPROVED" | "REJECTED" | "COMPLETED">("ALL")
  const [reEvalSearchQuery, setReEvalSearchQuery] = useState("")

  // Supplemental Evaluation States
  const [isSupplementalEval, setIsSupplementalEval] = useState(false)
  const [supplementalReasonText, setSupplementalReasonText] = useState("")
  const [reviewSupplementalModal, setReviewSupplementalModal] = useState<{ slot: any; registration: any } | null>(null)

  const [isPending, startTransition] = useTransition()
  const [isSearching, setIsSearching] = useState(false)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [creationMode, setCreationMode] = useState<"TEACHER_OPEN" | "CAMPUS_SCHEDULE" | "OBSERVER_REQUEST" | "SURPRISE" | "ASSIGNED">("TEACHER_OPEN")
  const [linkedTkbSlotId, setLinkedTkbSlotId] = useState<string>("")
  const [selectedTeachingPlanLink, setSelectedTeachingPlanLink] = useState<any>(null)

  const minAllowedDate = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}-01`;
  }, []);

  // Surprise Observation States
  const [surpriseDeptId, setSurpriseDeptId] = useState<string>("")
  const [surpriseTeacherId, setSurpriseTeacherId] = useState<string>("")
  const [surpriseCampusId, setSurpriseCampusId] = useState<string>("")
  const [surpriseClassId, setSurpriseClassId] = useState<string>("")
  const [surpriseClassName, setSurpriseClassName] = useState<string>("")
  const isPreschoolPageExplicit = props.isPreschoolPage === true;
  const [surpriseSubjectId, setSurpriseSubjectId] = useState<string>(() => isPreschoolPageExplicit ? getKhacChuyenDeSubjectId(subjects) : "")
  const [surpriseSubjectName, setSurpriseSubjectName] = useState<string>(() => isPreschoolPageExplicit ? "Chủ đề/Chuyên đề" : "")
  const [surpriseLevel, setSurpriseLevel] = useState<string>(() => isPreschoolPageExplicit ? "Mầm non" : "Phổ thông K-12")
  const [surpriseGrade, setSurpriseGrade] = useState<string>(() => isPreschoolPageExplicit ? "Mầm non" : "Khối 10")
  const [surpriseTopic, setSurpriseTopic] = useState<string>("")
  const [surpriseDate, setSurpriseDate] = useState<string>(() => new Date().toISOString().split("T")[0])
  const [surprisePeriod, setSurprisePeriod] = useState<string>("Tiết 1")
  const [surpriseRoom, setSurpriseRoom] = useState<string>("Phòng học")
  const [surpriseScoresK12, setSurpriseScoresK12] = useState<number[]>(() => Array(11).fill(0))
  const [surpriseScoresMN, setSurpriseScoresMN] = useState<number[]>(() => Array(18).fill(0))
  const [surpriseStrengths, setSurpriseStrengths] = useState<string>("")
  const [surpriseImprovements, setSurpriseImprovements] = useState<string>("")
  const [surpriseGeneral, setSurpriseGeneral] = useState<string>("")
  const [surpriseOverall, setSurpriseOverall] = useState<string>("")
  const [surpriseSubmitting, setSurpriseSubmitting] = useState<boolean>(false)

  // Request Observation Form States
  const [reqCampusId, setReqCampusId] = useState("")
  const [reqDeptId, setReqDeptId] = useState("")
  const [reqTeacherId, setReqTeacherId] = useState("")
  const [reqSubjectId, setReqSubjectId] = useState("")
  const [reqLevel, setReqLevel] = useState("")
  const [reqGrade, setReqGrade] = useState("")
  const [reqClassId, setReqClassId] = useState("")
  const [reqDate, setReqDate] = useState("")
  const [reqPeriod, setReqPeriod] = useState("Tiết 1")
  const [reqTopic, setReqTopic] = useState("")
  const [reqNotes, setReqNotes] = useState("")
  const [declineReason, setDeclineReason] = useState("")
  const [decliningSlotId, setDecliningSlotId] = useState<string | null>(null)
  const [registerDetailSlot, setRegisterDetailSlot] = useState<any | null>(null)
  const [historySlot, setHistorySlot] = useState<any | null>(null);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [printModalSlot, setPrintModalSlot] = useState<{ slot: any; registration: any } | null>(null);
  const [evalDraftSavedAt, setEvalDraftSavedAt] = useState<Date | null>(null);
  const [hasEvalDraft, setHasEvalDraft] = useState<boolean>(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null)
  const [highlightedSlotId, setHighlightedSlotId] = useState<string | null>(null)
  const [selectedSlotIds, setSelectedSlotIds] = useState<string[]>([])
  const [isDeletingBulk, setIsDeletingBulk] = useState<boolean>(false)
  const [isSyncingStatuses, setIsSyncingStatuses] = useState<boolean>(false)

  const handleSyncStatuses = async () => {
    if (isSyncingStatuses) return;
    setIsSyncingStatuses(true);
    try {
      const res = await syncAndReconcileObservationStatuses();
      if (res.success) {
        showToast(res.message || "Đã rà soát & cập nhật trạng thái thành công!", "success");
        refreshSlots();
      } else {
        showToast(res.error || "Không thể đồng bộ trạng thái!", "error");
      }
    } catch (e: any) {
      showToast(e.message || "Lỗi khi đồng bộ!", "error");
    } finally {
      setIsSyncingStatuses(false);
    }
  };

  // Filter states
  const [filterSchoolBlock, setFilterSchoolBlock] = useState("all");
  const [selectedEvalMonth, setSelectedEvalMonth] = useState('ALL');
  const [showCreateActionMenu, setShowCreateActionMenu] = useState(false)
  const createActionBtnRef = useRef<HTMLButtonElement | null>(null)
  const [createMenuPos, setCreateMenuPos] = useState<{ top: number; right: number }>({ top: 120, right: 24 })
  const toggleCreateActionMenu = () => {
    setShowCreateActionMenu((prev) => {
      const next = !prev
      if (next && createActionBtnRef.current && typeof window !== "undefined") {
        const rect = createActionBtnRef.current.getBoundingClientRect()
        setCreateMenuPos({
          top: Math.round(rect.bottom + 8),
          right: Math.max(12, Math.round(window.innerWidth - rect.right))
        })
      }
      return next
    })
  };
  const [activeMainTab, setActiveMainTab] = useState<"admin_dashboard" | "register_request" | "overview_slots" | "my_schedule" | "evaluations" | "teacher_report" | "ttcm_summary" | "re_evaluations">(() => mapTabToMainTab(searchParams.get("tab"), (props.isAdminPage || (typeof pathname === "string" && pathname.startsWith("/admin")))));
  const [myScheduleSubTab, setMyScheduleSubTab] = useState<"register" | "all" | "taught" | "observed" | "requests">("all");
  type FilterTab = "all" | "self_open" | "assigned" | "expired" | "gbm_request" | "my_dept" | "other_dept";
  const [activeFilterTab, setActiveFilterTab] = useState<FilterTab>("all");
  const [taughtOriginFilter, setTaughtOriginFilter] = useState<"all" | "PLAN" | "SURPRISE" | "ASSIGNED">("all");
  const [taughtCategoryFilter, setTaughtCategoryFilter] = useState<"all" | "MN" | "PT">("all");
  const [remindingRegId, setRemindingRegId] = useState<string | null>(null);
  const [remindingSlotId, setRemindingSlotId] = useState<string | null>(null);
  const [remindedRegIds, setRemindedRegIds] = useState<Record<string, boolean>>({});
  const [expandedTaughtSlots, setExpandedTaughtSlots] = useState<Record<string, boolean>>({});
  const [remindFeedback, setRemindFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const handleRemindSingleObserver = async (regId: string, regName: string) => {
    if (remindingRegId || remindingSlotId) return;
    setRemindingRegId(regId);
    setRemindFeedback(null);
    try {
      const res = await sendPendingEvaluationReminder(regId);
      if (res.success) {
        setRemindedRegIds((prev) => ({ ...prev, [regId]: true }));
        setRemindFeedback({ type: "success", message: `Đã gửi email nhắc đánh giá tới Thầy/Cô ${regName}.` });
      } else {
        setRemindFeedback({ type: "error", message: res.error || "Gửi email nhắc thất bại." });
      }
    } catch {
      setRemindFeedback({ type: "error", message: "Có lỗi kết nối khi gửi email nhắc nhở." });
    } finally {
      setRemindingRegId(null);
    }
  };

  const handleRemindAllPendingInSlot = async (slot: any, pendingRegs: any[]) => {
    if (remindingRegId || remindingSlotId || pendingRegs.length === 0) return;
    setRemindingSlotId(slot.id);
    setRemindFeedback(null);
    let sentCount = 0;
    let failCount = 0;
    const newlyReminded: Record<string, boolean> = {};
    for (const reg of pendingRegs) {
      try {
        const res = await sendPendingEvaluationReminder(reg.id);
        if (res.success) {
          sentCount += 1;
          newlyReminded[reg.id] = true;
        } else {
          failCount += 1;
        }
      } catch {
        failCount += 1;
      }
    }
    if (Object.keys(newlyReminded).length > 0) {
      setRemindedRegIds((prev) => ({ ...prev, ...newlyReminded }));
    }
    if (sentCount > 0 && failCount === 0) {
      setRemindFeedback({ type: "success", message: `Đã gửi email nhắc đánh giá tới ${sentCount} giáo viên dự giờ.` });
    } else if (sentCount > 0) {
      setRemindFeedback({ type: "error", message: `Đã gửi ${sentCount}/${pendingRegs.length} email (${failCount} thất bại).` });
    } else {
      setRemindFeedback({ type: "error", message: "Không thể gửi email nhắc nhở. Vui lòng thử lại." });
    }
    setRemindingSlotId(null);
  };
  const [observedOriginFilter, setObservedOriginFilter] = useState<"all" | "PLAN" | "SURPRISE" | "ASSIGNED">("all");
  const [observedCategoryFilter, setObservedCategoryFilter] = useState<"all" | "GVNN" | "MN" | "PT">("all");
  const [sendEmailNotif, setSendEmailNotif] = useState<boolean>(true);
  const [selectedEmailTeacherIds, setSelectedEmailTeacherIds] = useState<string[]>([]);

  // Filter teachers belonging ONLY to current logged-in teacher's department
  const myDeptTeachers = useMemo(() => {
    if (!currentTeacher?.departmentId) return teachers;
    return teachers.filter((t: any) => t.departmentId === currentTeacher.departmentId);
  }, [teachers, currentTeacher?.departmentId]);

  useEffect(() => {
    if (myDeptTeachers.length > 0 && selectedEmailTeacherIds.length === 0) {
      setSelectedEmailTeacherIds(myDeptTeachers.map((t: any) => t.id));
    }
  }, [myDeptTeachers]);

  const [filterLevel, setFilterLevel] = useState(initialFilters.level || "all")
  const [filterGrade, setFilterGrade] = useState(initialFilters.grade || "all")
  const [filterPeriod, setFilterPeriod] = useState(initialFilters.period || "all")
  const [filterDate, setFilterDate] = useState(initialFilters.date || "")
  const [filterMonth, setFilterMonth] = useState<string>(initialFilters.month || "all");
  const [filterCampusId, setFilterCampusId] = useState(initialFilters.campusId || "all")
  const [filterDeptId, setFilterDeptId] = useState(initialFilters.deptId || "all")
  const [filterDivisionCode, setFilterDivisionCode] = useState(initialFilters.divisionCode || "all")
  const [filterClassId, setFilterClassId] = useState(initialFilters.classId || "all")
  const [filterAcademicYearId, setFilterAcademicYearId] = useState(initialFilters.academicYearId || selectedYearId || "")

  // Active academic year definition to prevent ReferenceError
  const activeAcademicYear = useMemo(() => {
    const safeYears = Array.isArray(academicYears) ? academicYears : [];
    if (safeYears.length === 0) return null;
    return safeYears.find((y: any) => y.id === filterAcademicYearId) || safeYears.find((y: any) => y.status === "ACTIVE") || safeYears[0] || null;
  }, [academicYears, filterAcademicYearId]);

  useEffect(() => {
    if (!initialFilters.month && typeof window !== "undefined") {
      const stored = localStorage.getItem("skyline_du_gio_filter_month");
      if (stored && stored !== "all") {
        setFilterMonth(stored);
      }
    }
  }, [initialFilters.month]);

  const handleMonthChange = (newMonth: string) => {
    setFilterMonth(newMonth);
    if (typeof window !== "undefined") {
      if (newMonth && newMonth !== "all") {
        localStorage.setItem("skyline_du_gio_filter_month", newMonth);
      } else {
        localStorage.removeItem("skyline_du_gio_filter_month");
      }
    }
  };

  // Tìm kiếm tiết dạy theo Họ tên Giáo viên hoặc Mã SKL
  const [searchTeacherQuery, setSearchTeacherQuery] = useState("")
  const [myScheduleSearchQuery, setMyScheduleSearchQuery] = useState("")

  const matchTeacherSearch = useCallback((slot: any, query: string) => {
    if (!query || !query.trim()) return true;
    const cleanQ = query.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");

    // Tìm kiếm chính xác theo GIÁO VIÊN DẠY của tiết học (Cột GIÁO VIÊN)
    const t = slot.teacher;
    const tName = (t?.teacherName || slot.teacherName || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ");
    const tCode = (t?.teacherCode || slot.teacherCode || "").toLowerCase().trim();

    // 1. So khớp theo Mã SKL / Mã định danh của GV dạy
    if (tCode && (tCode === cleanQ || tCode.includes(cleanQ) || cleanQ.includes(tCode))) {
      return true;
    }

    // 2. So khớp theo Họ tên GV dạy
    if (tName && (tName === cleanQ || tName.includes(cleanQ))) {
      return true;
    }

    return false;
  }, []);

  // Lọc 1 hay nhiều điều kiện kết hợp cho chính xác 100% (Tháng, Cơ sở, Tổ CM, Bậc học, Tiết dạy, Họ tên/Mã SKL)
  const matchAdvancedFilters = useCallback((slot: any) => {
    if (!slot) return false;

    // 1. Lọc theo Tháng (filterMonth)
    if (filterMonth && filterMonth !== "all") {
      const slotD = new Date(slot.date);
      if (!isNaN(slotD.getTime())) {
        const y = slotD.getFullYear();
        const m = (slotD.getMonth() + 1).toString().padStart(2, "0");
        const ym = `${y}-${m}`;
        if (ym !== filterMonth) return false;
      }
    }

    // 2. Lọc theo Ngày cụ thể (filterDate)
    if (filterDate) {
      const slotDateStr = typeof slot.date === "string" ? slot.date.split("T")[0] : new Date(slot.date).toISOString().split("T")[0];
      const targetDateStr = filterDate.split("T")[0];
      if (slotDateStr !== targetDateStr) return false;
    }

    // 3. Lọc theo Cơ sở (filterCampusId)
    if (filterCampusId && filterCampusId !== "all") {
      const targetCampus = campuses.find((c: any) => c.id === filterCampusId || c.campusCode === filterCampusId);
      const targetId = filterCampusId.toLowerCase();
      const targetCode = (targetCampus?.campusCode || "").toLowerCase();
      const targetName = (targetCampus?.campusName || "").toLowerCase();

      const slotCampusId = (slot.campusId || slot.teacher?.campusId || slot.teacher?.campus?.id || "").toLowerCase();
      const slotCampusCode = (slot.teacher?.campus?.campusCode || "").toLowerCase();
      const slotCampusName = (slot.campusName || slot.teacher?.campus?.campusName || "").toLowerCase();

      const matchId = (slotCampusId && (slotCampusId === targetId || (targetCode && slotCampusId === targetCode)));
      const matchCode = (slotCampusCode && (slotCampusCode === targetId || (targetCode && slotCampusCode === targetCode)));
      const matchName = targetName && slotCampusName && (slotCampusName.includes(targetName) || targetName.includes(slotCampusName));

      if (!matchId && !matchCode && !matchName) return false;
    }

    // 4. Lọc theo Tổ chuyên môn (filterDeptId)
    if (filterDeptId && filterDeptId !== "all") {
      const hostDeptId = slot.teacher?.departmentId;
      const targetDeptId = slot.targetDeptId;
      const hostDeptRelId = slot.teacher?.departmentRel?.id;
      const hasAssignment = Array.isArray(slot.teacher?.departmentAssignments) &&
        slot.teacher.departmentAssignments.some((da: any) => da.departmentId === filterDeptId);

      if (hostDeptId !== filterDeptId && targetDeptId !== filterDeptId && hostDeptRelId !== filterDeptId && !hasAssignment) {
        return false;
      }
    }

    // 5. Lọc theo Bậc học (filterLevel)
    if (filterLevel && filterLevel !== "all") {
      const slotLevel = (slot.level || "").trim();
      const slotDeptName = (slot.teacher?.departmentRel?.name || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const slotDeptBlock = ((slot.teacher?.departmentRel as any)?.blockCM || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

      if (filterLevel === "Phổ thông K-12") {
        const isK12 = ["Tiểu học", "THCS", "THPT", "Phổ thông K-12"].includes(slotLevel) ||
          (!slotDeptBlock.includes("mam non") && !slotDeptName.includes("mam non"));
        if (!isK12) return false;
      } else if (filterLevel === "Mầm non") {
        const isMN = slotLevel === "Mầm non" || slotDeptBlock.includes("mam non") || slotDeptName.includes("mầm non");
        if (!isMN) return false;
      } else {
        const cleanTarget = filterLevel.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        const cleanSlotLevel = slotLevel.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
        if (cleanSlotLevel !== cleanTarget && !cleanSlotLevel.includes(cleanTarget)) {
          return false;
        }
      }
    }

    // 6. Lọc theo Tiết dạy (filterPeriod)
    if (filterPeriod && filterPeriod !== "all") {
      const start = (slot.startTime || "").trim();
      if (start !== filterPeriod && !start.startsWith(filterPeriod)) {
        return false;
      }
    }

    // 7. Lọc theo Họ tên GV hoặc Mã SKL (searchTeacherQuery)
    if (searchTeacherQuery.trim() && !matchTeacherSearch(slot, searchTeacherQuery)) {
      return false;
    }

    return true;
  }, [filterMonth, filterDate, filterCampusId, filterDeptId, filterLevel, filterPeriod, searchTeacherQuery, matchTeacherSearch, campuses]);

  const handleAcademicYearChange = (yearId: string) => {
    setFilterAcademicYearId(yearId)
    const params = new URLSearchParams(window.location.search)
    params.set("academicYearId", yearId)
    router.push(`${pathname}?${params.toString()}`)
  }


  const availableMonths = useMemo(() => {
    const monthsSet = new Set<string>();
    const safeYears = Array.isArray(academicYears) ? academicYears : [];
    const activeYearObj = safeYears.find((y: any) => y.id === filterAcademicYearId) || safeYears.find((y: any) => y.status === "ACTIVE") || safeYears[0];
    
    let startDate: Date | null = null;
    let endDate: Date | null = null;

    if ((activeYearObj as any)?.startDate && (activeYearObj as any)?.endDate) {
      startDate = new Date((activeYearObj as any).startDate);
      endDate = new Date((activeYearObj as any).endDate);
      // Extend end date to the end of that day/month
      endDate.setHours(23, 59, 59, 999);
    } else if (typeof activeYearObj?.name === "string" && activeYearObj.name.includes("-")) {
      const parts = activeYearObj.name.split("-");
      const startYear = parseInt(parts[0], 10);
      const endYear = parseInt(parts[1], 10);
      if (!isNaN(startYear) && !isNaN(endYear)) {
        startDate = new Date(`${startYear}-08-01T00:00:00.000Z`);
        endDate = new Date(`${endYear}-07-31T23:59:59.999Z`);
      }
    }

    const isMonthInAcademicYear = (y: number, m: number) => {
      if (startDate && endDate) {
        const checkStart = new Date(y, m - 1, 1);
        const checkEnd = new Date(y, m, 0, 23, 59, 59, 999);
        return checkEnd >= startDate && checkStart <= endDate;
      }
      return true;
    };

    const now = new Date();
    const curY = now.getFullYear();
    const curM = now.getMonth() + 1;
    if (isMonthInAcademicYear(curY, curM)) {
      monthsSet.add(`${curY}-${curM.toString().padStart(2, "0")}`);
    }

    (slots || []).forEach((slot: any) => {
      if (slot.date) {
        const d = new Date(slot.date);
        if (!isNaN(d.getTime())) {
          const sy = d.getFullYear();
          const sm = d.getMonth() + 1;
          if (isMonthInAcademicYear(sy, sm)) {
            monthsSet.add(`${sy}-${sm.toString().padStart(2, "0")}`);
          }
        }
      }
    });

    return Array.from(monthsSet).sort((a, b) => b.localeCompare(a));
  }, [slots, academicYears, filterAcademicYearId]);

  const checkIsMyDept = useCallback((slot: any) => {
    if (!currentTeacher || !slot?.teacher) return false;
    const normDept = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    
    const myDeptIds = new Set<string>();
    const myDeptNames = new Set<string>();

    if (currentTeacher.departmentId) myDeptIds.add(currentTeacher.departmentId);
    if (currentTeacher.departmentRel?.name) myDeptNames.add(normDept(currentTeacher.departmentRel.name));
    
    if (currentTeacher.departmentAssignments && Array.isArray(currentTeacher.departmentAssignments)) {
      currentTeacher.departmentAssignments.forEach((da: any) => {
        if (da.departmentId) myDeptIds.add(da.departmentId);
        if (da.department?.name) myDeptNames.add(normDept(da.department.name));
      });
    }

    const slotTeacher = slot.teacher;
    const slotDeptIds = new Set<string>();
    const slotDeptNames = new Set<string>();

    if (slotTeacher.departmentId) slotDeptIds.add(slotTeacher.departmentId);
    if (slotTeacher.departmentRel?.name) slotDeptNames.add(normDept(slotTeacher.departmentRel.name));
    if (slot.targetDeptId) slotDeptIds.add(slot.targetDeptId);

    if (slotTeacher.departmentAssignments && Array.isArray(slotTeacher.departmentAssignments)) {
      slotTeacher.departmentAssignments.forEach((da: any) => {
        if (da.departmentId) slotDeptIds.add(da.departmentId);
        if (da.department?.name) slotDeptNames.add(normDept(da.department.name));
      });
    }

    if (isMamNonTeacher) {
      const slotMN = slot.level === "Mầm non" || (slotTeacher.departmentRel?.blockCM || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mam non");
      if (!slotMN) return false;
      if (myDeptNames.size === 0) return true;
      for (const name of slotDeptNames) {
        if (name !== "" && myDeptNames.has(name)) return true;
      }
      return false;
    }

    for (const id of slotDeptIds) {
      if (myDeptIds.has(id)) return true;
    }

    for (const name of slotDeptNames) {
      if (name !== "" && myDeptNames.has(name)) return true;
      for (const myName of myDeptNames) {
        if (name !== "" && myName !== "" && (name.includes(myName) || myName.includes(name))) return true;
      }
    }

    return false;
  }, [currentTeacher, isMamNonTeacher]);

  const isClassInCampus = useCallback((c: any, targetCampusId: string) => {
    if (!targetCampusId || targetCampusId === "all") return true;
    const target = String(targetCampusId).trim().toLowerCase();
    const cCampusId = String(c.campusId || "").trim().toLowerCase();
    if (cCampusId === target) return true;

    // CAMP_MAIN / cs1 cross-mapping
    if ((target === "camp_main" || target === "cơ sở 1") && (cCampusId === "cs1" || cCampusId === "camp_main")) return true;
    if ((cCampusId === "camp_main" || cCampusId === "cơ sở 1") && (target === "cs1" || target === "camp_main")) return true;

    const selCampus = (campuses || []).find((cp: any) =>
      String(cp.id || "").toLowerCase() === target ||
      String(cp.campusCode || "").toLowerCase() === target ||
      String(cp.campusName || "").toLowerCase() === target
    );
    if (selCampus) {
      const sId = String(selCampus.id || "").toLowerCase();
      const sCode = String(selCampus.campusCode || "").toLowerCase();
      if (cCampusId === sId || cCampusId === sCode) return true;
      if (sCode && c.className && String(c.className).toLowerCase().includes(sCode)) return true;
      if (sId && c.className && String(c.className).toLowerCase().includes(sId)) return true;
    }

    if (c.className && (String(c.className).toLowerCase().includes(`_${target}`) || String(c.className).toLowerCase().includes(target))) {
      return true;
    }
    return false;
  }, [campuses]);

  const normalizeLevel = useCallback((lvl: string) => {
    if (!lvl) return "";
    const cleaned = lvl.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/_/g, " ").toLowerCase().trim();
    if (cleaned.includes("tieu hoc")) return "tieu hoc";
    if (cleaned.includes("thcs")) return "thcs";
    if (cleaned.includes("thpt")) return "thpt";
    if (cleaned.includes("mam non") || cleaned.includes("nha tre") || cleaned.includes("mau giao")) return "mam non";
    return cleaned;
  }, []);

  const currentAcademicYearId = filterAcademicYearId || selectedYearId || activeAcademicYear?.id || "";

  // Danh sách lớp học thuộc đúng Năm học hiện hành (hoặc năm học đang lọc)
  const activeYearClasses = useMemo(() => {
    if (!classes || classes.length === 0) return [];
    if (!currentAcademicYearId) return classes;
    const matched = classes.filter((c: any) => !c.academicYearId || c.academicYearId === currentAcademicYearId);
    return matched.length > 0 ? matched : classes;
  }, [classes, currentAcademicYearId]);

  const filteredReqClasses = useMemo(() => {
    const cleanDbLevel = reqLevel && reqLevel !== "all" ? normalizeLevel(reqLevel) : "";
    const numGrade = reqGrade ? reqGrade.replace(/Khối\s+/gi, "").replace(/Khoi\s+/gi, "").trim() : "";

    return activeYearClasses.filter((c: any) => {
      if (reqCampusId && reqCampusId !== "all") {
        if (!isClassInCampus(c, reqCampusId)) return false;
      }

      if (cleanDbLevel === "pho thong k-12") {
        const cLevelClean = normalizeLevel(c.level || "");
        if (cLevelClean === "mam non") return false;
      } else if (cleanDbLevel) {
        const cLevelClean = normalizeLevel(c.level || "");
        if (cLevelClean !== cleanDbLevel) return false;
      }

      if (!reqGrade || reqGrade === "all") return true;

      if (cleanDbLevel === "mam non") {
        return isMatchPreschoolGrade(c.grade || "", reqGrade);
      }

      const cGradeNum = (c.grade || "").replace(/Khối\s+/gi, "").replace(/Khoi\s+/gi, "").trim();
      return cGradeNum === numGrade || (c.grade || "").trim() === numGrade || cGradeNum.startsWith(numGrade + ".");
    });
  }, [activeYearClasses, reqLevel, reqGrade, reqCampusId, isClassInCampus, normalizeLevel]);

  const filteredTeachersForRequest = useMemo(() => {
    if (!reqDeptId) return teachers;
    return teachers.filter((t: any) => isTeacherInDepartment(t, reqDeptId));
  }, [teachers, reqDeptId]);

  const autoSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isFirstMount = useRef<boolean>(true)

  // Create form states
  const [newSubjectId, setNewSubjectId] = useState("")
  const [newSubjectName, setNewSubjectName] = useState("")
  const [newLevel, setNewLevel] = useState(isMamNonTeacher ? "Mầm non" : "")
  const [newGrade, setNewGrade] = useState("")
  const [newCampusId, setNewCampusId] = useState(
    currentTeacher?.campusId && currentTeacher.campusId !== "CAMP_MAIN" ? currentTeacher.campusId : ""
  )
  const [newClassId, setNewClassId] = useState("")
  const [newClassNameText, setNewClassNameText] = useState("")
  const [newTopic, setNewTopic] = useState("")
  const [newChuDe, setNewChuDe] = useState("")
  const [newHoatDong, setNewHoatDong] = useState("")
  const [newDeTai, setNewDeTai] = useState("")
  const [newDate, setNewDate] = useState("")
  const [newStartTime, setNewStartTime] = useState("Tiết 1")
  const [newEndTime, setNewEndTime] = useState("Tiết 1")
  const [newIsDoublePeriod, setNewIsDoublePeriod] = useState(false)
  const [newDescription, setNewDescription] = useState("")
  const [newVisibility, setNewVisibility] = useState("ALL");
  const [newNotifMode, setNewNotifMode] = useState<"ALL" | "SELECTED">("ALL");
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [availableDeptTeachers, setAvailableDeptTeachers] = useState<any[]>([]);
  const [newTargetDeptId, setNewTargetDeptId] = useState("")
  const [newLessonPlanName, setNewLessonPlanName] = useState("")
  const [newLessonPlanData, setNewLessonPlanData] = useState("")

  const [monthlyLimitCount, setMonthlyLimitCount] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [editSlotId, setEditSlotId] = useState<string | null>(null)

  // Targets
  const [selfRequiredObserved, setSelfRequiredObserved] = useState(currentTeacher?.requiredObserved || 0)
  const [selfObservedUnit, setSelfObservedUnit] = useState(currentTeacher?.observedUnit || "tháng")
  const [selfRequiredTaught, setSelfRequiredTaught] = useState(currentTeacher?.requiredTaught || 0)
  const [selfTaughtUnit, setSelfTaughtUnit] = useState(currentTeacher?.taughtUnit || "tháng")
  const [showExperienceModal, setShowExperienceModal] = useState(false)
  const [isSubmittingExperience, setIsSubmittingExperience] = useState(false)
  const [localTargetConfirmed, setLocalTargetConfirmed] = useState<boolean>(Boolean(currentTeacher?.targetConfirmed))
  const [localObserverType, setLocalObserverType] = useState<string | null>(currentTeacher?.observerType || null)

  useEffect(() => {
    if (currentTeacher?.targetConfirmed) {
      setLocalTargetConfirmed(true)
    }
    if (currentTeacher?.observerType) {
      setLocalObserverType(currentTeacher.observerType)
    }
  }, [currentTeacher?.targetConfirmed, currentTeacher?.observerType])

  // Evaluation modal state
  const [evalModal, setEvalModal] = useState<{ registration: any; slot: any } | null>(null)
  const [evalCriteria, setEvalCriteria] = useState([0, 0, 0, 0, 0])
  const [evalK12Scores, setEvalK12Scores] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  const [evalStrengths, setEvalStrengths] = useState("")
  const [evalImprovements, setEvalImprovements] = useState("")
  const [evalGeneral, setEvalGeneral] = useState("")
  const [evalOverall, setEvalOverall] = useState("")
  const [evalSubmitting, setEvalSubmitting] = useState(false)
  const [teacherFeedbackText, setTeacherFeedbackText] = useState("")
  const [teacherFeedbackSubmitting, setTeacherFeedbackSubmitting] = useState(false)
  const [evalSlotChallenge, setEvalSlotChallenge] = useState<any>(null)

  useEffect(() => {
    if (evalModal?.slot?.id) {
      getSlotChallengeInfo(evalModal.slot.id, evalModal.slot.teacherId)
        .then(res => {
          if (res?.success && res.hasChallenge) {
            setEvalSlotChallenge(res.quest);
          } else {
            setEvalSlotChallenge(null);
          }
        })
        .catch(() => setEvalSlotChallenge(null));
    } else {
      setEvalSlotChallenge(null);
    }
  }, [evalModal?.slot?.id, evalModal?.slot?.teacherId]);

  useEffect(() => { 
    setActiveTab(activeTabParam);
    const tab = searchParams.get("tab");
    if (tab) {
      setActiveMainTab(mapTabToMainTab(tab));
    }
  }, [activeTabParam, searchParams]);

  useEffect(() => {
    const evalSlotIdParam = searchParams.get("evalSlotId");
    if (evalSlotIdParam) {
      setActiveMainTab("evaluations");
    }
    if (evalSlotIdParam && slots.length > 0) {
      const targetSlot = slots.find((s: any) => s.id === evalSlotIdParam);
      if (targetSlot) {
        const myReg = targetSlot.registrations?.find((r: any) => r.teacherId === currentTeacher?.id);
        if (myReg) {
          openEvalModal(myReg, targetSlot);
        } else if (targetSlot.registrations && targetSlot.registrations.length > 0) {
          openEvalModal(targetSlot.registrations[0], targetSlot);
        }
      }
    }
  }, [searchParams, slots, currentTeacher]);

  // Deep-linking from notification or email: Auto switch tab, scroll to slot, highlight, and open registration modal
  useEffect(() => {
    const slotIdParam = searchParams.get("slotId");
    const teacherNameParam = searchParams.get("teacherName");
    const topicParam = searchParams.get("topic");
    const actionParam = searchParams.get("action");
    const tabParam = searchParams.get("tab");

    if (!slotIdParam && !teacherNameParam && !topicParam) return;
    if (tabParam === "evaluations") return;

    if (slots && slots.length > 0) {
      let targetSlot: any = null;

      if (slotIdParam) {
        targetSlot = slots.find((s: any) => s.id === slotIdParam);
      }

      if (!targetSlot && teacherNameParam) {
        const cleanTeacher = teacherNameParam.trim().toLowerCase();
        targetSlot = slots.find((s: any) => {
          const sTeacher = (s.teacher?.teacherName || "").trim().toLowerCase();
          return sTeacher.includes(cleanTeacher) || cleanTeacher.includes(sTeacher);
        });
      }

      if (!targetSlot && topicParam) {
        const cleanTopic = topicParam.trim().toLowerCase();
        targetSlot = slots.find((s: any) => {
          const sTopic = (s.topic || "").trim().toLowerCase();
          return sTopic.includes(cleanTopic) || cleanTopic.includes(sTopic);
        });
      }

      if (targetSlot) {
        const isHost = targetSlot.teacherId === currentTeacher?.id || targetSlot.teacher?.id === currentTeacher?.id;

        if (isHost) {
          // Logged-in teacher is the host of this slot -> go to my_schedule
          setActiveMainTab("my_schedule");
          setHighlightedSlotId(targetSlot.id);
          setTimeout(() => {
            const el = document.getElementById(`my-taught-slot-${targetSlot.id}`) || document.getElementById(`slot-row-${targetSlot.id}`);
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 400);
        } else {
          // Observer user -> Switch to overview_slots, reset filters that could hide this slot
          setActiveMainTab("overview_slots");
          setActiveFilterTab("all");
          setFilterSchoolBlock("all");
          setHighlightedSlotId(targetSlot.id);

          setTimeout(() => {
            const el = document.getElementById(`slot-row-${targetSlot.id}`);
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
          }, 400);

          // If action is register, open the registration modal or notify status
          if (actionParam === "register") {
            const todayStr = new Date().toISOString().split("T")[0];
            const slotDateStr = typeof targetSlot.date === "string"
              ? (targetSlot.date.includes("T") ? targetSlot.date.split("T")[0] : targetSlot.date)
              : targetSlot.date instanceof Date
                ? targetSlot.date.toISOString().split("T")[0]
                : "";
            const isExpired = targetSlot.status === "EXPIRED" || (slotDateStr !== "" && slotDateStr < todayStr);
            const myReg = targetSlot.registrations?.find((r: any) => r.teacherId === currentTeacher?.id);
            const observerCount = targetSlot.registrations?.length || 0;
            const teacherName = targetSlot.teacher?.teacherName || "Giáo viên";

            if (myReg) {
              setToast({
                message: `Bạn đã đăng ký tham dự tiết dạy của Thầy/Cô ${teacherName} (${myReg.isApproved ? "Đã được xác nhận" : "Đang chờ duyệt"}).`,
                type: "info"
              });
            } else if (isExpired) {
              setToast({
                message: `Tiết dạy của Thầy/Cô ${teacherName} đã diễn ra hoặc hết hạn đăng ký.`,
                type: "error"
              });
            } else if (observerCount >= (targetSlot.maxSeats || 4)) {
              setToast({
                message: `Tiết dạy của Thầy/Cô ${teacherName} đã đủ ${targetSlot.maxSeats || 4} giáo viên đăng ký.`,
                type: "error"
              });
            } else {
              // Valid to register! Open registration modal popup directly
              setRegisterDetailSlot(targetSlot);
            }
          }
        }

        // Auto remove highlight pulse after 7 seconds
        const timer = setTimeout(() => {
          setHighlightedSlotId(null);
        }, 7000);
        return () => clearTimeout(timer);
      } else if (slotIdParam) {
        setToast({
          message: "Không tìm thấy thông tin tiết dạy này hoặc tiết dạy đã được điều chỉnh.",
          type: "info"
        });
      }
    }
  }, [searchParams, slots, currentTeacher]);

  useEffect(() => {
    setSlots(initialSlots)
  }, [initialSlots])

  useEffect(() => {
    if (!props.prefillTkb) return;
    if (!props.prefillTkb.valid) {
      setToast({ message: props.prefillTkb.error || "Tiết TKB không hợp lệ để dự giờ.", type: "error" });
      return;
    }
    const s = props.prefillTkb.slot;
    const dateVal = props.prefillTkb.tkbDate || new Date().toISOString().slice(0, 10);
    const periodText = `Tiết ${s.periodNumber}`;
    setLinkedTkbSlotId(s.id);
    if (currentTeacher?.id && s.teacherId === currentTeacher.id) {
      setCreationMode("TEACHER_OPEN");
      if (s.campusId) setNewCampusId(s.campusId);
      if (s.classId) setNewClassId(s.classId);
      if (s.className) setNewClassNameText(s.className);
      if (s.subjectId) setNewSubjectId(s.subjectId);
      if (s.subjectName) setNewSubjectName(s.subjectName);
      if (s.level) setNewLevel(s.level);
      if (s.grade) setNewGrade(`Khối ${s.grade}`);
      setNewDate(dateVal);
      setNewStartTime(periodText);
      setNewEndTime(periodText);
      setShowCreateModal(true);
    } else {
      setCreationMode("OBSERVER_REQUEST");
      if (s.campusId) setReqCampusId(s.campusId);
      if (s.teacherId) setReqTeacherId(s.teacherId);
      if (s.classId) setReqClassId(s.classId);
      if (s.subjectId) setReqSubjectId(s.subjectId);
      if (s.level) setReqLevel(s.level);
      if (s.grade) setReqGrade(`Khối ${s.grade}`);
      setReqDate(dateVal);
      setReqPeriod(periodText);
      setShowCreateModal(true);
    }
  }, [props.prefillTkb, currentTeacher?.id]);

  useEffect(() => {
    if (newDate) {
      getCreatedCountInMonth(newDate).then(res => { if (res.success) setMonthlyLimitCount(res.count) })
    }
  }, [newDate])

  useEffect(() => {
    if (isMamNonTeacher) {
      setNewLevel("Mầm non");
    }
  }, [isMamNonTeacher])

  const openHistoryModal = (slot: any) => {
    setHistorySlot(slot);
    setShowHistoryModal(true);
  };

  const resetCreateForm = () => {
    setEditSlotId(null);
    setNewCampusId(currentTeacher?.campusId || "");
    setNewSubjectId(""); setNewSubjectName(""); setNewLevel(isMamNonTeacher ? "Mầm non" : ""); setNewGrade(""); setNewClassId("");
    setNewClassNameText(""); setNewTopic(""); setNewDate(""); setNewStartTime("Tiết 1"); setNewEndTime("Tiết 1");
    setNewIsDoublePeriod(false); setNewDescription(""); setNewVisibility("ALL"); setNewTargetDeptId(""); setNewNotifMode("ALL"); setSelectedMemberIds([]); setSendEmailNotif(true);
    setNewLessonPlanName(""); setNewLessonPlanData("");
    setNewChuDe(""); setNewHoatDong(""); setNewDeTai("");
    setSurpriseTopic("");
    setSurpriseTeacherId("");
    setSurpriseScoresK12(Array(11).fill(0));
    setSurpriseScoresMN(Array(18).fill(0));
    setSurpriseStrengths("");
    setSurpriseImprovements("");
    setSurpriseGeneral("");
    setSurpriseOverall("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const openEditModal = (slot: any) => {
    setEditSlotId(slot.id);
    setNewSubjectId(slot.subjectId || "other");
    setNewSubjectName(slot.subjectName || "");
    setNewLevel(slot.level || "");
    setNewGrade(slot.grade ? (slot.level === "Mầm non" ? slot.grade : "Khoi " + slot.grade) : "");
    setNewCampusId(slot.campusId || "");
    setNewClassId(slot.classId || "other");
    setNewClassNameText(slot.className || "");
    setNewTopic(slot.topic || "");
    if (slot.level === "Mầm non" && (slot.subjectName || "").includes(" | ")) {
      const parts = (slot.subjectName || "").split(" | ");
      setNewChuDe(parts[0] || "");
      setNewHoatDong(parts[1] || "");
      setNewDeTai(slot.topic || "");
    } else {
      setNewChuDe("");
      setNewHoatDong("");
      setNewDeTai("");
    }
    setNewDate(new Date(slot.date).toISOString().split('T')[0]);
    setNewStartTime(slot.startTime || "Tiết 1");
    setNewEndTime(slot.endTime || "Tiết 1");
    setNewIsDoublePeriod(slot.isDoublePeriod || false);
    setNewDescription(slot.description || "");
    setNewVisibility(slot.visibilityType || "ALL");
    setNewTargetDeptId(slot.targetDeptId || "");
    setNewLessonPlanName(slot.lessonPlanName || "");
    setNewLessonPlanData(slot.lessonPlanData || "");
    setShowCreateModal(true);
  };

  const showToast = (message: string, type: "success" | "error" | "info" = "success") => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }

  const mamNonGrades = useMemo(() => {
    const baseGrades = [
      "Nhà trẻ",
      "Nhà trẻ 24-36 tháng",
      "Mẫu giáo bé",
      "Mẫu giáo nhỡ",
      "Mẫu giáo lớn"
    ];
    const gradeSet = new Set<string>(baseGrades);
    activeYearClasses.forEach((cls: any) => {
      const lvlClean = (cls.level || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      if (lvlClean !== "mam non") return;
      if (cls.grade && cls.grade !== "ko thấy") gradeSet.add(cls.grade);
    });
    const ORDER = [
      "Nhà trẻ",
      "Nhà trẻ 12-18 tháng",
      "Nhà trẻ 18-24 tháng",
      "Nhà trẻ 24-36 tháng",
      "Mẫu giáo bé",
      "Mẫu giáo nhỡ",
      "Mẫu giáo lớn"
    ];
    return [...gradeSet].sort((a, b) => {
      const idxA = ORDER.indexOf(a);
      const idxB = ORDER.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b, "vi");
    });
  }, [activeYearClasses]);

  // Auto-sync ranking when surprise scores change
  useEffect(() => {
    const isMN = surpriseLevel === "Mầm non";
    const rankInfo = isMN ? getMamNonRankingDetails(surpriseScoresMN) : getK12RankingDetails(surpriseScoresK12);
    setSurpriseOverall(rankInfo.rating);
  }, [surpriseScoresK12, surpriseScoresMN, surpriseLevel]);

  // Auto-sync ranking when evalModal scores change
  useEffect(() => {
    if (!evalModal) return;
    const isMN = evalModal.slot?.level === "Mầm non";
    const rankInfo = isMN ? getMamNonRankingDetails(evalCriteria) : getK12RankingDetails(evalK12Scores);
    setEvalOverall(rankInfo.rating);
  }, [evalK12Scores, evalCriteria, evalModal]);

  const periodOptions = ["Tiết 1","Tiết 2","Tiết 3","Tiết 4","Tiết 5","Tiết 6","Tiết 7","Tiết 8"]

  const getGradesForLevel = (level: string) => {
    switch (level) {
      case "Mầm non": return mamNonGrades.length > 0 ? mamNonGrades : [
        "Nhà trẻ",
        "Nhà trẻ 24-36 tháng",
        "Mẫu giáo bé",
        "Mẫu giáo nhỡ",
        "Mẫu giáo lớn"
      ];
      case "Tiểu học": return ["Khối 1","Khối 2","Khối 3","Khối 4","Khối 5"]
      case "THCS": return ["Khối 6","Khối 7","Khối 8","Khối 9"]
      case "THPT": return ["Khối 10","Khối 11","Khối 12"]
      case "Phổ thông K-12": return [
        "Khối 1","Khối 2","Khối 3","Khối 4","Khối 5",
        "Khối 6","Khối 7","Khối 8","Khối 9",
        "Khối 10","Khối 11","Khối 12"
      ]
      default: return []
    }
  }

  const filteredClassesForCreation = useMemo(() => {
    if (!newCampusId && !newLevel) return [];
    const effectiveCampusId = newCampusId;

    const cleanDbLevel = newLevel && newLevel !== "all" ? normalizeLevel(newLevel) : "";
    const numGrade = newGrade ? newGrade.replace(/Khối\s+/gi, "").replace(/Khoi\s+/gi, "").trim() : "";

    return activeYearClasses.filter((c: any) => {
      if (effectiveCampusId && effectiveCampusId !== "all") {
        if (!isClassInCampus(c, effectiveCampusId)) return false;
      }

      if (cleanDbLevel === "pho thong k-12") {
        const cLevelClean = normalizeLevel(c.level || "");
        if (cLevelClean === "mam non") return false;
      } else if (cleanDbLevel) {
        const cLevelClean = normalizeLevel(c.level || "");
        if (cLevelClean !== cleanDbLevel) return false;
      }

      if (!newGrade || newGrade === "all") return true;

      if (cleanDbLevel === "mam non") {
        return isMatchPreschoolGrade(c.grade || "", newGrade);
      }

      const cGradeNum = (c.grade || "").replace(/Khối\s+/gi, "").replace(/Khoi\s+/gi, "").trim();
      return cGradeNum === numGrade || (c.grade || "").trim() === numGrade || cGradeNum.startsWith(numGrade + ".");
    });
  }, [activeYearClasses, newCampusId, newLevel, newGrade, isClassInCampus, normalizeLevel]);

  

  const getNextPeriod = (p: string) => { const m = p.match(/\d+/); if (m) { const n = parseInt(m[0]); if (n < 8) return `Tiết ${n+1}` } return p }
  const handleStartTimeChange = (val: string) => { setNewStartTime(val); setNewEndTime(newIsDoublePeriod ? getNextPeriod(val) : val) }
  const handleDoublePeriodChange = (checked: boolean) => { setNewIsDoublePeriod(checked); if (checked) setNewEndTime(getNextPeriod(newStartTime)); else setNewEndTime(newStartTime) }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.type !== "application/pdf") { showToast("Chỉ hỗ trợ tải lên file PDF!", "error"); e.target.value = ""; return }
    if (file.size > 5 * 1024 * 1024) { showToast("Kích thước file không được vượt quá 5MB!", "error"); e.target.value = ""; return }
    const reader = new FileReader()
    reader.onload = () => { setNewLessonPlanName(file.name); setNewLessonPlanData(reader.result as string); showToast("Đã đính kèm giáo án PDF!", "info") }
    reader.readAsDataURL(file)
  }

  const handleSearch = useCallback(async () => {
    const params = new URLSearchParams(window.location.search)
    if (filterSchoolBlock && filterSchoolBlock !== "all") params.set("schoolBlock", filterSchoolBlock); else params.delete("schoolBlock")
    if (filterCampusId && filterCampusId !== "all") params.set("campusId", filterCampusId); else params.delete("campusId")
    params.delete("divisionCode")
    if (filterDeptId && filterDeptId !== "all") params.set("deptId", filterDeptId); else params.delete("deptId")
    if (filterLevel && filterLevel !== "all") params.set("level", filterLevel); else params.delete("level")
    if (filterGrade && filterGrade !== "all") params.set("grade", filterGrade); else params.delete("grade")
    if (filterClassId && filterClassId !== "all") params.set("classId", filterClassId); else params.delete("classId")
    if (filterDate) params.set("date", filterDate); else params.delete("date")
    if (filterMonth && filterMonth !== "all") params.set("month", filterMonth); else params.delete("month")
    if (filterPeriod && filterPeriod !== "all") params.set("period", filterPeriod); else params.delete("period")
    
    setIsSearching(true)
    try {
      if (typeof window !== "undefined") {
        window.history.replaceState(null, '', `${pathname}?${params.toString()}`);
      }
      const res = await getObservationSlots({ 
        schoolBlock: filterSchoolBlock, 
        campusId: filterCampusId, 
        divisionCode: "all",
        deptId: filterDeptId, 
        level: filterLevel, 
        grade: filterGrade, 
        classId: filterClassId, 
        period: filterPeriod, 
        date: filterDate,
        month: filterMonth,
        academicYearId: filterAcademicYearId
      })
      if (res.success && res.slots) { 
        setSlots(res.slots);
        if (currentTeacher?.id) {
          const myPersonal = res.slots.filter((s: any) =>
            s.teacherId === currentTeacher.id || s.registrations?.some((r: any) => r.teacherId === currentTeacher.id)
          );
          setPersonalSlots(myPersonal);
        }
      }
    } catch (e) {
      console.error(e)
    } finally {
      setIsSearching(false)
    }
  }, [filterSchoolBlock, filterCampusId, filterDeptId, filterLevel, filterGrade, filterClassId, filterPeriod, filterDate, filterMonth, filterAcademicYearId, pathname, currentTeacher?.id])

  useEffect(() => {
    // Prevent redundant fetch on initial component mount
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current);
    autoSearchTimerRef.current = setTimeout(() => {
      handleSearch();
    }, 300);
    return () => { if (autoSearchTimerRef.current) clearTimeout(autoSearchTimerRef.current); };
  }, [filterSchoolBlock, filterCampusId, filterDeptId, filterLevel, filterGrade, filterClassId, filterPeriod, filterDate, filterMonth, handleSearch])

  const filterAvailableClasses = useMemo(() => {
    return activeYearClasses.filter(c => {
      if (filterCampusId && filterCampusId !== "all" && c.campusId !== filterCampusId) return false;
      if (filterLevel && filterLevel !== "all") {
        let cleanLevel = filterLevel.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        if (filterLevel === "Tiểu học") cleanLevel = "tieu hoc";
        else if (filterLevel === "THCS") cleanLevel = "thcs";
        else if (filterLevel === "THPT") cleanLevel = "thpt";
        else if (filterLevel === "Mầm non") cleanLevel = "mam non";
        if (cleanLevel !== "pho thong k-12") {
          const cLevelClean = (c.level || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
          if (cLevelClean && cLevelClean !== cleanLevel) return false;
        }
      }
      if (filterGrade && filterGrade !== "all") {
        const isMN = filterLevel === "Mầm non" || (c.level && c.level.toLowerCase().includes("mầm"));
        if (isMN) {
          if (!isMatchPreschoolGrade(c.grade || "", filterGrade)) return false;
        } else {
          const cGradeClean = (c.grade || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
          const fGradeClean = filterGrade.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
          const fGradeNum = filterGrade.replace(/Khối\s+/gi, "").replace(/Khoi\s+/gi, "").trim();
          if (cGradeClean !== fGradeClean && !cGradeClean.includes(fGradeClean) && !fGradeClean.includes(cGradeClean)) {
            if (!cGradeClean.endsWith(fGradeNum) && cGradeClean !== fGradeNum) return false;
          }
        }
      }
      return true;
    });
  }, [activeYearClasses, filterCampusId, filterLevel, filterGrade]);

  const activeFilterCount = useMemo(() => {
    let count = 0
    if (searchTeacherQuery.trim()) count++
    if (filterCampusId && filterCampusId !== "all") count++
    if (filterDeptId && filterDeptId !== "all") count++
    if (filterLevel && filterLevel !== "all") count++
    if (filterGrade && filterGrade !== "all") count++
    if (filterClassId && filterClassId !== "all") count++
    if (filterDate) count++
    if (filterMonth && filterMonth !== "all") count++
    if (filterPeriod && filterPeriod !== "all") count++
    return count
  }, [searchTeacherQuery, filterCampusId, filterDeptId, filterLevel, filterGrade, filterClassId, filterDate, filterMonth, filterPeriod])

  const activeFilterTags = useMemo(() => {
    const tags: { key: string; label: string; value: string; onRemove: () => void }[] = []
    if (searchTeacherQuery.trim()) {
      tags.push({ key: "teacherSearch", label: "GV / Mã SKL", value: searchTeacherQuery.trim(), onRemove: () => setSearchTeacherQuery("") })
    }
    if (filterCampusId && filterCampusId !== "all") {
      const campus = campuses.find(c => c.id === filterCampusId)
      tags.push({ key: "campus", label: "Cơ sở", value: campus?.campusName || filterCampusId, onRemove: () => { setFilterCampusId("all"); setFilterClassId("all"); } })
    }
    if (filterDeptId && filterDeptId !== "all") {
      const dept = departments.find(d => d.id === filterDeptId)
      tags.push({ key: "dept", label: "Tổ CM", value: dept?.name || filterDeptId, onRemove: () => setFilterDeptId("all") })
    }
    if (filterLevel && filterLevel !== "all") {
      tags.push({ key: "level", label: "Bậc học", value: filterLevel, onRemove: () => { setFilterLevel("all"); setFilterGrade("all"); setFilterClassId("all"); } })
    }
    if (filterGrade && filterGrade !== "all") {
      tags.push({ key: "grade", label: "Khối", value: filterGrade, onRemove: () => { setFilterGrade("all"); setFilterClassId("all"); } })
    }
    if (filterClassId && filterClassId !== "all") {
      const cls = classes.find(c => c.id === filterClassId || c.className === filterClassId)
      tags.push({ key: "class", label: "Lớp", value: cls?.className || filterClassId, onRemove: () => setFilterClassId("all") })
    }
    if (filterDate) {
      const d = new Date(filterDate)
      const formatted = d.getDate().toString().padStart(2,"0") + "/" + (d.getMonth()+1).toString().padStart(2,"0") + "/" + d.getFullYear()
      tags.push({ key: "date", label: "Ngày", value: formatted, onRemove: () => setFilterDate("") })
    }
    if (filterMonth && filterMonth !== "all") {
      const [y, m] = filterMonth.split("-");
      tags.push({ key: "month", label: "Tháng", value: `Tháng ${m}/${y}`, onRemove: () => handleMonthChange("all") })
    }
    if (filterPeriod && filterPeriod !== "all") {
      tags.push({ key: "period", label: "Tiết", value: filterPeriod, onRemove: () => setFilterPeriod("all") })
    }
    return tags
  }, [searchTeacherQuery, filterCampusId, filterDeptId, filterLevel, filterGrade, filterClassId, filterDate, filterMonth, filterPeriod, campuses, departments, classes])

  const clearAllFilters = () => {
    setSearchTeacherQuery("")
    setFilterCampusId("all")
    setFilterDivisionCode("all")
    setFilterDeptId("all")
    setFilterLevel("all")
    setFilterGrade("all")
    setFilterClassId("all")
    setFilterDate("")
    handleMonthChange("all")
    setFilterPeriod("all")
    setFilterSchoolBlock("all")
  }

  const refreshSlots = async () => {
    const res = await getObservationSlots({ 
      schoolBlock: filterSchoolBlock, 
      campusId: filterCampusId, 
      divisionCode: "all",
      deptId: filterDeptId, 
      level: filterLevel, 
      grade: filterGrade, 
      classId: filterClassId, 
      period: filterPeriod, 
      date: filterDate,
      month: filterMonth,
      academicYearId: filterAcademicYearId
    });
    if (res.success && res.slots) {
      setSlots(res.slots);
      if (currentTeacher?.id) {
        const myPersonal = res.slots.filter((s: any) =>
          s.teacherId === currentTeacher.id || s.registrations?.some((r: any) => r.teacherId === currentTeacher.id)
        );
        setPersonalSlots(myPersonal);
      }
    }
  }



  const handleRegister = async (slotId: string) => {
    setRegisterDetailSlot(null)
    startTransition(async () => {
      const res = await registerObservation(slotId)
      if (res.success) { showToast("Đăng ký dự giờ thành công!", "success"); refreshSlots() }
      else showToast(res.error || "Không thể đăng ký!", "error")
    })
  }

  const handleCancelRegistration = async (slotId: string) => {
    if (!confirm("Thầy/Cô có chắc chắn muốn hủy đăng ký dự giờ tiết dạy này?")) return
    startTransition(async () => {
      const res = await cancelObservation(slotId)
      if (res.success) { showToast("Đã hủy đăng ký dự giờ!", "info"); refreshSlots() }
      else showToast(res.error || "Không thể hủy đăng ký!", "error")
    })
  }

  const handleDeleteSlot = async (slotId: string) => {
    const slot = slots.find(s => s.id === slotId);
    if (!slot) return;
    const hasRegs = slot.registrations && slot.registrations.length > 0;
    
    if (hasRegs && !canDeleteAnySlot) {
      showToast("Không thể xóa tiết dạy đã có giáo viên đăng ký!", "error");
      return;
    }
    
    const confirmMsg = hasRegs
      ? `Tiết dạy này đã có ${slot.registrations.length} giáo viên đăng ký.\n\nThầy/Cô có chắc chắn muốn xóa tiết dạy này không? Toàn bộ đăng ký dự giờ và phiếu đánh giá liên quan sẽ bị xóa theo.`
      : "Thầy/Cô có chắc chắn muốn xóa tiết dạy dự giờ này?";

    if (!confirm(confirmMsg)) return;
    startTransition(async () => {
      const res = await deleteObservationSlot(slotId);
      if (res.success) {
        showToast("Đã xóa tiết dạy thành công!", "info");
        setSelectedSlotIds(prev => prev.filter(id => id !== slotId));
        refreshSlots();
      } else {
        showToast(res.error || "Không thể xóa!", "error");
      }
    });
  };



  const handleApprove = async (registrationId: string) => {
    startTransition(async () => {
      const res = await approveRegistration(registrationId)
      if (res.success) { showToast("Đã xác nhận GV dự giờ thành công!", "success"); refreshSlots() }
      else showToast(res.error || "Không thể xác nhận!", "error")
    })
  }

  
  // Parse all assigned and concurrent positions of current teacher
  const teacherPositions = useMemo(() => {
    const set = new Set<string>();
    if (currentTeacher?.position) set.add(currentTeacher.position.trim());
    if (currentTeacher?.positions) {
      try {
        const parsed = typeof currentTeacher.positions === "string" ? JSON.parse(currentTeacher.positions) : currentTeacher.positions;
        if (Array.isArray(parsed)) parsed.forEach((p: string) => set.add(p.trim()));
      } catch {}
    }
    if (currentTeacher?.departmentAssignments && Array.isArray(currentTeacher.departmentAssignments)) {
      currentTeacher.departmentAssignments.forEach((da: any) => {
        if (da.position) set.add(da.position.trim());
      });
    }
    if (currentTeacher?.divisionAssignments && Array.isArray(currentTeacher.divisionAssignments)) {
      currentTeacher.divisionAssignments.forEach((da: any) => {
        if (da.position) set.add(da.position.trim());
      });
    }
    return Array.from(set);
  }, [currentTeacher]);

  // 1. Chức vụ TTCM (Tổ trưởng Chuyên môn)
  const isTTCM = useMemo(() => {
    const TTCM_KEYS = ["TTCM", "Tổ trưởng", "TO_TRUONG", "Tổ trưởng CM", "TT", "TO_TRUONG_CM", "TỔ TRƯỞNG", "Tổ trưởng Chuyên môn", "Tổ phó", "TO_PHO", "TPCM"];
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    if (["TTCM", "TO_TRUONG", "TO_PHO", "TPCM"].includes(role)) return true;
    return teacherPositions.some(p => TTCM_KEYS.some(k => p.toUpperCase() === k.toUpperCase() || p.toLowerCase().includes("tổ trưởng") || p.toLowerCase().includes("to truong") || p.toLowerCase().includes("tổ phó")));
  }, [teacherPositions, currentTeacher?.user?.role]);

  // 2. Chức vụ TBP (Trưởng Bộ Phận)
  const isTBP = useMemo(() => {
    const TBP_KEYS = ["TBP", "TRUONG_BO_PHAN", "TRUONG_BOPHAN", "Trưởng bộ phận", "TB_DHCM", "TRƯỞNG BỘ PHẬN", "Phó bộ phận", "PHO_BO_PHAN"];
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    if (["TBP", "TRUONG_BO_PHAN", "PHO_BO_PHAN"].includes(role)) return true;
    return teacherPositions.some(p => TBP_KEYS.some(k => p.toUpperCase() === k.toUpperCase() || p.toLowerCase().includes("trưởng bộ phận") || p.toLowerCase().includes("truong bo phan") || p.toLowerCase().includes("phó bộ phận")));
  }, [teacherPositions, currentTeacher?.user?.role]);

  // 3. Chức vụ GĐCS (Giám đốc Cơ sở / Phó Giám đốc Cơ sở)
  const isGDCS = useMemo(() => {
    const GDCS_KEYS = ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAM_DOC_CO_SO", "Giám đốc cơ sở", "Giam doc co so", "GIÁM ĐỐC CƠ SỞ", "Phó Giám đốc cơ sở", "PGDCS", "PGĐCS", "PHO_GIAM_DOC_CO_SO"];
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    if (["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "PGDCS", "PGĐCS"].includes(role)) return true;
    return teacherPositions.some(p => GDCS_KEYS.some(k => p.toUpperCase() === k.toUpperCase() || p.toLowerCase().includes("giám đốc cơ sở") || p.toLowerCase().includes("giam doc co so") || p.toLowerCase().includes("phó giám đốc cơ sở")));
  }, [teacherPositions, currentTeacher?.user?.role]);

  // 4. Ban ĐHCM / BGH
  const isBanDHCM = useMemo(() => {
    const DHCM_KEYS = [
      "BAN_DHCM", "TB_DHCM", "TRUONG_BAN_DHCM", "PHO_BAN_DHCM", 
      "Ban ĐHCM", "Ban DHCM", "BAN ĐHCM", "BAN DHCM",
      "QLCM", "QUAN_LY_CM", "Quản lý CM", "QUẢN LÝ CM", 
      "BGH", "BGH_MN", "BGHMN", "BGMMN", "BGH Mầm non", "Ban Giám hiệu", "BAN GIAM HIEU",
      "Trưởng ban ĐHCM", "Phó ban ĐHCM", "Trưởng ban Điều hành chuyên môn", "Phó ban Điều hành chuyên môn",
      "Trưởng ban KT&ĐBCL", "Phó ban KT&ĐBCL", "Trưởng ban KT-ĐBCL", "Phó ban KT-ĐBCL"
    ];
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    if (["BAN_DHCM", "TB_DHCM", "TRUONG_BAN_DHCM", "PHO_BAN_DHCM", "QLCM", "QUAN_LY_CM", "BGH", "BGH_MN", "BGHMN", "ADMIN", "SUPER_ADMIN", "ADMINISTRATOR"].includes(role)) return true;
    
    return teacherPositions.some(p => DHCM_KEYS.some(k => p.toUpperCase() === k.toUpperCase() || p.toLowerCase().includes("ban đhcm") || p.toLowerCase().includes("ban dhcm") || p.toLowerCase().includes("quản lý cm") || p.toLowerCase().includes("quan ly cm") || p.toLowerCase().includes("ban giám hiệu") || p.toLowerCase().includes("trưởng ban") || p.toLowerCase().includes("phó ban")));
  }, [teacherPositions, currentTeacher?.user?.role]);

  // Nhận diện Quản lý cấp cao toàn trường (BAN ĐHCM / Super Admin)
  const isSuperOrBanDHCM = useMemo(() => {
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    const isSuperRole = ["ADMIN", "SUPER_ADMIN", "ADMINISTRATOR", "SUPERADMIN", "KT_DBCL", "BAN_DHCM"].includes(role);
    return isSuperRole || isBanDHCM || (isAdminRoute && isSuperRole);
  }, [currentTeacher?.user?.role, isBanDHCM, isAdminRoute]);

  const isAdminUser = useMemo(() => {
    return isSuperOrBanDHCM || isAdminRoute;
  }, [isSuperOrBanDHCM, isAdminRoute]);

  const isQLCM = useMemo(() => {
    return isBanDHCM;
  }, [isBanDHCM]);

  const isBGHMN = useMemo(() => {
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    return ["BGH_MN", "BGHMN", "BGMMN", "BGH Mầm non"].includes(role) || teacherPositions.some(p => ["BGH_MN", "BGHMN", "BGMMN", "BGH Mầm non"].includes(p));
  }, [currentTeacher?.user?.role, teacherPositions]);

  // PHÂN CẤP THỨ BẬC QUẢN LÝ (RBAC SCOPE):
  // 1. "BAN_DHCM": Xem & điều hành toàn trường
  // 2. "GDCS": Chỉ xem/quản lý các Tiết dạy thuộc Cơ sở đó
  // 3. "TBP": Quản lý các TCM trực thuộc Bộ phận
  // 4. "TTCM": Tổ nào thì quản lý được Tổ đó
  // 5. "NONE": Giáo viên bộ môn thường (không có Chế độ Quản lý)
  const managementScope = useMemo<"BAN_DHCM" | "GDCS" | "TBP" | "TTCM" | "NONE">(() => {
    if (isSuperOrBanDHCM) return "BAN_DHCM";
    if (isGDCS) return "GDCS";
    if (isTBP) return "TBP";
    if (isTTCM) return "TTCM";
    return "NONE";
  }, [isSuperOrBanDHCM, isGDCS, isTBP, isTTCM]);

  // Kiểm tra tài khoản có chức vụ hay không
  // Yêu cầu: "Chỉ áp dụng cho tài khoản GV không có chức vụ"
  const hasChucVu = useMemo(() => {
    // 1. Thuộc phạm vi quản lý hoặc các chức danh lãnh đạo
    if (managementScope !== "NONE" || isBGHMN || isAdminUser || isSuperOrBanDHCM || isBanDHCM || isGDCS || isTBP || isTTCM) {
      return true;
    }

    // 2. Vai trò tài khoản người dùng
    const role = (currentTeacher?.user?.role || "").toUpperCase().trim();
    const LEADERSHIP_ROLES = [
      "ADMIN", "SUPER_ADMIN", "ADMINISTRATOR", "TTCM", "TPCM", "TO_TRUONG", "TO_PHO", 
      "TBP", "TRUONG_BO_PHAN", "PHO_BO_PHAN", "GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAM_DOC_CO_SO", 
      "BAN_DHCM", "TB_DHCM", "QLCM", "BGH", "BGH_MN", "KT_DBCL", "NHOM_TRUONG", "NHOM_TRUONG_CM"
    ];
    if (LEADERSHIP_ROLES.includes(role)) {
      return true;
    }

    // 3. Danh sách các định danh giáo viên thuần túy (không có chức vụ)
    const NON_CHUC_VU_LIST = new Set([
      "", "gv", "gvbm", "gvcn", "giáo viên", "giao vien", 
      "giáo viên bộ môn", "giao vien bo mon", 
      "giáo viên chủ nhiệm", "giao vien chu nhiem", 
      "teacher", "homeroom teacher"
    ]);

    // Kiểm tra trực tiếp position của currentTeacher
    const directPos = (currentTeacher?.position || "").toLowerCase().trim();
    if (directPos && !NON_CHUC_VU_LIST.has(directPos)) {
      return true;
    }

    // Kiểm tra toàn bộ danh sách chức danh trong teacherPositions
    const hasAnyChucVuInPositions = (teacherPositions || []).some(pos => {
      const p = (pos || "").toLowerCase().trim();
      return p && !NON_CHUC_VU_LIST.has(p);
    });
    if (hasAnyChucVuInPositions) {
      return true;
    }

    // 4. Nếu có phân công bộ phận (divisionAssignments)
    if (currentTeacher?.divisionAssignments && currentTeacher.divisionAssignments.length > 0) {
      return true;
    }

    return false;
  }, [
    managementScope, isBGHMN, isAdminUser, isSuperOrBanDHCM, isBanDHCM, isGDCS, isTBP, isTTCM,
    currentTeacher?.user?.role, currentTeacher?.position, currentTeacher?.divisionAssignments, teacherPositions
  ]);

  // Chỉ áp dụng cho tài khoản GV KHÔNG CÓ CHỨC VỤ
  const isRegularTeacher = useMemo(() => {
    return !hasChucVu;
  }, [hasChucVu]);



  const handleConfirmExperienceCategory = async (category: "NEW" | "EXPERIENCED") => {
    setIsSubmittingExperience(true);
    try {
      const res = await confirmTeacherExperienceCategory({
        category,
        academicYearId: selectedYearId || activeAcademicYear?.id
      });
      if (res.success && res.target) {
        showToast(
          category === "NEW"
            ? "Đã xác nhận Giáo viên mới (< 2 năm): 06 tiết dự/tháng, 01 tiết dạy/tháng."
            : "Đã xác nhận Giáo viên cũ (≥ 2 năm): 02 tiết dự/tháng, 01 tiết dạy/học kỳ.",
          "success"
        );
        if (currentTeacher) {
          currentTeacher.observerType = res.target.observerType;
          currentTeacher.observeeType = res.target.observeeType;
          currentTeacher.requiredObserved = res.target.requiredObserved;
          currentTeacher.observedUnit = res.target.observedUnit;
          currentTeacher.requiredTaught = res.target.requiredTaught;
          currentTeacher.taughtUnit = res.target.taughtUnit;
          currentTeacher.targetConfirmed = true;
          currentTeacher.targetConfirmedAt = res.target.confirmedAt;
        }
        setLocalTargetConfirmed(true);
        setLocalObserverType(res.target.observerType);
        setSelfRequiredObserved(res.target.requiredObserved);
        setSelfObservedUnit(res.target.observedUnit);
        setSelfRequiredTaught(res.target.requiredTaught);
        setSelfTaughtUnit(res.target.taughtUnit);
        setShowExperienceModal(false);
        router.refresh();
      } else {
        showToast(res.error || "Không thể lưu xác nhận chỉ tiêu", "error");
      }
    } catch (err: any) {
      showToast(err?.message || "Lỗi khi lưu xác nhận chỉ tiêu", "error");
    } finally {
      setIsSubmittingExperience(false);
    }
  };

  const handleCloseExperienceModal = () => {
    setShowExperienceModal(false);
    const dismissKey = `dismiss_exp_modal_${activeAcademicYear?.id || selectedYearId || 'default'}`;
    if (typeof window !== "undefined") {
      sessionStorage.setItem(dismissKey, "true");
    }
  };

  // Chỉ có tài khoản GV có chức vụ TTCM, TBP, GĐCS, Ban ĐHCM (hoặc Quản trị viên) thì mới có tag Chế độ quản lý
  const isManagerRole = useMemo(() => {
    return managementScope !== "NONE";
  }, [managementScope]);

  // 1. Nhận diện Cơ sở của GĐCS
  const myCampusId = useMemo(() => {
    return currentTeacher?.campusId || "";
  }, [currentTeacher?.campusId]);

  const myCampus = useMemo(() => {
    return campuses.find(c => c.id === myCampusId || c.campusCode === myCampusId) || currentTeacher?.campus || null;
  }, [campuses, myCampusId, currentTeacher?.campus]);

  const myCampusName = useMemo(() => {
    return myCampus?.campusName || currentTeacher?.campus?.campusName || "Cơ sở";
  }, [myCampus, currentTeacher?.campus]);

  // 2. Nhận diện Tổ chuyên môn của TTCM
  const myTTCMDeptIds = useMemo(() => {
    const set = new Set<string>();
    if (currentTeacher?.departmentId) set.add(currentTeacher.departmentId);
    if (currentTeacher?.departmentAssignments && Array.isArray(currentTeacher.departmentAssignments)) {
      currentTeacher.departmentAssignments.forEach((da: any) => {
        if (["TTCM", "Tổ trưởng", "TO_TRUONG", "Tổ trưởng CM", "Tổ phó", "TO_PHO", "TPCM", "TPTCM"].some(k => (da.position || "").toUpperCase().includes(k.toUpperCase())) && da.departmentId) {
          set.add(da.departmentId);
        }
      });
    }
    return set;
  }, [currentTeacher?.departmentId, currentTeacher?.departmentAssignments]);

  const myTTCMDeptNames = useMemo(() => {
    const names = departments.filter(d => myTTCMDeptIds.has(d.id)).map(d => d.name);
    if (names.length > 0) return names.join(", ");
    return currentTeacher?.departmentRel?.name || "Tổ chuyên môn";
  }, [departments, myTTCMDeptIds, currentTeacher?.departmentRel?.name]);

  // 3. Nhận diện Bộ phận và các TCM trực thuộc của TBP
  const myTBPDivCodes = useMemo(() => {
    const set = new Set<string>();
    currentTeacher?.divisionAssignments?.forEach((da: any) => {
      if (da.divisionCode) set.add(normalizeDivisionCode(da.divisionCode));
    });
    currentTeacher?.divisionCodes?.forEach((dc: string) => {
      if (dc) set.add(normalizeDivisionCode(dc));
    });
    if (["BAN_DHCM", "TB_DHCM"].includes(currentTeacher?.position || "")) {
      set.add("BAN_DHCM");
    }
    return set;
  }, [currentTeacher?.divisionAssignments, currentTeacher?.divisionCodes, currentTeacher?.position]);

  const myTBPDeptIds = useMemo(() => {
    const set = new Set<string>();
    departments.forEach((d: any) => {
      const dDiv = normalizeDivisionCode(d.divisionCode);
      if (dDiv && myTBPDivCodes.has(dDiv)) {
        set.add(d.id);
      }
    });
    if (currentTeacher?.departmentId) set.add(currentTeacher.departmentId);
    return set;
  }, [departments, myTBPDivCodes, currentTeacher?.departmentId]);

  const myTBPDivisionName = useMemo(() => {
    const firstDivCode = Array.from(myTBPDivCodes)[0];
    const divObj = (props.divisions || ACADEMIC_DIVISIONS).find((d: any) => normalizeDivisionCode(d.code) === firstDivCode);
    return divObj?.name || "Bộ phận";
  }, [myTBPDivCodes, props.divisions]);

  // 4. Nhận diện Bộ phận của Giáo viên hiện tại (Dành cho Giao diện GV)
  const myTeacherDivisionCodes = useMemo(() => {
    const set = new Set<string>();
    currentTeacher?.divisionAssignments?.forEach((da: any) => {
      if (da.divisionCode) set.add(normalizeDivisionCode(da.divisionCode));
    });
    currentTeacher?.divisionCodes?.forEach((dc: string) => {
      if (dc) set.add(normalizeDivisionCode(dc));
    });
    if (currentTeacher?.departmentRel?.divisionCode) {
      set.add(normalizeDivisionCode(currentTeacher.departmentRel.divisionCode));
    }
    if (currentTeacher?.departmentId) {
      const dept = departments.find(d => d.id === currentTeacher.departmentId);
      if (dept && (dept as any).divisionCode) {
        set.add(normalizeDivisionCode((dept as any).divisionCode));
      }
      if (dept && (dept as any).blockCM) {
        const blk = ((dept as any).blockCM || "").toLowerCase();
        if (blk.includes("mam non")) set.add("BP_MAM_NON");
      }
      const deptName = (dept?.name || "").toLowerCase();
      if (deptName.includes("tiểu học")) set.add("BP_TIEU_HOC");
      if (deptName.includes("thcs") || deptName.includes("thpt") || deptName.includes("trung học")) set.add("BP_TRUNG_HOC");
      if (deptName.includes("mầm non") || deptName.includes("nhà trẻ") || deptName.includes("mẫu giáo")) set.add("BP_MAM_NON");
      if (deptName.includes("tin học") || deptName.includes("stem")) set.add("BP_STEM_ICT");
      if (deptName.includes("tiếng anh") || deptName.includes("ngoại ngữ") || deptName.includes("esl")) set.add("BP_TA_CTQT");
      if (deptName.includes("trải nghiệm") || deptName.includes("kỹ năng") || deptName.includes("cố vấn") || deptName.includes("tâm lý")) set.add("BP_HDNG_CTHS");
    }
    if (isMamNonTeacher) {
      set.add("BP_MAM_NON");
    }
    return set;
  }, [currentTeacher, departments, isMamNonTeacher]);

  const myTeacherDivisionName = useMemo(() => {
    const firstCode = Array.from(myTeacherDivisionCodes)[0];
    if (!firstCode) return "Bộ phận";
    const div = (props.divisions || ACADEMIC_DIVISIONS).find((d: any) => normalizeDivisionCode(d.code) === firstCode);
    return div?.name || firstCode;
  }, [myTeacherDivisionCodes, props.divisions]);

  // Kiểm tra một slot có thuộc bộ phận tương ứng hay không
  const checkSlotMatchesDivision = useCallback((slot: any, targetDivCodes: Set<string>) => {
    if (!slot || targetDivCodes.size === 0) return true;

    // 1. Kiểm tra tổ chuyên môn của GV dạy slot
    const hostDeptId = slot.teacher?.departmentId;
    const hostDept = departments.find(d => d.id === hostDeptId) || slot.teacher?.departmentRel;
    const hostDivCode = normalizeDivisionCode(hostDept?.divisionCode);
    if (hostDivCode && targetDivCodes.has(hostDivCode)) return true;

    // 2. Kiểm tra tổ chuyên môn mục tiêu của slot
    if (slot.targetDeptId) {
      const targetDept = departments.find(d => d.id === slot.targetDeptId);
      const targetDivCode = normalizeDivisionCode(targetDept?.divisionCode);
      if (targetDivCode && targetDivCodes.has(targetDivCode)) return true;
    }

    // 3. Phân công bộ phận của GV dạy slot
    if (slot.teacher?.divisionAssignments && Array.isArray(slot.teacher.divisionAssignments)) {
      const match = slot.teacher.divisionAssignments.some((da: any) =>
        da.divisionCode && targetDivCodes.has(normalizeDivisionCode(da.divisionCode))
      );
      if (match) return true;
    }

    // 4. Bậc học (Level) của slot
    const slotLevel = normalizeLevel(slot.level || "");
    if (slotLevel === "mam non" && targetDivCodes.has("BP_MAM_NON")) return true;
    if (slotLevel === "tieu hoc" && targetDivCodes.has("BP_TIEU_HOC")) return true;
    if ((slotLevel === "thcs" || slotLevel === "thpt") && targetDivCodes.has("BP_TRUNG_HOC")) return true;

    // 5. Fallback tên tổ chuyên môn
    const deptName = (hostDept?.name || slot.deptName || "").toLowerCase();
    if (targetDivCodes.has("BP_MAM_NON") && (deptName.includes("mầm non") || deptName.includes("nhà trẻ") || deptName.includes("mẫu giáo"))) return true;
    if (targetDivCodes.has("BP_TIEU_HOC") && deptName.includes("tiểu học")) return true;
    if (targetDivCodes.has("BP_TRUNG_HOC") && (deptName.includes("thcs") || deptName.includes("thpt") || deptName.includes("trung học"))) return true;
    if (targetDivCodes.has("BP_STEM_ICT") && (deptName.includes("tin học") || deptName.includes("stem") || deptName.includes("robotics"))) return true;
    if (targetDivCodes.has("BP_TA_CTQT") && (deptName.includes("tiếng anh") || deptName.includes("quốc tế") || deptName.includes("esl"))) return true;
    if (targetDivCodes.has("BP_HDNG_CTHS") && (deptName.includes("trải nghiệm") || deptName.includes("kỹ năng") || deptName.includes("cố vấn") || deptName.includes("tâm lý"))) return true;

    return false;
  }, [departments, normalizeLevel]);

  // DANH SÁCH TIẾT DẠY ĐƯỢC PHÂN QUYỀN TRONG CHẾ ĐỘ QUẢN LÝ (SCOPED SLOTS)
  const scopedManagementSlots = useMemo(() => {
    if (!slots || slots.length === 0) return [];
    // 1. Ban ĐHCM: Xem tất cả
    if (managementScope === "BAN_DHCM") {
      return slots;
    }
    // 2. GĐCS: Chỉ xem các tiết thuộc Cơ sở đó
    if (managementScope === "GDCS") {
      return slots.filter((s: any) => {
        const slotCampusId = s.campusId || s.teacher?.campusId;
        const slotCampusName = (s.campusName || s.teacher?.campus?.campusName || "").toLowerCase();
        const myCName = (myCampusName || "").toLowerCase();
        if (slotCampusId && myCampusId && (slotCampusId === myCampusId || slotCampusId === myCampus?.campusCode)) return true;
        if (myCName && slotCampusName && (slotCampusName.includes(myCName) || myCName.includes(slotCampusName))) return true;
        return false;
      });
    }
    // 3. TBP: Quản lý các TCM trực thuộc Bộ phận
    if (managementScope === "TBP") {
      return slots.filter((s: any) => {
        const hostDeptId = s.teacher?.departmentId;
        const targetDeptId = s.targetDeptId;
        if (hostDeptId && myTBPDeptIds.has(hostDeptId)) return true;
        if (targetDeptId && myTBPDeptIds.has(targetDeptId)) return true;
        return false;
      });
    }
    // 4. TTCM: Tổ nào thì quản lý được Tổ đó
    if (managementScope === "TTCM") {
      return slots.filter((s: any) => {
        const hostDeptId = s.teacher?.departmentId;
        const targetDeptId = s.targetDeptId;
        if (hostDeptId && myTTCMDeptIds.has(hostDeptId)) return true;
        if (targetDeptId && myTTCMDeptIds.has(targetDeptId)) return true;
        return false;
      });
    }
    return [];
  }, [slots, managementScope, myCampusId, myCampus, myCampusName, myTBPDeptIds, myTTCMDeptIds]);

  // KIỂM TRA QUYỀN THAO TÁC QUẢN TRỊ TRÊN MỘT TIẾT CỤ THỂ (SỬA, XÓA, NHẮC MAIL)
  const canManageSlot = useCallback((slot: any) => {
    if (!slot) return false;
    if (managementScope === "BAN_DHCM") return true;
    if (managementScope === "GDCS") {
      const slotCampusId = slot.campusId || slot.teacher?.campusId;
      const slotCampusName = (slot.campusName || slot.teacher?.campus?.campusName || "").toLowerCase();
      const myCName = (myCampusName || "").toLowerCase();
      if (slotCampusId && myCampusId && (slotCampusId === myCampusId || slotCampusId === myCampus?.campusCode)) return true;
      if (myCName && slotCampusName && (slotCampusName.includes(myCName) || myCName.includes(slotCampusName))) return true;
      return false;
    }
    if (managementScope === "TBP") {
      const hostDeptId = slot.teacher?.departmentId;
      const targetDeptId = slot.targetDeptId;
      return Boolean((hostDeptId && myTBPDeptIds.has(hostDeptId)) || (targetDeptId && myTBPDeptIds.has(targetDeptId)));
    }
    if (managementScope === "TTCM") {
      const hostDeptId = slot.teacher?.departmentId;
      const targetDeptId = slot.targetDeptId;
      return Boolean((hostDeptId && myTTCMDeptIds.has(hostDeptId)) || (targetDeptId && myTTCMDeptIds.has(targetDeptId)));
    }
    return false;
  }, [managementScope, myCampusId, myCampus, myCampusName, myTBPDeptIds, myTTCMDeptIds]);

  const canDeleteAnySlot = useMemo(() => {
    return managementScope === "BAN_DHCM" || isAdminRoute;
  }, [managementScope, isAdminRoute]);

  const canCreateSurprise = useMemo(() => {
    return managementScope !== "NONE" || isAdminUser;
  }, [managementScope, isAdminUser]);

  const canAssignObservation = useMemo(() => {
    return managementScope !== "NONE" || isAdminUser;
  }, [managementScope, isAdminUser]);

  useEffect(() => {
    if (!isManagerRole && !isAdminUser) {
      if (viewMode === "ADMIN") {
        setViewMode("TEACHER");
      }
    }
  }, [isManagerRole, viewMode, isAdminRoute]);

  // Tự động điều chỉnh bộ lọc mặc định phù hợp với vai trò khi chuyển sang Chế độ Quản lý
  useEffect(() => {
    if (viewMode === "ADMIN") {
      // 1. GĐCS: Cố định cơ sở của mình
      if (managementScope === "GDCS" && myCampusId && filterCampusId !== myCampusId) {
        setFilterCampusId(myCampusId);
      }
      // 2. TTCM: Cố định vào Tổ chuyên môn của mình nếu bộ lọc đang là "all" hoặc không thuộc tổ mình
      if (managementScope === "TTCM" && myTTCMDeptIds.size > 0) {
        const firstDept = Array.from(myTTCMDeptIds)[0];
        if (filterDeptId === "all" || !myTTCMDeptIds.has(filterDeptId)) {
          setFilterDeptId(firstDept);
        }
      }
    }
  }, [viewMode, managementScope, myCampusId, myTTCMDeptIds, filterCampusId, filterDeptId]);

  const ttcmAllowedDepartments = useMemo(() => {
    const allDepts = departments;
    // 1. Toàn quyền (Ban ĐHCM, Quản lý CM, Super Admin)
    if (managementScope === "BAN_DHCM") return allDepts;

    // 2. Giám đốc cơ sở (GĐCS)
    if (managementScope === "GDCS") {
      return allDepts;
    }

    // 3. Trưởng / Phó Bộ Phận (TBP)
    if (managementScope === "TBP") {
      return allDepts.filter(d => myTBPDeptIds.has(d.id));
    }

    // 4. Tổ Trưởng / Tổ Phó Chuyên Môn (TTCM)
    if (managementScope === "TTCM") {
      return allDepts.filter(d => myTTCMDeptIds.has(d.id));
    }

    // 5. Giáo viên bình thường
    if (currentTeacher?.departmentId) {
      return allDepts.filter(d => d.id === currentTeacher.departmentId);
    }
    return [];
  }, [departments, managementScope, myTBPDeptIds, myTTCMDeptIds, currentTeacher?.departmentId]);

  // Set default surprise department for TTCM or TBP
  useEffect(() => {
    if (ttcmAllowedDepartments.length > 0 && !surpriseDeptId) {
      const myDept = currentTeacher?.departmentId && ttcmAllowedDepartments.find(d => d.id === currentTeacher.departmentId);
      setSurpriseDeptId(myDept ? myDept.id : ttcmAllowedDepartments[0].id);
    }
  }, [ttcmAllowedDepartments, surpriseDeptId, currentTeacher?.departmentId]);

  const filteredTeachersForSurprise = useMemo(() => {
    let list = teachers;

    // Giới hạn phạm vi giáo viên theo danh sách tổ được phép quản lý (TBP/TTCM)
    if (!isAdminUser && !isBanDHCM && !isQLCM) {
      const allowedDeptIds = new Set(ttcmAllowedDepartments.map(d => d.id));
      list = list.filter((t: any) => {
        if (t.departmentId && allowedDeptIds.has(t.departmentId)) return true;
        if (t.departmentAssignments && Array.isArray(t.departmentAssignments)) {
          return t.departmentAssignments.some((da: any) => allowedDeptIds.has(da.departmentId));
        }
        return false;
      });
    }

    // Lọc theo tổ được chọn cụ thể nếu có
    if (surpriseDeptId && surpriseDeptId !== "all") {
      list = list.filter((t: any) => {
        if (t.departmentId === surpriseDeptId) return true;
        if (t.departmentAssignments && Array.isArray(t.departmentAssignments)) {
          return t.departmentAssignments.some((da: any) => da.departmentId === surpriseDeptId);
        }
        return false;
      });
    }

    // Không lọc theo cơ sở (surpriseCampusId) - GV dạy được dự theo Tổ chuyên môn, cơ sở dùng để chọn lớp
    return list;
  }, [teachers, surpriseDeptId, isAdminUser, isBanDHCM, isQLCM, ttcmAllowedDepartments]);

  const filteredClassesForSurprise = useMemo(() => {
    if (!activeYearClasses || activeYearClasses.length === 0) return [];
    const effectiveLevel = surpriseLevel || (isMamNonTeacher ? "Mầm non" : "Phổ thông K-12");
    const cleanDbLevel = effectiveLevel && effectiveLevel !== "all" ? normalizeLevel(effectiveLevel) : "";
    return activeYearClasses.filter((c: any) => {
      const cLvl = normalizeLevel(c.level || "");
      if (surpriseCampusId && surpriseCampusId !== "all") {
        if (!isClassInCampus(c, surpriseCampusId)) return false;
      }
      if (cleanDbLevel === "pho thong k-12") {
        if (cLvl === "mam non") return false;
      } else if (cleanDbLevel) {
        if (cLvl !== cleanDbLevel) return false;
      }
      return true;
    });
  }, [activeYearClasses, surpriseCampusId, isMamNonTeacher, surpriseLevel, isClassInCampus, normalizeLevel]);



  const allReEvalRequests = useMemo(() => {
    const list: any[] = [];
    slots.forEach((slot: any) => {
      slot.registrations?.forEach((reg: any) => {
        if (reg.evaluation && reg.evaluation.reEvaluationStatus && reg.evaluation.reEvaluationStatus !== "DRAFT") {
          list.push({
            evaluation: reg.evaluation,
            registration: reg,
            slot: slot,
            evaluator: reg.teacher,
            hostTeacher: slot.teacher
          });
        }
      });
    });
    return list.sort((a, b) => {
      const tA = a.evaluation.reEvaluationRequestedAt ? new Date(a.evaluation.reEvaluationRequestedAt).getTime() : 0;
      const tB = b.evaluation.reEvaluationRequestedAt ? new Date(b.evaluation.reEvaluationRequestedAt).getTime() : 0;
      return tB - tA;
    });
  }, [slots]);

  const pendingReEvalCount = useMemo(() => {
    return allReEvalRequests.filter(r => r.evaluation.reEvaluationStatus === "REQUESTED").length;
  }, [allReEvalRequests]);

  const filteredReEvalRequests = useMemo(() => {
    return allReEvalRequests.filter((item) => {
      if (reEvalFilterStatus !== "ALL" && item.evaluation.reEvaluationStatus !== reEvalFilterStatus) {
        return false;
      }
      if (reEvalSearchQuery.trim()) {
        const q = reEvalSearchQuery.toLowerCase();
        const matchEvaluator = (item.evaluator?.teacherName || "").toLowerCase().includes(q) || (item.evaluator?.email || "").toLowerCase().includes(q);
        const matchHost = (item.hostTeacher?.teacherName || "").toLowerCase().includes(q);
        const matchTopic = (item.slot?.topic || "").toLowerCase().includes(q);
        const matchClass = (item.slot?.className || item.slot?.grade || "").toLowerCase().includes(q);
        const matchSubject = (item.slot?.subjectName || "").toLowerCase().includes(q);
        return matchEvaluator || matchHost || matchTopic || matchClass || matchSubject;
      }
      return true;
    });
  }, [allReEvalRequests, reEvalFilterStatus, reEvalSearchQuery]);

  const handleRequestReEval = async () => {
    if (!reEvalModal) return;
    if (!reEvalReason.trim()) {
      setReEvalError("Vui lòng nhập lý do xin đánh giá lại!");
      showToast("Vui lòng nhập lý do xin đánh giá lại!", "error");
      return;
    }
    setReEvalError(null);
    setReEvalSubmitting(true);
    const res = await requestReEvaluation({
      registrationId: reEvalModal.registration.id,
      evaluationId: reEvalModal.registration.evaluation?.id,
      reason: reEvalReason.trim()
    });
    setReEvalSubmitting(false);
    if (res.success) {
      showToast("Đã gửi yêu cầu xét duyệt đánh giá lại tới Ban Quản trị!", "success");
      setReEvalModal(null);
      setReEvalReason("");
      setReEvalError(null);
      if (evalModal) setEvalModal(null);
      refreshSlots();
    } else {
      setReEvalError(res.error || "Gửi yêu cầu thất bại");
      showToast(res.error || "Gửi yêu cầu thất bại", "error");
    }
  };

  const handleApproveReEval = async () => {
    if (!adminReEvalModal) return;
    setAdminReEvalSubmitting(true);
    const res = await approveReEvaluation({
      evaluationId: adminReEvalModal.request.evaluation.id,
      registrationId: adminReEvalModal.request.registration.id,
      adminNote: adminReEvalNote.trim()
    });
    setAdminReEvalSubmitting(false);
    if (res.success) {
      showToast("Đã phê duyệt mở lại phiếu và gửi Email thông báo tới GVBM thành công!", "success");
      setAdminReEvalModal(null);
      setAdminReEvalNote("");
      refreshSlots();
    } else {
      showToast(res.error || "Phê duyệt thất bại", "error");
    }
  };

  const handleRejectReEval = async () => {
    if (!adminReEvalModal) return;
    if (!adminReEvalNote.trim()) {
      showToast("Vui lòng nhập lý do từ chối để phản hồi cho GVBM!", "error");
      return;
    }
    setAdminReEvalSubmitting(true);
    const res = await rejectReEvaluation({
      evaluationId: adminReEvalModal.request.evaluation.id,
      registrationId: adminReEvalModal.request.registration.id,
      adminNote: adminReEvalNote.trim()
    });
    setAdminReEvalSubmitting(false);
    if (res.success) {
      showToast("Đã từ chối yêu cầu và gửi Email phản hồi tới GVBM!", "info");
      setAdminReEvalModal(null);
      setAdminReEvalNote("");
      refreshSlots();
    } else {
      showToast(res.error || "Từ chối thất bại", "error");
    }
  };

  const openEvalModal = (registration: any, slot: any, isSupplemental = false) => {
    // Nếu là nộp phiếu bổ sung
    if (isSupplemental) {
      if (!registration?.isApproved) {
        showToast("Tiết dạy này chưa được Giáo viên giảng dạy xác nhận dự giờ. Không thể nộp phiếu bổ sung!", "error");
        return;
      }
      const slotD = new Date(slot.date);
      const now = new Date();
      if (slotD > now) {
        showToast("Tiết học chưa diễn ra, không thể nộp phiếu bổ sung trước thời gian dạy!", "error");
        return;
      }
      const endOfSlotMonth = new Date(slotD.getFullYear(), slotD.getMonth() + 1, 0, 23, 59, 59, 999);
      if (now > endOfSlotMonth) {
        showToast(`Đã hết hạn bổ sung phiếu cho tiết học này! Thời hạn bổ sung chỉ áp dụng đến hết tháng phát sinh tiết dự (${slotD.getMonth() + 1}/${slotD.getFullYear()}).`, "error");
        return;
      }
      setIsSupplementalEval(true);
      setSupplementalReasonText(registration.evaluation?.supplementalReason || "");
    } else {
      if (registration?.evaluation?.isSupplemental) {
        setIsSupplementalEval(true);
        setSupplementalReasonText(registration.evaluation?.supplementalReason || "");
      } else {
        const slotD = new Date(slot?.date);
        const now = new Date();
        const isPastDate = !isNaN(slotD.getTime()) && new Date(slotD.getFullYear(), slotD.getMonth(), slotD.getDate()) < new Date(now.getFullYear(), now.getMonth(), now.getDate());

        // Nếu tiết đã qua ngày và chưa có phiếu, giáo viên phải nộp theo quy trình phiếu dự giờ bổ sung
        if (!registration?.evaluation && !isAdminUser && isPastDate) {
          openEvalModal(registration, slot, true);
          return;
        }

        setIsSupplementalEval(false);
        setSupplementalReasonText("");

        // Nếu là đánh giá mới (chưa có phiếu) và không phải Admin, chỉ cho phép đánh giá trong tháng hiện tại
        if (!registration?.evaluation && !isAdminUser && slot?.date) {
          const monthStatus = getSlotMonthStatus(slot.date);
          if (monthStatus !== "CURRENT") {
            const slotD = new Date(slot.date);
            const now = new Date();
            const slotMonthStr = !isNaN(slotD.getTime()) ? `${slotD.getMonth() + 1}/${slotD.getFullYear()}` : "";
            const curMonthStr = `${now.getMonth() + 1}/${now.getFullYear()}`;
            showToast(
              `Chỉ được phép đánh giá các tiết dạy diễn ra trong tháng hiện tại (Tháng ${curMonthStr}). Tiết dạy này thuộc thời gian tháng ${slotMonthStr} nên không thể đánh giá!`,
              "error"
            );
            return;
          }
        }
      }
    }

    const isMN = slot.level === "Mầm non";
    if (registration.evaluation) {
      let parsedScores = Array(18).fill(0);
      let actualGeneralComment = registration.evaluation.generalComment || "";
      
      if (isMN) {
        try {
          const parsed = JSON.parse(registration.evaluation.generalComment);
          if (parsed && Array.isArray(parsed.scores)) {
            parsedScores = parsed.scores;
            actualGeneralComment = parsed.text || "";
          }
        } catch (e) {
          parsedScores = [
            registration.evaluation.criterion1 || 0,
            registration.evaluation.criterion2 || 0,
            registration.evaluation.criterion3 || 0,
            registration.evaluation.criterion4 || 0,
            registration.evaluation.criterion5 || 0,
            ...Array(13).fill(0)
          ];
        }
      } else {
        setEvalK12Scores([
          registration.evaluation.score1 || 0,
          registration.evaluation.score2 || 0,
          registration.evaluation.score3 || 0,
          registration.evaluation.score4 || 0,
          registration.evaluation.score5 || 0,
          registration.evaluation.score6 || 0,
          registration.evaluation.score7 || 0,
          registration.evaluation.score8 || 0,
          registration.evaluation.score9 || 0,
          registration.evaluation.score10 || 0,
          registration.evaluation.score11 || 0
        ]);
      }
      
      setEvalCriteria(isMN ? parsedScores : [0, 0, 0, 0, 0]);
      setEvalStrengths(registration.evaluation.strengths || "");
      setEvalImprovements(registration.evaluation.improvements || "");
      setEvalGeneral(actualGeneralComment);
      setEvalOverall(registration.evaluation.overallRating || "");
      setTeacherFeedbackText(registration.evaluation.teacherFeedback || "");
    } else {
      setEvalCriteria(isMN ? Array(18).fill(0) : [0, 0, 0, 0, 0]);
      setEvalK12Scores([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
      setEvalStrengths("");
      setEvalImprovements("");
      setEvalGeneral("");
      setEvalOverall("");
      setTeacherFeedbackText("");
    }

    // Check if there is a local draft saved in browser
    if (typeof window !== "undefined") {
      const draftKey = `skyline_eval_draft_${slot.id}_${registration.id}`;
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed) {
            setHasEvalDraft(true);
            if (parsed.timestamp) setEvalDraftSavedAt(new Date(parsed.timestamp));
          }
        } catch (e) {
          setHasEvalDraft(false);
        }
      } else {
        setHasEvalDraft(false);
        setEvalDraftSavedAt(null);
      }
    }

    setEvalModal({ registration, slot })
  }

  const handleRestoreDraft = () => {
    if (!evalModal?.slot?.id || !evalModal?.registration?.id || typeof window === "undefined") return;
    const draftKey = `skyline_eval_draft_${evalModal.slot.id}_${evalModal.registration.id}`;
    const saved = localStorage.getItem(draftKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.evalK12Scores && Array.isArray(parsed.evalK12Scores)) setEvalK12Scores(parsed.evalK12Scores);
        if (parsed.evalCriteria && Array.isArray(parsed.evalCriteria)) setEvalCriteria(parsed.evalCriteria);
        if (parsed.evalStrengths != null) setEvalStrengths(parsed.evalStrengths);
        if (parsed.evalImprovements != null) setEvalImprovements(parsed.evalImprovements);
        if (parsed.evalGeneral != null) setEvalGeneral(parsed.evalGeneral);
        if (parsed.evalOverall != null) setEvalOverall(parsed.evalOverall);
        showToast("Đã khôi phục dữ liệu từ bản nháp!", "success");
      } catch (e) {
        showToast("Không thể khôi phục bản nháp", "error");
      }
    }
  };

  const handleSaveLocalDraft = useCallback(() => {
    if (!evalModal?.slot?.id || !evalModal?.registration?.id || typeof window === "undefined") return;
    const draftKey = `skyline_eval_draft_${evalModal.slot.id}_${evalModal.registration.id}`;
    const draftData = {
      evalK12Scores,
      evalCriteria,
      evalStrengths,
      evalImprovements,
      evalGeneral,
      evalOverall,
      timestamp: new Date().toISOString()
    };
    localStorage.setItem(draftKey, JSON.stringify(draftData));
    setEvalDraftSavedAt(new Date());
    setHasEvalDraft(true);
  }, [evalModal?.slot?.id, evalModal?.registration?.id, evalK12Scores, evalCriteria, evalStrengths, evalImprovements, evalGeneral, evalOverall]);

  // [PHASE 2] Automatic Debounced Local Draft Saving (1.5s debounce)
  useEffect(() => {
    if (!evalModal?.slot?.id || !evalModal?.registration?.id || typeof window === "undefined") return;
    const isApprovedForReEval = evalModal.registration.evaluation?.reEvaluationStatus === "APPROVED";
    const isDraft = evalModal.registration.evaluation?.reEvaluationStatus === "DRAFT";
    const isReadOnlyMode = !!evalModal.registration.evaluation && !isApprovedForReEval && !isDraft;
    if (isReadOnlyMode) return;

    const hasContent = (evalK12Scores.some(s => s > 0)) ||
      (evalCriteria.some(c => c > 0)) ||
      evalStrengths.trim().length > 0 ||
      evalImprovements.trim().length > 0 ||
      evalGeneral.trim().length > 0;

    if (!hasContent) return;

    const timer = setTimeout(() => {
      handleSaveLocalDraft();
    }, 1500);

    return () => clearTimeout(timer);
  }, [
    evalModal?.slot?.id,
    evalModal?.registration?.id,
    evalModal?.registration?.evaluation?.reEvaluationStatus,
    evalModal?.registration?.evaluation,
    evalK12Scores,
    evalCriteria,
    evalStrengths,
    evalImprovements,
    evalGeneral,
    evalOverall,
    handleSaveLocalDraft
  ]);

  const calculateK12Ranking = (scores: number[]) => {
    return getK12RankingDetails(scores).rating;
  }

  
  const handleSurpriseSubmit = async (isDraft: boolean, options?: { existingSlotId?: string; forceNewSlot?: boolean; isCthsLog?: boolean; workItems?: any[]; totalPeriods?: number; customPayload?: any }) => {
    if (options?.customPayload) {
      setSurpriseSubmitting(true);
      const res = await createSurpriseObservation(options.customPayload);
      setSurpriseSubmitting(false);

      if (res.success) {
        showToast(res.message || (isDraft ? "Đã lưu nháp lịch làm việc CTHS!" : "Đã ghi nhận buổi làm việc tại cơ sở thành công!"), "success");
        setShowCreateModal(false);
        refreshSlots();
        setSurpriseTopic("");
        setSurpriseTeacherId("");
        setSurpriseGeneral("");
        setActiveMainTab("overview_slots");
      } else {
        showToast(res.error || "Không thể ghi nhận buổi làm việc CTHS!", "error");
      }
      return;
    }

    const isCths = isCthsDepartment(surpriseDeptId) || options?.isCthsLog;

    if (isCths) {
      if (!surpriseDate) {
        showToast("Vui lòng chọn Ngày làm việc!", "error");
        return;
      }
      if (surpriseDate < minAllowedDate) {
        showToast("Không thể chọn ngày thuộc các tháng trước. Vui lòng chọn ngày trong tháng hiện tại hoặc các tháng sau!", "error");
        return;
      }
      const cthsWorkItems = options?.workItems || [];
      const totalPeriods = options?.totalPeriods || 1;
      const cthsTargetTeacherId = surpriseTeacherId || currentTeacher?.id;
      if (!cthsTargetTeacherId) {
        showToast("Vui lòng chọn Nhân sự thực hiện / Giáo viên phối hợp!", "error");
        return;
      }

      const campusObj = campuses.find((c: any) => c.id === surpriseCampusId) || currentTeacher?.campus;
      const payload: any = {
        teacherId: cthsTargetTeacherId,
        targetDeptId: surpriseDeptId || undefined,
        campusId: surpriseCampusId || currentTeacher?.campusId || undefined,
        campusName: campusObj?.campusName || undefined,
        classId: surpriseClassId || undefined,
        className: surpriseClassName || "Cơ sở",
        level: "Khối CTHS",
        grade: "Tổ CTHS",
        subjectId: undefined,
        subjectName: "Công tác học sinh (CTHS)",
        topic: surpriseTopic.trim() || `Buổi làm việc tại ${campusObj?.campusName || "cơ sở"}`,
        date: surpriseDate,
        period: surprisePeriod || `Tiết 1 - ${totalPeriods}`,
        room: surpriseRoom || "Phòng CTHS / Cơ sở",
        totalScore: null,
        overallRating: "Ghi nhận công tác",
        strengths: "",
        improvements: "",
        generalComment: JSON.stringify({
          type: "CTHS_WORK_LOG",
          totalPeriods: totalPeriods,
          campusName: campusObj?.campusName,
          workItems: cthsWorkItems,
          notes: surpriseGeneral.trim()
        }),
        isDraft: isDraft,
        isCthsLog: true,
        requestOrigin: "CTHS_WORK_LOG",
        existingSlotId: options?.existingSlotId,
        forceNewSlot: options?.forceNewSlot
      };

      setSurpriseSubmitting(true);
      const res = await createSurpriseObservation(payload);
      setSurpriseSubmitting(false);

      if (res.success) {
        showToast(res.message || (isDraft ? "Đã lưu nháp buổi làm việc CTHS!" : "Đã ghi nhận buổi làm việc tại cơ sở thành công!"), "success");
        setShowCreateModal(false);
        refreshSlots();
        setSurpriseTopic("");
        setSurpriseTeacherId("");
        setSurpriseGeneral("");
        setActiveMainTab("overview_slots");
      } else {
        showToast(res.error || "Không thể ghi nhận buổi làm việc CTHS!", "error");
      }
      return;
    }

    if (!surpriseTeacherId) {
      showToast("Vui lòng chọn Giáo viên được dự giờ!", "error");
      return;
    }
    if (!surpriseSubjectName && !surpriseSubjectId) {
      showToast("Vui lòng chọn hoặc nhập Môn học!", "error");
      return;
    }
    if (!surpriseTopic.trim()) {
      showToast("Vui lòng nhập Chủ đề / Nội dung bài dạy!", "error");
      return;
    }
    if (!surpriseDate) {
      showToast("Vui lòng chọn Ngày dự giờ!", "error");
      return;
    }
    if (surpriseDate < minAllowedDate) {
      showToast("Không thể chọn ngày thuộc các tháng trước. Vui lòng chọn ngày trong tháng hiện tại hoặc các tháng sau!", "error");
      return;
    }
    if (!isDraft && !surpriseImprovements.trim()) {
      showToast("Vui lòng nhập 'Nội dung cần cải thiện / Góp ý phát triển' trước khi hoàn tất biên bản!", "error");
      return;
    }

    const isK12 = surpriseLevel !== "Mầm non";
    const totalScore = isK12 
      ? surpriseScoresK12.reduce((a, b) => a + b, 0)
      : surpriseScoresMN.reduce((a, b) => a + b, 0);

    const payload: any = {
      teacherId: surpriseTeacherId,
      targetDeptId: surpriseDeptId || undefined,
      campusId: surpriseCampusId || undefined,
      classId: surpriseClassId || undefined,
      className: surpriseClassName || undefined,
      level: surpriseLevel || "Phổ thông K-12",
      grade: surpriseGrade || "Khối",
      subjectId: surpriseSubjectId || undefined,
      subjectName: surpriseSubjectName || "Môn học",
      topic: surpriseTopic.trim(),
      date: surpriseDate,
      period: surprisePeriod,
      room: surpriseRoom || "Phòng học",
      totalScore: totalScore,
      overallRating: surpriseOverall || (isK12 ? calculateK12Ranking(surpriseScoresK12) : calculateMamNonRanking(surpriseScoresMN)),
      strengths: surpriseStrengths.trim(),
      improvements: surpriseImprovements.trim(),
      generalComment: surpriseGeneral.trim(),
      isDraft: isDraft,
      existingSlotId: options?.existingSlotId,
      forceNewSlot: options?.forceNewSlot
    };

    if (isK12) {
      payload.score1 = surpriseScoresK12[0];
      payload.score2 = surpriseScoresK12[1];
      payload.score3 = surpriseScoresK12[2];
      payload.score4 = surpriseScoresK12[3];
      payload.score5 = surpriseScoresK12[4];
      payload.score6 = surpriseScoresK12[5];
      payload.score7 = surpriseScoresK12[6];
      payload.score8 = surpriseScoresK12[7];
      payload.score9 = surpriseScoresK12[8];
      payload.score10 = surpriseScoresK12[9];
      payload.score11 = surpriseScoresK12[10];
    } else {
      payload.criterion1 = Math.round(surpriseScoresMN[0] || 0);
      payload.criterion2 = Math.round(surpriseScoresMN[1] || 0);
      payload.criterion3 = Math.round(surpriseScoresMN[2] || 0);
      payload.criterion4 = Math.round(surpriseScoresMN[3] || 0);
      payload.criterion5 = Math.round(surpriseScoresMN[4] || 0);
      payload.generalComment = JSON.stringify({
        scores: surpriseScoresMN,
        text: surpriseGeneral.trim()
      });
    }

    if (selectedTeachingPlanLink) {
      payload.teachingPlanLink = selectedTeachingPlanLink;
    }
    setSurpriseSubmitting(true);
    const res = await createSurpriseObservation(payload);
    setSurpriseSubmitting(false);

    if (res.success) {
      showToast(res.message || (isDraft ? "Đã lưu nháp phiếu đánh giá!" : "Đã hoàn thành đánh giá dự giờ đột xuất!"), "success");
      setShowCreateModal(false);
      refreshSlots();
      // Reset form
      setSurpriseTopic("");
      setSurpriseTeacherId("");
      setSurpriseScoresK12(Array(11).fill(0));
      setSurpriseScoresMN(Array(18).fill(0));
      setSurpriseStrengths("");
      setSurpriseImprovements("");
      setSurpriseGeneral("");
      setSurpriseOverall("");
      // Switch to overview or evaluations tab
      setActiveMainTab("overview_slots");
    } else {
      showToast(res.error || "Không thể tạo dự giờ đột xuất!", "error");
    }
  };

  const handleSubmitEval = async () => {
    if (!evalModal) return
    const isK12 = evalModal.slot.level !== "Mầm non"

    if (!evalImprovements || !evalImprovements.trim()) {
      showToast("Vui lòng nhập 'Nội dung cần cải thiện / Góp ý phát triển' trước khi nộp phiếu đánh giá!", "error");
      return;
    }
    
    const payload: any = {
      registrationId: evalModal.registration.id,
      slotId: evalModal.slot.id,
      strengths: evalStrengths.trim(),
      improvements: evalImprovements.trim(),
      generalComment: evalGeneral.trim(),
      overallRating: evalOverall
    }

    if (isK12) {
      const sum = evalK12Scores.reduce((a, b) => a + b, 0)
      payload.score1 = evalK12Scores[0]
      payload.score2 = evalK12Scores[1]
      payload.score3 = evalK12Scores[2]
      payload.score4 = evalK12Scores[3]
      payload.score5 = evalK12Scores[4]
      payload.score6 = evalK12Scores[5]
      payload.score7 = evalK12Scores[6]
      payload.score8 = evalK12Scores[7]
      payload.score9 = evalK12Scores[8]
      payload.score10 = evalK12Scores[9]
      payload.score11 = evalK12Scores[10]
      payload.totalScore = sum
    } else {
      if (evalCriteria.length < 18 || evalCriteria.some(c => c === undefined || c === null)) {
        showToast("Vui lòng đánh giá đầy đủ 18 yêu cầu!", "error");
        return;
      }
      const sum = evalCriteria.reduce((a, b) => a + b, 0);
      payload.totalScore = sum;
      payload.generalComment = JSON.stringify({
        scores: evalCriteria,
        text: evalGeneral.trim()
      });
      payload.criterion1 = Math.round(evalCriteria[0]);
      payload.criterion2 = Math.round(evalCriteria[1]);
      payload.criterion3 = Math.round(evalCriteria[2]);
      payload.criterion4 = Math.round(evalCriteria[3]);
      payload.criterion5 = Math.round(evalCriteria[4]);
    }

    if (!evalOverall) { showToast("Vui lòng chọn xếp loại tổng thể!", "error"); return }

    if (isSupplementalEval) {
      if (!supplementalReasonText || !supplementalReasonText.trim()) {
        showToast("Lý do nộp bổ sung phiếu là bắt buộc. Vui lòng ghi rõ lý do chưa nộp kịp thời!", "error");
        return;
      }
      if (!evalImprovements || !evalImprovements.trim()) {
        showToast("Nội dung cần cải thiện / Góp ý phát triển là bắt buộc. Vui lòng nhập nhận xét!", "error");
        return;
      }

      setEvalSubmitting(true);
      const res = await submitSupplementalEvaluation({
        ...payload,
        supplementalReason: supplementalReasonText.trim()
      });
      setEvalSubmitting(false);

      if (res.success) {
        if (typeof window !== "undefined" && evalModal) {
          const draftKey = `skyline_eval_draft_${evalModal.slot.id}_${evalModal.registration.id}`;
          localStorage.removeItem(draftKey);
        }
        showToast(res.message || "Đã nộp phiếu dự giờ bổ sung thành công! Đang chờ Giáo viên giảng dạy xét duyệt.", "success");
        setEvalModal(null);
        refreshSlots();
      } else {
        showToast(res.error || "Lỗi nộp phiếu bổ sung!", "error");
      }
      return;
    }

    setEvalSubmitting(true)
    const res = await submitEvaluation(payload)
    setEvalSubmitting(false)
    if (res.success) {
      if (typeof window !== "undefined" && evalModal) {
        const draftKey = `skyline_eval_draft_${evalModal.slot.id}_${evalModal.registration.id}`;
        localStorage.removeItem(draftKey);
      }
      showToast("Đã lưu và hoàn thành biên bản! Hệ thống đã tự động gửi Email thông báo kết quả tới Giáo viên dạy & Người dự.", "success")
      setEvalModal(null)
      refreshSlots()
    } else {
      showToast(res.error || "Lỗi nộp phiếu!", "error")
    }
  }

  const handleAcknowledgeAndFeedback = async () => {
    if (!evalModal?.registration?.evaluation?.id && !evalModal?.registration?.id && !evalModal?.slot?.id) return;
    setTeacherFeedbackSubmitting(true);
    try {
      const res = await acknowledgeAndFeedbackEvaluation({
        evaluationId: evalModal.registration?.evaluation?.id,
        registrationId: evalModal.registration?.id,
        feedback: teacherFeedbackText
      });
      if (res.success) {
        showToast(res.message || "Đã xác nhận tiếp thu góp ý thành công!", "success");
        const updatedAckAt = res.evaluation?.teacherAcknowledgedAt ? new Date(res.evaluation.teacherAcknowledgedAt) : new Date();
        const updatedFeedback = teacherFeedbackText.trim() || "Đã tiếp thu toàn bộ góp ý chuyên môn.";

        // 1. Cập nhật evalModal ngay lập tức
        setEvalModal((prev: any) => {
          if (!prev) return null;
          return {
            ...prev,
            slot: {
              ...(prev.slot || {}),
              status: "COMPLETED"
            },
            registration: {
              ...prev.registration,
              evaluation: {
                ...(prev.registration?.evaluation || {}),
                teacherAcknowledgedAt: updatedAckAt,
                teacherFeedback: updatedFeedback,
                teacherFeedbackAt: updatedAckAt
              }
            }
          };
        });

        // 2. Cập nhật tức thì vào slots và personalSlots trong state để bảng bên ngoài đổi trạng thái ngay
        const targetSlotId = evalModal.slot?.id;
        const targetRegId = evalModal.registration?.id;
        const targetEvalId = evalModal.registration?.evaluation?.id;

        const updateSlotItem = (s: any) => {
          if (s.id !== targetSlotId) return s;
          return {
            ...s,
            status: "COMPLETED",
            registrations: (s.registrations || []).map((r: any) => {
              if (r.id === targetRegId || (targetEvalId && r.evaluation?.id === targetEvalId)) {
                return {
                  ...r,
                  evaluation: {
                    ...(r.evaluation || {}),
                    teacherAcknowledgedAt: updatedAckAt,
                    teacherFeedback: updatedFeedback,
                    teacherFeedbackAt: updatedAckAt
                  }
                };
              }
              return r;
            })
          };
        };

        setSlots((prev: any[]) => prev.map(updateSlotItem));
        setPersonalSlots((prev: any[]) => prev.map(updateSlotItem));

        router.refresh();
        refreshSlots();
      } else {
        showToast(res.error || "Không thể gửi phản hồi", "error");
      }
    } catch (err: any) {
      console.error("Lỗi khi xác nhận tiếp thu góp ý:", err);
      showToast(err?.message || "Đã xảy ra lỗi khi gửi phản hồi!", "error");
    } finally {
      setTeacherFeedbackSubmitting(false);
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reqTeacherId) {
      showToast("Vui lòng chọn Giáo viên dạy!", "error")
      return
    }
    if (!reqDate) {
      showToast("Vui lòng chọn ngày dạy!", "error")
      return
    }
    if (reqDate < minAllowedDate) {
      showToast("Không thể chọn ngày thuộc các tháng trước. Vui lòng chọn ngày trong tháng hiện tại hoặc các tháng sau!", "error")
      return
    }

    const selectedClass = classes.find((c: any) => c.id === reqClassId)
    const selectedSub = subjects.find((s: any) => s.id === reqSubjectId)
    const resolvedSubjectName = selectedSub
      ? selectedSub.subjectName
      : (reqSubjectId === "Khác/Chuyên đề" || reqSubjectId === "other" ? "Khác/Chuyên đề" : reqSubjectId || "Khác/Chuyên đề")
    const resolvedSubjectId = selectedSub ? selectedSub.id : null

    setSubmitting(true)
    startTransition(async () => {
      try {
        const res = await requestObservationSlot({
          targetTeacherId: reqTeacherId,
          targetDeptId: reqDeptId || undefined,
          classId: reqClassId || undefined,
          className: selectedClass ? selectedClass.className : undefined,
          level: reqLevel || (selectedClass ? selectedClass.level : "ALL"),
          grade: reqGrade || (selectedClass ? selectedClass.grade : "Khối"),
          subjectId: resolvedSubjectId || undefined,
          subjectName: resolvedSubjectName,
          topic: reqTopic || "Yêu cầu dự giờ",
          date: reqDate,
          period: reqPeriod,
          notes: reqNotes,
          academicYearId: filterAcademicYearId,
          tkbSlotId: linkedTkbSlotId || undefined,
          teachingPlanLink: selectedTeachingPlanLink || undefined,
        } as any)
        setSubmitting(false)
        if (res.success) {
          showToast("Đã gửi đề xuất xin dự giờ và gửi Email thông báo tới Giáo viên dạy thành công!", "success")
          setReqTeacherId("")
          setReqTopic("")
          setReqNotes("")
          setReqDate("")
          setShowCreateModal(false)
          refreshSlots()
        } else {
          showToast(res.error || "Không thể gửi yêu cầu!", "error")
        }
      } catch (err: any) {
        setSubmitting(false)
        showToast(err?.message || "Đã xảy ra lỗi khi gửi yêu cầu!", "error")
      }
    })
  }

  const handleRespondRequest = async (slotId: string, accept: boolean, reason?: string) => {
    setSubmitting(true)
    startTransition(async () => {
      const res = await respondToObservationRequest(slotId, accept, reason)
      setSubmitting(false)
      if (res.success) {
        showToast(accept ? "Đã xác nhận & đồng ý cho dự giờ!" : "Đã từ chối yêu cầu dự giờ.", accept ? "success" : "info")
        setDecliningSlotId(null)
        setDeclineReason("")
        refreshSlots()
      } else {
        showToast(res.error || "Thao tác thất bại!", "error")
      }
    })
  }

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (newDate && newDate < minAllowedDate) {
      showToast("Không thể chọn ngày thuộc các tháng trước. Vui lòng chọn ngày trong tháng hiện tại hoặc các tháng sau!", "error");
      return;
    }
    const isMN = isMamNonTeacher;
    if (isMN) {
      if (!newGrade || !newChuDe.trim() || !newHoatDong.trim() || !newDeTai.trim() || !newDate || !newStartTime || !newEndTime || !newCampusId) {
        showToast("Vui lòng điền đầy đủ các thông tin bắt buộc (*)", "error"); return
      }
    } else {
      if (!newLevel || !newGrade || !newTopic || !newDate || !newStartTime || !newEndTime || !newCampusId) {
        showToast("Vui lòng điền đầy đủ các thông tin bắt buộc (*)", "error"); return
      }
      if (!newSubjectId) { showToast("Vui lòng chọn môn học!", "error"); return }
      if (newSubjectId === "other" && !newSubjectName.trim()) { showToast("Vui lòng nhập tên môn học khác!", "error"); return }
    }
    setSubmitting(true)
    const selectedSub = subjects.find(s => s.id === newSubjectId)
    const subName = isMN ? `${newChuDe} | ${newHoatDong}` : (selectedSub ? selectedSub.subjectName : newSubjectName || "Khác")
    const topicText = isMN ? newDeTai : newTopic
    const selectedCampus = campuses.find(c => c.id === newCampusId)
    const campusNameStr = selectedCampus ? selectedCampus.campusName : ""
    let classNameStr = newClassNameText
    if (newClassId && newClassId !== "other") { const selClass = classes.find(c => c.id === newClassId); if (selClass) classNameStr = selClass.className }
    let res;
    if (editSlotId) {
      res = await updateObservationSlot(editSlotId, {
        subjectId: (!isMN && newSubjectId && newSubjectId !== "other") ? newSubjectId : undefined,
        subjectName: subName, level: isMN ? "Mầm non" : newLevel, grade: newGrade, topic: topicText, date: newDate,
        startTime: newStartTime, endTime: newEndTime, isDoublePeriod: newIsDoublePeriod,
        room: classNameStr, description: newDescription, visibilityType: newVisibility,
        sendEmailNotif: sendEmailNotif,
        notifMode: "SELECTED",
        selectedMemberIds: selectedEmailTeacherIds,
        targetDeptId: newVisibility === "DEPARTMENT" ? newTargetDeptId : undefined,
        campusId: newCampusId, campusName: campusNameStr,
        classId: (newClassId && newClassId !== "other") ? newClassId : undefined,
        className: classNameStr,
        lessonPlanName: newLessonPlanName || undefined, lessonPlanData: newLessonPlanData || undefined
      });
    } else {
      res = await createObservationSlot({
        subjectId: (!isMN && newSubjectId && newSubjectId !== "other") ? newSubjectId : undefined,
        subjectName: subName, level: isMN ? "Mầm non" : newLevel, grade: newGrade, topic: topicText, date: newDate,
        startTime: newStartTime, endTime: newEndTime, isDoublePeriod: newIsDoublePeriod,
        room: classNameStr, description: newDescription, visibilityType: newVisibility,
        sendEmailNotif: sendEmailNotif,
        notifMode: "SELECTED",
        selectedMemberIds: selectedEmailTeacherIds,
        targetDeptId: newVisibility === "DEPARTMENT" ? newTargetDeptId : undefined,
        campusId: newCampusId, campusName: campusNameStr,
        classId: (newClassId && newClassId !== "other") ? newClassId : undefined,
        className: classNameStr,
        lessonPlanName: newLessonPlanName || undefined, lessonPlanData: newLessonPlanData || undefined,
        tkbSlotId: linkedTkbSlotId || undefined,
        teachingPlanLink: selectedTeachingPlanLink || undefined
      } as any);
    }
    setSubmitting(false)
    if (res.success) {
      showToast(editSlotId ? "Cập nhật tiết dạy thành công!" : "Đăng ký tiết dạy thành công và đã tự động gửi Email thông báo tới các GV trong Tổ chuyên môn!", "success")
      setShowCreateModal(false)
      resetCreateForm()
      refreshSlots()
    } else {
      showToast(res.error || "Lỗi tạo tiết dạy!", "error")
    }
  }

  const monthlyStats = useMemo(() => {
    const stats: Record<string, { monthStr: string; year: number; month: number; taughtCount: number; taughtSurpriseCount: number; observedCount: number; observedSurpriseCount: number }> = {};
    (slots || []).forEach(slot => {
      const slotDate = new Date(slot.date);
      if (isNaN(slotDate.getTime())) return;
      const year = slotDate.getFullYear();
      const month = slotDate.getMonth() + 1;
      const key = `${year}-${month.toString().padStart(2, "0")}`;
      
      const isHost = slot.teacherId === currentTeacher?.id;
      const isAssignedCreator = isAssignedSlotCreator(slot, currentTeacher?.id);
      const isObserverApproved = (slot.registrations || []).some((r: any) => r.teacherId === currentTeacher?.id && (r.isApproved || slot.requestOrigin === "ASSIGNED"));
      const isSurprise = isSurpriseSlot(slot);
      
      if (!stats[key]) {
        stats[key] = {
          monthStr: `Tháng ${month.toString().padStart(2, "0")}/${year}`,
          year,
          month,
          taughtCount: 0,
          taughtSurpriseCount: 0,
          observedCount: 0,
          observedSurpriseCount: 0
        };
      }
      
      const countWeight = slot.isDoublePeriod ? 2 : 1;
      if (isHost) {
        const approvedRegs = (slot.registrations || []).filter((r: any) => r.isApproved || isSurprise || slot.requestOrigin === "ASSIGNED");
        const allEvaluated = approvedRegs.length > 0 && approvedRegs.some((r: any) => !!r.evaluation);
        if (allEvaluated) {
          stats[key].taughtCount += countWeight;
          if (isSurprise) stats[key].taughtSurpriseCount += countWeight;
        }
      }
      if (isObserverApproved) {
        const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id && r.isApproved);
        if (myReg && myReg.evaluation) {
          stats[key].observedCount += countWeight;
          if (isSurprise) stats[key].observedSurpriseCount += countWeight;
        }
      }
    });
    
    return Object.values(stats).sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month);
  }, [slots, currentTeacher?.id]);

  const teacherMonthlyStatsList = useMemo(() => {
    const stats: Record<string, {
      monthKey: string;
      monthStr: string;
      year: number;
      month: number;
      // Overall Counts
      taughtCount: number;
      totalTaughtSlots: number;
      observedCount: number;
      totalObservedSlots: number;
      pendingObservedCount: number;
      avgScore: string | null;
      receivedEvalCount: number;
      surpriseTaughtCount: number;
      surpriseObservedCount: number;
      // Multi-category breakdown: Taught
      k12Taught: number;
      mamNonTaught: number;
      eslTaught: number;
      // Multi-category breakdown: Observed
      k12Observed: number;
      mamNonObserved: number;
      eslObserved: number;
      // Multi-category breakdown: Pending
      k12Pending: number;
      mamNonPending: number;
      eslPending: number;
      // Target & Status
      targetObserved: number;
      targetTaught: number;
      isTargetMet: boolean;
      // Detailed slots in this month
      slotsInMonth: any[];
    }> = {};

    // Determine monthly targets for this teacher
    let monthlyTargetObs = 1;
    if (currentTeacher?.requiredObserved !== undefined && currentTeacher?.requiredObserved !== null) {
      if (currentTeacher.observedUnit === "học kỳ") {
        monthlyTargetObs = Math.max(1, Math.ceil(currentTeacher.requiredObserved / 4));
      } else if (currentTeacher.observedUnit === "năm") {
        monthlyTargetObs = Math.max(1, Math.ceil(currentTeacher.requiredObserved / 9));
      } else {
        monthlyTargetObs = currentTeacher.requiredObserved;
      }
    }

    let monthlyTargetTaught = 0;
    if (currentTeacher?.requiredTaught !== undefined && currentTeacher?.requiredTaught !== null) {
      if (currentTeacher.taughtUnit === "học kỳ" || currentTeacher.taughtUnit === "năm") {
        monthlyTargetTaught = currentTeacher.requiredTaught > 0 ? 1 : 0;
      } else {
        monthlyTargetTaught = currentTeacher.requiredTaught;
      }
    }

    (availableMonths || []).forEach(mKey => {
      if (!mKey || typeof mKey !== "string" || !mKey.includes("-")) return;
      const [y, m] = mKey.split("-");
      const year = parseInt(y, 10);
      const month = parseInt(m, 10);
      stats[mKey] = {
        monthKey: mKey,
        monthStr: `Tháng ${m}/${y}`,
        year,
        month,
        taughtCount: 0,
        totalTaughtSlots: 0,
        observedCount: 0,
        totalObservedSlots: 0,
        pendingObservedCount: 0,
        avgScore: null,
        receivedEvalCount: 0,
        surpriseTaughtCount: 0,
        surpriseObservedCount: 0,
        k12Taught: 0,
        mamNonTaught: 0,
        eslTaught: 0,
        k12Observed: 0,
        mamNonObserved: 0,
        eslObserved: 0,
        k12Pending: 0,
        mamNonPending: 0,
        eslPending: 0,
        targetObserved: monthlyTargetObs,
        targetTaught: monthlyTargetTaught,
        isTargetMet: false,
        slotsInMonth: []
      };
    });

    (personalSlots || []).forEach(slot => {
      const slotDate = new Date(slot.date);
      if (isNaN(slotDate.getTime())) return;
      const year = slotDate.getFullYear();
      const month = slotDate.getMonth() + 1;
      const key = `${year}-${month.toString().padStart(2, "0")}`;

      // Only accumulate stats for months belonging to the active academic year
      if (!stats[key]) return;

      const countWeight = slot.isDoublePeriod ? 2 : 1;
      const isHost = slot.teacherId === currentTeacher?.id;
      const isAssignedCreator = isAssignedSlotCreator(slot, currentTeacher?.id);
      const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
      const isSurprise = isSurpriseSlot(slot);
      const cat = getSlotCategoryInfo(slot);

      if (isHost) {
        stats[key].totalTaughtSlots += 1;
        const approvedRegs = (slot.registrations || []).filter((r: any) => r.isApproved || isSurprise || slot.requestOrigin === "ASSIGNED");
        const hasEval = approvedRegs.some((r: any) => isEvaluationOfficiallyApproved(r.evaluation));
        if (hasEval) {
          stats[key].taughtCount += countWeight;
          if (isSurprise) {
            stats[key].surpriseTaughtCount += countWeight;
          }
          if (cat.key === "MAM_NON") stats[key].mamNonTaught += countWeight;
          else if (cat.key === "GVNN_ESL") stats[key].eslTaught += countWeight;
          else stats[key].k12Taught += countWeight;
        }

        stats[key].slotsInMonth.push({
          id: slot.id,
          date: slot.date,
          startTime: slot.startTime,
          topic: slot.topic,
          className: slot.className,
          subjectName: slot.subjectName,
          campusName: slot.campusName,
          role: "HOST",
          partnerName: approvedRegs.map((r: any) => r.teacher?.teacherName || "Đồng nghiệp").join(", ") || "Chưa có người dự",
          category: cat,
          isSurprise,
          isDoublePeriod: !!slot.isDoublePeriod,
          hasEvaluation: hasEval,
          evaluations: approvedRegs.filter((r: any) => isEvaluationOfficiallyApproved(r.evaluation)).map((r: any) => r.evaluation)
        });
      }

      if (myReg && (myReg.isApproved || isSurprise || !!myReg.evaluation)) {
        stats[key].totalObservedSlots += 1;
        if (myReg.evaluation && isEvaluationOfficiallyApproved(myReg.evaluation)) {
          stats[key].observedCount += countWeight;
          if (isSurprise) {
            stats[key].surpriseObservedCount += countWeight;
          }
          if (cat.key === "MAM_NON") stats[key].mamNonObserved += countWeight;
          else if (cat.key === "GVNN_ESL") stats[key].eslObserved += countWeight;
          else stats[key].k12Observed += countWeight;
        } else {
          stats[key].pendingObservedCount += 1;
          if (cat.key === "MAM_NON") stats[key].mamNonPending += 1;
          else if (cat.key === "GVNN_ESL") stats[key].eslPending += 1;
          else stats[key].k12Pending += 1;
        }

        stats[key].slotsInMonth.push({
          id: slot.id,
          date: slot.date,
          startTime: slot.startTime,
          topic: slot.topic,
          className: slot.className,
          subjectName: slot.subjectName,
          campusName: slot.campusName,
          role: "OBSERVER",
          partnerName: slot.teacher?.teacherName || "Giáo viên đứng lớp",
          category: cat,
          isSurprise,
          isDoublePeriod: !!slot.isDoublePeriod,
          hasEvaluation: !!myReg.evaluation,
          evaluation: myReg.evaluation,
          registration: myReg
        });
      }
    });

    Object.values(stats).forEach(st => {
      let sum = 0;
      let cnt = 0;
      (personalSlots || []).forEach(slot => {
        const slotDate = new Date(slot.date);
        if (isNaN(slotDate.getTime())) return;
        const key = `${slotDate.getFullYear()}-${(slotDate.getMonth() + 1).toString().padStart(2, "0")}`;
        if (key === st.monthKey && slot.teacherId === currentTeacher?.id) {
          (slot.registrations || []).forEach((r: any) => {
            if (r.evaluation && Number(r.evaluation.totalScore) > 0) {
              sum += Number(r.evaluation.totalScore);
              cnt++;
            }
          });
        }
      });
      st.avgScore = cnt > 0 ? (sum / cnt).toFixed(2) : null;
      st.receivedEvalCount = cnt;

      // Target met evaluation
      st.isTargetMet = (st.observedCount >= st.targetObserved) && (st.pendingObservedCount === 0);
      
      // Sort slots in month chronologically
      st.slotsInMonth.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    });

    return Object.values(stats).sort((a, b) => b.year !== a.year ? b.year - a.year : b.month - a.month);
  }, [slots, personalSlots, availableMonths, currentTeacher?.id, currentTeacher?.requiredObserved, currentTeacher?.observedUnit, currentTeacher?.requiredTaught, currentTeacher?.taughtUnit]);

  const receivedEvaluations = useMemo(() => {
    const map = new Map<string, any>();
    
    // 1. Populate from initialReceivedEvaluations (full academic year)
    (props.initialReceivedEvaluations || []).forEach((item: any) => {
      const evalId = item?.evaluation?.id || item?.registration?.id;
      if (evalId) {
        const isHost = item.slot?.teacherId === currentTeacher?.id;
        const role = item.role || (isHost ? "TEACHER" : "OBSERVER");
        map.set(evalId, { ...item, role });
      }
    });

    // 2. Merge/update with any evaluations from current slots state
    (slots || []).forEach(slot => {
      const isHost = slot.teacherId === currentTeacher?.id;
      const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);

      // GV Dạy: Các phiếu nhận xét từ người dự
      if (isHost) {
        (slot.registrations || []).forEach((reg: any) => {
          if (reg.evaluation) {
            const evalId = reg.evaluation.id || reg.id;
            map.set(evalId, {
              slot,
              registration: reg,
              evaluation: reg.evaluation,
              role: "TEACHER"
            });
          }
        });
      }

      // GV Dự: Phiếu tôi đã chấm cho GV dạy
      if (myReg && myReg.evaluation) {
        const evalId = myReg.evaluation.id || myReg.id;
        if (!map.has(evalId) || !isHost) {
          map.set(evalId, {
            slot,
            registration: myReg,
            evaluation: myReg.evaluation,
            role: isHost ? "TEACHER" : "OBSERVER"
          });
        }
      }
    });

    const list = Array.from(map.values());
    return list.sort((a, b) => {
      const bTime = b.slot?.date ? new Date(b.slot.date).getTime() : 0;
      const aTime = a.slot?.date ? new Date(a.slot.date).getTime() : 0;
      return bTime - aTime;
    });
  }, [slots, currentTeacher?.id, props.initialReceivedEvaluations]);

  const isPreschoolEvaluations = useMemo(() => {
    if (isMamNonTeacher) return true;
    if (receivedEvaluations.length === 0) return false;
    return receivedEvaluations.every(e => e.slot?.level === "Mầm non");
  }, [isMamNonTeacher, receivedEvaluations]);

    const teacherCompetencyResult = useMemo(() => {
    const competencyData: any[] = [];
    const weaknessData: any[] = [];
    const hasEvals = receivedEvaluations.length > 0;

    if (!isPreschoolEvaluations) {
      for (let i = 1; i <= 11; i++) {
        const scoreKey = "score" + i;
        const maxVal = maxScoresK12[i - 1];
        const sum = hasEvals ? receivedEvaluations.reduce((acc, curr) => acc + (Number(curr.evaluation?.[scoreKey]) || 0), 0) : 0;
        const avg = hasEvals ? (sum / receivedEvaluations.length) : 0;
        const pct = Math.round((avg / maxVal) * 100);

        const lowCount = hasEvals ? receivedEvaluations.filter(curr => {
          const val = curr.evaluation?.[scoreKey] != null ? Number(curr.evaluation[scoreKey]) : 0;
          return val < maxVal * 0.70;
        }).length : 0;
        const lowPct = hasEvals ? Math.round((lowCount / receivedEvaluations.length) * 100) : 0;

        competencyData.push({
          id: "Y" + i,
          label: k12Labels[i - 1],
          avg: avg,
          max: maxVal,
          pct: pct,
          standard: i <= 2 ? 1 : i <= 5 ? 2 : i <= 9 ? 3 : 4
        });

        if (hasEvals) {
          weaknessData.push({
            id: "Y" + i,
            label: k12Labels[i - 1],
            lowCount: lowCount,
            lowPct: lowPct,
            avgPct: pct
          });
        }
      }
    } else {
      for (let i = 1; i <= 5; i++) {
        const critKey = "criterion" + i;
        const sum = hasEvals ? receivedEvaluations.reduce((acc, curr) => acc + (Number(curr.evaluation?.[critKey]) || 0), 0) : 0;
        const avg = hasEvals ? (sum / receivedEvaluations.length) : 0;
        const pct = Math.round((avg / 4) * 100);

        const lowCount = hasEvals ? receivedEvaluations.filter(curr => (Number(curr.evaluation?.[critKey]) || 0) <= 2).length : 0;
        const lowPct = hasEvals ? Math.round((lowCount / receivedEvaluations.length) * 100) : 0;

        competencyData.push({
          id: "T" + i,
          label: preschoolLabels[i - 1],
          avg: avg,
          max: 4,
          pct: pct,
          standard: 1
        });

        if (hasEvals) {
          weaknessData.push({
            id: "T" + i,
            label: preschoolLabels[i - 1],
            lowCount: lowCount,
            lowPct: lowPct,
            avgPct: pct
          });
        }
      }
    }

    const sortedWeaknesses = [...weaknessData].sort((a, b) => b.lowPct - a.lowPct);
    const sortedStrengths = [...weaknessData].sort((a, b) => b.avgPct - a.avgPct);
    return { competencyData, sortedWeaknesses, sortedStrengths, hasEvals };
  }, [receivedEvaluations, isPreschoolEvaluations]);

  const teacherAvgScore = useMemo(() => {
    if (receivedEvaluations.length === 0) return null;
    if (isPreschoolEvaluations) return null;
    const scores = receivedEvaluations
      .map(e => e.evaluation?.totalScore)
      .filter(s => s !== null && s !== undefined && typeof s === "number");
    if (scores.length === 0) return null;
    return (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(2);
  }, [receivedEvaluations, isPreschoolEvaluations]);

  // Nguồn dữ liệu slots:
  // - Khi ở Chế độ Quản lý: sử dụng scopedManagementSlots theo đúng phân quyền (TTCM/TBP/GĐCS/BAN_DHCM)
  // - Khi ở Chế độ Giáo viên: danh sách tiết dạy chỉ hiển thị theo Bộ phận của GV
  const activeSlotsSource = useMemo(() => {
    if (viewMode === "ADMIN") {
      return scopedManagementSlots;
    }
    // Giao diện GV: Chỉ hiển thị các tiết dạy thuộc Bộ phận của GV
    if (myTeacherDivisionCodes.size > 0 && !isSuperOrBanDHCM) {
      return (slots || []).filter(slot => {
        // Luôn giữ tiết do chính GV dạy hoặc GV đã đăng ký
        if (slot.teacherId === currentTeacher?.id) return true;
        if (slot.registrations?.some((r: any) => r.teacherId === currentTeacher?.id)) return true;
        return checkSlotMatchesDivision(slot, myTeacherDivisionCodes);
      });
    }
    return slots || [];
  }, [viewMode, scopedManagementSlots, slots, myTeacherDivisionCodes, isSuperOrBanDHCM, currentTeacher?.id, checkSlotMatchesDivision]);

  const tabCounts = useMemo(() => {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    
    let all = 0;
    let selfOpen = 0;
    let assigned = 0;
    let expired = 0;
    let gbmRequest = 0;
    let myDept = 0;
    let otherDept = 0;

    (activeSlotsSource || []).forEach(slot => {
      // Lọc chính xác 100% theo 1 hay nhiều điều kiện kết hợp (Tháng, Cơ sở, Tổ CM, Bậc học, Tiết dạy, Họ tên/Mã SKL)
      if (!matchAdvancedFilters(slot)) {
        return;
      }

      const isSurprise = isSurpriseSlot(slot);
      const isReq = slot.requestOrigin === "OBSERVER_REQUEST";
      const isAssigned = slot.requestOrigin === "ASSIGNED" || (slot.topic && slot.topic.toLowerCase().includes("chỉ định"));
      const isExpired = isSlotExpired(slot, todayStart);
      const isMyDeptSlot = checkIsMyDept(slot);

      // 1. All tab: count all non-expired valid slots
      if (!isExpired) {
        all++;
      } else {
        expired++;
      }

      // 2. Self Open: GV tu mo tiet day
      if (!isReq && !isAssigned && !isExpired) {
        selfOpen++;
      }

      // Dự giờ chỉ định
      if (isAssigned && !isExpired) {
        assigned++;
      }

      // 3. GBM Request: Ban chuyen mon / BGH yeu cau
      if (isReq && !isExpired) {
        gbmRequest++;
      }

      // 4. My Dept: Cung to chuyen mon
      if (isMyDeptSlot && !isExpired) {
        myDept++;
      }

      // 5. Other Dept: Ngoai to chuyen mon
      if (!isMyDeptSlot && !isExpired) {
        otherDept++;
      }
    });

    return {
      all,
      selfOpen,
      self_open: selfOpen,
      assigned,
      expired,
      gbmRequest,
      gbm_request: gbmRequest,
      myDept,
      my_dept: myDept,
      otherDept,
      other_dept: otherDept
    };
  }, [activeSlotsSource, checkIsMyDept, matchAdvancedFilters]);

  const tabFilteredSlots = useMemo(() => {
    const today = new Date();
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    return (activeSlotsSource || []).filter(slot => {
      // Lọc chính xác 100% theo 1 hay nhiều điều kiện kết hợp (Tháng, Cơ sở, Tổ CM, Bậc học, Tiết dạy, Họ tên/Mã SKL)
      if (!matchAdvancedFilters(slot)) {
        return false;
      }

      const isSurprise = isSurpriseSlot(slot);
      const isReq = slot.requestOrigin === "OBSERVER_REQUEST";
      const isAssigned = slot.requestOrigin === "ASSIGNED" || (slot.topic && slot.topic.toLowerCase().includes("chỉ định"));
      const isExpired = isSlotExpired(slot, todayStart);
      const isMyDeptSlot = checkIsMyDept(slot);

      if (activeFilterTab === "expired") return isExpired;
      if (isExpired) return false;

      if (activeFilterTab === "all") return true;
      if (activeFilterTab === "self_open") return !isReq && !isAssigned;
      if (activeFilterTab === "assigned") return isAssigned;
      if (activeFilterTab === "gbm_request") return isReq;
      if (activeFilterTab === "my_dept") return isMyDeptSlot;
      if (activeFilterTab === "other_dept") return !isMyDeptSlot;
      return true;
    }).sort((slotA, slotB) => {
      const dateA = new Date(slotA.date);
      const dateB = new Date(slotB.date);
      const isExpiredA = isSlotExpired(slotA, todayStart);
      const isExpiredB = isSlotExpired(slotB, todayStart);

      // 1. Phân cấp nhóm hết hạn và chưa hết hạn
      if (isExpiredA && !isExpiredB) return 1;
      if (!isExpiredA && isExpiredB) return -1;

      const getPeriodOrder = (pStr: string) => {
        if (!pStr) return 99;
        const m = pStr.match(/(\d+)/);
        return m ? parseInt(m[1], 10) : 99;
      };

      // 2. Nhóm còn hạn: Sắp xếp tăng dần theo ngày (gần hôm nay nhất xếp trước)
      if (!isExpiredA) {
        const timeDiff = dateA.getTime() - dateB.getTime();
        if (timeDiff !== 0) return timeDiff;
        return getPeriodOrder(slotA.startTime) - getPeriodOrder(slotB.startTime);
      }

      // 3. Nhóm hết hạn: Sắp xếp giảm dần theo ngày (gần hôm nay nhất xếp trước trong nhóm hết hạn)
      const expiredDiff = dateB.getTime() - dateA.getTime();
      if (expiredDiff !== 0) return expiredDiff;
      return getPeriodOrder(slotA.startTime) - getPeriodOrder(slotB.startTime);
    });
  }, [activeSlotsSource, activeFilterTab, checkIsMyDept, matchAdvancedFilters]);

  const isAllCurrentSelected = useMemo(() => {
    if (!tabFilteredSlots || tabFilteredSlots.length === 0) return false;
    return tabFilteredSlots.every((s: any) => selectedSlotIds.includes(s.id));
  }, [tabFilteredSlots, selectedSlotIds]);

  const handleToggleSelectAll = useCallback(() => {
    if (isAllCurrentSelected) {
      const currentIds = new Set(tabFilteredSlots.map((s: any) => s.id));
      setSelectedSlotIds(prev => prev.filter(id => !currentIds.has(id)));
    } else {
      const currentIds = tabFilteredSlots.map((s: any) => s.id);
      setSelectedSlotIds(prev => Array.from(new Set([...prev, ...currentIds])));
    }
  }, [isAllCurrentSelected, tabFilteredSlots]);

  const handleToggleSelectSlot = useCallback((slotId: string) => {
    setSelectedSlotIds(prev => prev.includes(slotId) ? prev.filter(id => id !== slotId) : [...prev, slotId]);
  }, []);

  const handleClearSelection = useCallback(() => {
    setSelectedSlotIds([]);
  }, []);

  const handleDeleteMultipleSlots = async () => {
    if (selectedSlotIds.length === 0) return;
    const count = selectedSlotIds.length;
    const confirmMsg = `Thầy/Cô có chắc chắn muốn xóa ${count} tiết dạy đã chọn không?\n\nToàn bộ dữ liệu đăng ký dự giờ và phiếu đánh giá liên quan đến các tiết này sẽ bị xóa vĩnh viễn khỏi hệ thống.`;
    if (!confirm(confirmMsg)) return;

    setIsDeletingBulk(true);
    startTransition(async () => {
      try {
        const res = await deleteMultipleObservationSlots(selectedSlotIds);
        if (res.success) {
          showToast(`Đã xóa thành công ${res.count || count} tiết dạy!`, "success");
          setSelectedSlotIds([]);
          refreshSlots();
        } else {
          showToast(res.error || "Không thể xóa các tiết dạy đã chọn!", "error");
        }
      } catch (err: any) {
        showToast(err?.message || "Có lỗi xảy ra khi xóa tiết dạy!", "error");
      } finally {
        setIsDeletingBulk(false);
      }
    });
  };

  const exportSlotsToExcel = () => {
    if (!slots || slots.length === 0) {
      showToast("Không có dữ liệu để xuất file!", "error");
      return;
    }
    const headers = [
      "STT",
      "Mã tiết",
      "Giáo viên dạy",
      "Thời gian đăng ký",
      "Mã GV",
      "Cơ sở",
      "Tổ chuyên môn",
      "Bậc học",
      "Khối",
      "Lớp",
      "Môn học / Hoạt động",
      "Tên bài dạy / Chủ đề",
      "Ngày dạy",
      "Tiết dạy",
      "Phòng học",
      "Hình thức",
      "Số người đăng ký",
      "Danh sách người dự",
      "Trạng thái",
      "Điểm TB",
      "Xếp loại"
    ];

    const rows = (tabFilteredSlots || []).map((slot: any, idx: number) => {
      const isSurprise = isSurpriseSlot(slot);
      const regs = slot.registrations || [];
      const observerNames = regs.map((r: any) => `${r.teacher?.teacherName || "GV"} (${r.teacher?.teacherCode || ""}) - ${r.evaluation ? `Đã chấm (${r.evaluation.totalScore != null ? Number(r.evaluation.totalScore).toFixed(1) + "đ - " + (r.evaluation.overallRating || "") : "Đạt"})` : "Chưa chấm"}`).join("; ");
      
      const evalScores = regs.map((r: any) => r.evaluation?.totalScore).filter((s: any) => s != null && !isNaN(s));
      const avgScore = evalScores.length > 0 ? (evalScores.reduce((a: number, b: number) => a + Number(b), 0) / evalScores.length).toFixed(2) : "";
      const ratings = regs.map((r: any) => r.evaluation?.overallRating).filter(Boolean);
      const ratingStr = ratings.join(", ");

      const regTimeStr = slot.createdAt
        ? `${new Date(slot.createdAt).toLocaleDateString("vi-VN")} ${new Date(slot.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
        : "";

      return [
        idx + 1,
        slot.id,
        `"${(slot.teacher?.teacherName || "").replace(/"/g, '""')}"`,
        `"${regTimeStr}"`,
        slot.teacher?.teacherCode || "",
        `"${(slot.campusName || slot.teacher?.campus?.campusName || "").replace(/"/g, '""')}"`,
        `"${(slot.deptName || slot.teacher?.departmentRel?.name || "").replace(/"/g, '""')}"`,
        slot.level || "",
        slot.grade || "",
        slot.className || "",
        `"${(slot.subjectName || "").replace(/"/g, '""')}"`,
        `"${(slot.topic || "").replace(/"/g, '""')}"`,
        slot.date ? new Date(slot.date).toLocaleDateString("vi-VN") : "",
        slot.startTime || "",
        `"${(slot.room || "").replace(/"/g, '""')}"`,
        slot.requestOrigin === "ASSIGNED" ? "Chỉ định dự giờ 📋" : (isSurprise ? "Đột xuất ⚡" : (slot.requestOrigin === "OBSERVER_REQUEST" ? "Xin dự giờ" : "Theo kế hoạch")),
        `${regs.length}/${slot.maxSeats || 4}`,
        `"${observerNames.replace(/"/g, '""')}"`,
        slot.status || "OPEN",
        avgScore,
        `"${ratingStr.replace(/"/g, '""')}"`
      ].join(",");
    });

    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `DS_Tiet_Du_Gio_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast("Đã xuất danh sách tiết dự giờ thành công!", "success");
  };

  const effectivePersonalSlots = useMemo(() => {
    if (personalSlots && personalSlots.length > 0) return personalSlots;
    if (!currentTeacher?.id) return [];
    return (slots || []).filter((s: any) =>
      s.teacherId === currentTeacher.id ||
      (s.registrations || []).some((r: any) => r.teacherId === currentTeacher.id) ||
      (s.topic && s.topic.includes(currentTeacher.id))
    );
  }, [personalSlots, slots, currentTeacher?.id]);

  const myTaughtSlots = useMemo(() => {
    return (effectivePersonalSlots || []).filter(slot => slot.teacherId === currentTeacher?.id)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [effectivePersonalSlots, currentTeacher?.id]);

  const displayedMyTaughtSlots = useMemo(() => {
    return myTaughtSlots.filter(slot => {
      if (myScheduleSearchQuery.trim() && !matchTeacherSearch(slot, myScheduleSearchQuery)) {
        return false;
      }
      if (taughtOriginFilter !== "all") {
        const isSurprise = isSurpriseSlot(slot);
        const isAssigned = slot.requestOrigin === "ASSIGNED";
        if (taughtOriginFilter === "SURPRISE" && !isSurprise) return false;
        if (taughtOriginFilter === "ASSIGNED" && !isAssigned) return false;
        if (taughtOriginFilter === "PLAN" && (isSurprise || isAssigned)) return false;
      }
      if (taughtCategoryFilter !== "all") {
        const cat = getSlotCategoryInfo(slot);
        const matchCat = taughtCategoryFilter === "MN" ? cat.key === "MAM_NON" : cat.key !== "MAM_NON";
        if (!matchCat) return false;
      }
      return true;
    });
  }, [myTaughtSlots, taughtOriginFilter, taughtCategoryFilter, myScheduleSearchQuery, matchTeacherSearch]);

  const myObservedSlots = useMemo(() => {
    return (effectivePersonalSlots || []).filter(slot => (slot.registrations || []).some((r: any) => r.teacherId === currentTeacher?.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [effectivePersonalSlots, currentTeacher?.id]);

  const displayedMyObservedSlots = useMemo(() => {
    return myObservedSlots.filter(slot => {
      if (myScheduleSearchQuery.trim() && !matchTeacherSearch(slot, myScheduleSearchQuery)) {
        return false;
      }
      if (observedOriginFilter !== "all") {
        const isSurprise = isSurpriseSlot(slot);
        const isAssigned = slot.requestOrigin === "ASSIGNED";
        if (observedOriginFilter === "SURPRISE" && !isSurprise) return false;
        if (observedOriginFilter === "ASSIGNED" && !isAssigned) return false;
        if (observedOriginFilter === "PLAN" && (isSurprise || isAssigned)) return false;
      }
      if (observedCategoryFilter !== "all") {
        const cat = getSlotCategoryInfo(slot);
        const matchCat = observedCategoryFilter === "GVNN" ? cat.key === "GVNN_ESL" : (observedCategoryFilter === "MN" ? cat.key === "MAM_NON" : cat.key === "K12");
        if (!matchCat) return false;
      }
      return true;
    });
  }, [myObservedSlots, observedOriginFilter, observedCategoryFilter, myScheduleSearchQuery, matchTeacherSearch]);

  // Các tiết dự hợp lệ (bản thân GV đã có phiếu đánh giá / nhận xét được duyệt chính thức)
  const myValidObservedSlots = useMemo(() => {
    return myObservedSlots.filter(slot => {
      const reg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
      return reg && (reg.isApproved || isSurpriseSlot(slot) || slot.requestOrigin === "ASSIGNED" || !!reg.evaluation) && isEvaluationOfficiallyApproved(reg.evaluation);
    });
  }, [myObservedSlots, currentTeacher?.id]);

    const upcomingSlots = useMemo(() => {
    const todayStr = new Date().toISOString().split("T")[0];
    const combined = [...(myTaughtSlots || []), ...(myObservedSlots || [])];
    const map = new Map();
    combined.forEach((s: any) => {
      if (s && s.id && !map.has(s.id)) map.set(s.id, s);
    });
    return Array.from(map.values())
      .filter((s: any) => s.date && s.date >= todayStr && s.status !== "CANCELLED")
      .sort((a: any, b: any) => (a.date > b.date ? 1 : -1))
      .slice(0, 3);
  }, [myTaughtSlots, myObservedSlots]);

  const myObservedCount = useMemo(() => {
    let count = 0;
    myValidObservedSlots.forEach(slot => {
      count += (slot.isDoublePeriod ? 2 : 1);
    });
    return count;
  }, [myValidObservedSlots]);

  const mySurpriseObservedCount = useMemo(() => {
    let count = 0;
    myValidObservedSlots.forEach(slot => {
      if (isSurpriseSlot(slot)) {
        count += (slot.isDoublePeriod ? 2 : 1);
      }
    });
    return count;
  }, [myValidObservedSlots]);

  // Tiết dạy hợp lệ: Tiết dạy ít nhất có 1 phiếu đánh giá từ người dự được duyệt chính thức
  const myValidTaughtSlots = useMemo(() => {
    return myTaughtSlots.filter(slot => {
      const approvedRegs = slot.registrations?.filter((r: any) => r.isApproved || isSurpriseSlot(slot) || slot.requestOrigin === "ASSIGNED") || [];
      return approvedRegs.some((r: any) => isEvaluationOfficiallyApproved(r.evaluation));
    });
  }, [myTaughtSlots]);

  const myTaughtCount = useMemo(() => {
    let count = 0;
    myValidTaughtSlots.forEach(slot => {
      count += (slot.isDoublePeriod ? 2 : 1);
    });
    return count;
  }, [myValidTaughtSlots]);

  const mySurpriseTaughtCount = useMemo(() => {
    let count = 0;
    myValidTaughtSlots.forEach(slot => {
      if (isSurpriseSlot(slot)) {
        count += (slot.isDoublePeriod ? 2 : 1);
      }
    });
    return count;
  }, [myValidTaughtSlots]);

  const totalSurpriseTaughtSlots = useMemo(() => {
    return myTaughtSlots.filter(s => isSurpriseSlot(s)).length;
  }, [myTaughtSlots]);

  const totalSurpriseObservedSlots = useMemo(() => {
    return myObservedSlots.filter(s => isSurpriseSlot(s)).length;
  }, [myObservedSlots]);

  // Tổng số phiếu đánh giá nhận được từ tất cả các tiết dạy (đã duyệt chính thức)
  const totalReceivedEvalCount = useMemo(() => {
    let count = 0;
    myTaughtSlots.forEach(slot => {
      slot.registrations?.forEach((r: any) => {
        if (isEvaluationOfficiallyApproved(r.evaluation)) count++;
      });
    });
    return count;
  }, [myTaughtSlots]);

  const defaultObsTarget = isMamNonTeacher ? 8 : (currentTeacher?.requiredObserved || 10);
  const defaultTaughtTarget = isMamNonTeacher ? 4 : (currentTeacher?.requiredTaught || 2);
  const obsTarget = selfRequiredObserved > 0 ? selfRequiredObserved : defaultObsTarget;
  const taughtTarget = selfRequiredTaught > 0 ? selfRequiredTaught : defaultTaughtTarget;

  const obsProgress = obsTarget > 0 ? Math.min(100, Math.round((myObservedCount / obsTarget) * 100)) : 0;
  const taughtProgress = taughtTarget > 0 ? Math.min(100, Math.round((myTaughtCount / (taughtTarget || 1)) * 100)) : 0;

  const myPendingEvaluationsCount = useMemo(() => {
    return myObservedSlots.filter(s => {
      const reg = s.registrations?.find((r: any) => r.teacherId === currentTeacher?.id);
      return reg && (reg.isApproved || isSurpriseSlot(s)) && !isEvaluationOfficiallyApproved(reg.evaluation);
    }).length;
  }, [myObservedSlots, currentTeacher?.id]);

  // Danh sách các tiết dự giờ trong tháng hiện hành đủ điều kiện nộp bổ sung
  const eligibleSupplementalSlots = useMemo(() => {
    const now = new Date();
    return (myObservedSlots || []).filter(slot => {
      const reg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
      if (!reg || !reg.isApproved) return false;

      const slotD = new Date(slot.date);
      if (isNaN(slotD.getTime())) return false;
      if (slotD > now) return false; // Chưa diễn ra

      // Vẫn còn trong tháng phát sinh tiết dự
      const endOfSlotMonth = new Date(slotD.getFullYear(), slotD.getMonth() + 1, 0, 23, 59, 59, 999);
      if (now > endOfSlotMonth) return false;

      // Chưa có evaluation HOẶC evaluation là phiếu bổ sung đang chờ sửa (NEEDS_REVISION)
      if (!reg.evaluation) return true;
      if (reg.evaluation.isSupplemental && reg.evaluation.supplementalStatus === "NEEDS_REVISION") return true;

      return false;
    });
  }, [myObservedSlots, currentTeacher?.id]);

  const myReceivedEvaluationsStats = useMemo(() => {
    let sum = 0;
    let count = 0;
    myTaughtSlots.forEach(slot => {
      slot.registrations?.forEach((r: any) => {
        if (isEvaluationOfficiallyApproved(r.evaluation) && Number(r.evaluation.totalScore) > 0) {
          sum += Number(r.evaluation.totalScore);
          count++;
        }
      });
    });
    return {
      avgScore: count > 0 ? Number((sum / count).toFixed(2)) : null,
      count
    };
  }, [myTaughtSlots]);

  const pendingObserverRequestsCount = useMemo(() => {
    return slots.filter(s => s.teacherId === currentTeacher?.id && s.requestOrigin === "OBSERVER_REQUEST" && s.status === "REQUEST_PENDING").length;
  }, [slots, currentTeacher?.id]);


  return (
    <>
      {/* MOBILE PWA VIEW (< 768px): GIAO DIỆN CHUYÊN BIỆT CHO SMARTPHONE */}
      <div className="md:hidden -m-3.5 sm:-m-6">
        <ObservationMobileView
          initialSlots={slots}
          currentTeacher={currentTeacher}
          canCreateSurprise={canCreateSurprise}
          canAssignObservation={canAssignObservation}
          managementScope={managementScope}
          onOpenSurprise={() => {
            setCreationMode("SURPRISE");
            setShowCreateModal(true);
          }}
          onOpenAssigned={() => {
            setCreationMode("ASSIGNED");
            setShowCreateModal(true);
          }}
          onOpenCreateSlot={() => {
            setCreationMode("TEACHER_OPEN");
            setShowCreateModal(true);
          }}
          refreshSlots={refreshSlots}
        />
      </div>

      {/* DESKTOP VIEW (>= 768px): GIỮ NGUYÊN 100% GIAO DIỆN DESKTOP */}
      <div className="hidden md:block">
        <div className="flex flex-col gap-5 relative pb-16 text-slate-800 bg-[#F8FAFC] min-h-screen p-2 sm:p-4 md:p-6 font-sans">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-5 right-5 z-[99999] pointer-events-auto flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border border-white/20 text-white animate-in slide-in-from-top duration-300 ${toast.type === "success" ? "bg-emerald-600 shadow-emerald-600/30" : toast.type === "error" ? "bg-rose-600 shadow-rose-600/30" : "bg-[#00A19A] shadow-teal-700/30"}`}>
          {toast.type === "success" && <CheckCircle2 className="w-5 h-5 shrink-0" />}
          {toast.type === "error" && <AlertCircle className="w-5 h-5 shrink-0" />}
          {toast.type === "info" && <Info className="w-5 h-5 shrink-0" />}
          <span className="text-xs sm:text-sm font-bold tracking-wide">{toast.message}</span>
        </div>
      )}

      {/* Dynamic Tab & Sub-tab Styles according to Campus Theme */}
      {(() => null)()}
      
      {/* TOP APP BAR: Streamlined Academic Ledger Header */}
      <div 
        className="relative z-30 rounded-2xl px-5 py-4 text-white shadow-sm border border-[#003B3A]/20 transition-all duration-300 font-sans"
        style={{ background: campusTheme.headerGradient }}
      >
        <div className="absolute top-0 right-0 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none -mr-16 -mt-16" />
        {/* Ảnh minh họa trường học Sky-Line khớp khung phải & mờ dần */}
        <div
          className="hidden sm:block absolute top-0 right-0 bottom-0 sm:w-[54%] md:w-[48%] z-0 pointer-events-none select-none overflow-hidden"
          style={{
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 15%, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.8) 75%, rgba(0,0,0,0.95) 100%)",
            maskImage:
              "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 15%, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.8) 75%, rgba(0,0,0,0.95) 100%)"
          }}
        >
          <img
            src="/images/skyline-campus-banner.png"
            alt="Sky-Line Campus"
            className="w-full h-full object-cover object-[center_65%] opacity-35 mix-blend-luminosity"
          />
        </div>
        <div className="relative z-10 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="space-y-1">
              {isMamNonTeacher && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-400 text-amber-950 shadow-xs">
                    BẬC MẦM NON
                  </span>
                </div>
              )}
              <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
                {viewMode === "ADMIN"
                  ? (managementScope === "BAN_DHCM"
                      ? "Điều hành Dự giờ Toàn trường"
                      : managementScope === "GDCS"
                      ? `Điều hành Dự giờ ${myCampusName}`
                      : managementScope === "TBP"
                      ? `Điều hành Dự giờ Bộ phận ${myTBPDivisionName}`
                      : `Điều hành Dự giờ ${formatDeptName(myTTCMDeptNames)}`)
                  : "Tiết dạy & Dự giờ của tôi"}
              </h1>
            </div>

            {/* Fallback Teacher Chip khi chưa mount lên thanh tiêu đề top bar */}
            {!headerPortalEl && currentTeacher && (
              <>
                <div className="hidden sm:block w-px h-10 bg-white/20" />
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-2.5 bg-white/12 backdrop-blur-md px-3.5 py-2 rounded-xl border border-white/20 shadow-inner">
                    <div className="text-left">
                      <span className="block text-xs font-extrabold text-white leading-tight">{currentTeacher.teacherName}</span>
                      <span className="block text-[11px] text-white/80 font-medium">
                        {currentTeacher.departmentRel?.name || "Giáo viên"} {currentTeacher.campus?.campusName ? `• ${currentTeacher.campus.campusName}` : ""}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right: Campus Demo Switcher, Mode Switcher & Primary Quick Actions */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Top Header Portal: Render cụm Giáo viên, Cơ sở và Chế độ Quản lý/Cá nhân lên trên cùng dòng SQMS */}
            {headerPortalEl && createPortal(
              <div className="flex items-center gap-2 flex-wrap animate-in fade-in duration-200">
                {/* 0. Teacher Chip - Thẻ thông tin Giáo viên • CS */}
                {currentTeacher && (
                  <div className="flex items-center gap-1.5 bg-slate-100/90 border border-slate-200/90 px-2.5 py-1 rounded-xl shadow-2xs">
                    <span className="w-2 h-2 rounded-full bg-[#00A19A] shrink-0" />
                    <span className="font-extrabold text-slate-800 text-xs whitespace-nowrap">
                      {currentTeacher.teacherName}
                    </span>
                    <span className="text-[11px] text-slate-500 font-semibold whitespace-nowrap">
                      • {currentTeacher.departmentRel?.name || "Giáo viên"} {currentTeacher.campus?.campusName ? `• ${currentTeacher.campus.campusName}` : ""}
                    </span>
                  </div>
                )}
                {/* 1. Campus Badge - Biên chế cơ sở */}
                <div className="flex items-center bg-slate-100/90 rounded-xl px-2.5 py-1 border border-slate-200/90 text-xs font-bold shadow-2xs gap-1.5">
                  <span className="text-slate-500 hidden md:inline text-[11px] font-semibold">Cơ sở:</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-black shadow-xs ${
                      campusTheme.type === "HILL"
                        ? "bg-[#AE882E] text-white"
                        : campusTheme.type === "GLOBAL"
                        ? "bg-[#003B3A] text-white"
                        : "bg-[#00A19A] text-white"
                    }`}
                    title={`Biên chế: ${campusTheme.name}`}
                  >
                    {campusTheme.type === "HILL" ? "Hill" : campusTheme.type === "GLOBAL" ? "Global" : "Hệ thống"}
                  </span>
                </div>

                {/* 2. Mode Switcher for Management Roles */}
                {(isManagerRole || isAdminUser) && (
                  <div className="bg-slate-100/90 p-0.5 rounded-xl border border-slate-200/90 flex items-center gap-0.5 shadow-2xs">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("ADMIN");
                        if (activeMainTab === "my_schedule" || activeMainTab === "register_request" || activeMainTab === "teacher_report") {
                          setActiveMainTab("admin_dashboard");
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                        viewMode === "ADMIN"
                          ? "bg-[#003B3A] text-white shadow-xs font-black scale-105"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                      }`}
                      title="Chuyển sang Chế độ Quản trị & Điều hành"
                    >
                      <span>Chế độ Quản lý</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("TEACHER");
                        if (activeMainTab === "ttcm_summary" || activeMainTab === "admin_dashboard") {
                          setActiveMainTab("my_schedule");
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                        viewMode === "TEACHER"
                          ? "bg-[#00A19A] text-white shadow-xs font-black scale-105"
                          : "text-slate-600 hover:text-slate-900 hover:bg-white/70"
                      }`}
                      title="Chuyển sang Chế độ Cá nhân (Giáo viên)"
                    >
                      <span>Chế độ Cá nhân</span>
                    </button>
                  </div>
                )}
              </div>,
              headerPortalEl
            )}

            {/* Fallback khi chưa mount portal vào header dòng SQMS */}
            {!headerPortalEl && (
              <>
                <div className="flex items-center bg-black/25 backdrop-blur-md rounded-xl px-2.5 py-1 border border-white/20 text-xs font-bold shadow-inner gap-1.5">
                  <span className="text-white/70 hidden sm:inline text-[11px]">Cơ sở:</span>
                  <span
                    className={`px-2 py-0.5 rounded-lg text-xs font-black shadow-xs ${
                      campusTheme.type === "HILL"
                        ? "bg-[#AE882E] text-white"
                        : campusTheme.type === "GLOBAL"
                        ? "bg-[#003B3A] text-white"
                        : "bg-[#00A19A] text-white"
                    }`}
                    title={`Biên chế: ${campusTheme.name}`}
                  >
                    {campusTheme.type === "HILL" ? "Hill" : campusTheme.type === "GLOBAL" ? "Global" : "Hệ thống"}
                  </span>
                </div>

                {isManagerRole && (
                  <div className="bg-black/25 backdrop-blur-md p-1 rounded-xl border border-white/20 flex items-center gap-1 shadow-inner">
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("ADMIN");
                        if (activeMainTab === "my_schedule" || activeMainTab === "register_request" || activeMainTab === "teacher_report") {
                          setActiveMainTab("admin_dashboard");
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        viewMode === "ADMIN"
                          ? "bg-white text-slate-900 shadow-md font-black scale-105"
                          : "text-white/80 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <span>Chế độ Quản lý</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setViewMode("TEACHER");
                        if (activeMainTab === "ttcm_summary" || activeMainTab === "admin_dashboard") {
                          setActiveMainTab("my_schedule");
                        }
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                        viewMode === "TEACHER"
                          ? "bg-white text-slate-900 shadow-md font-black scale-105"
                          : "text-white/80 hover:text-white hover:bg-white/10"
                      }`}
                    >
                      <span>Chế độ Cá nhân</span>
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Consolidated Primary Action Dropdown (Portal to document.body at z-[9999] — immune to sticky/stacking overlap) */}
            <div className="relative z-40">
              <button
                ref={createActionBtnRef}
                type="button"
                onClick={toggleCreateActionMenu}
                className="px-4 py-2 rounded-xl bg-white text-[#003B3A] hover:bg-[#F0FDFA] font-bold text-xs transition-all shadow-md hover:shadow-lg flex items-center gap-2 cursor-pointer border border-white/70"
              >
                <span className="w-5 h-5 rounded-md bg-[#00A19A] text-white flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span>Tạo lịch dự giờ</span>
                <ChevronDown className={`w-3.5 h-3.5 text-[#00736E] transition-transform duration-200 ${showCreateActionMenu ? "rotate-180" : ""}`} />
              </button>

              {showCreateActionMenu && typeof document !== "undefined" && createPortal(
                <>
                  <div
                    className="fixed inset-0 z-[9998]"
                    onClick={() => setShowCreateActionMenu(false)}
                  />
                  <div
                    style={{ top: createMenuPos.top, right: createMenuPos.right }}
                    className="fixed w-80 max-w-[calc(100vw-24px)] bg-white rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden z-[9999] text-slate-800 animate-in fade-in slide-in-from-top-1 duration-150"
                  >
                    {/* Launcher Header */}
                    <div className="px-4 py-2.5 bg-[#003B3A] text-white flex items-center justify-between">
                      <span className="text-xs font-bold tracking-tight">Chọn hình thức tạo lịch</span>
                      <span className="text-[10px] font-semibold text-[#5EEAD4]">Dự giờ Sky-Line</span>
                    </div>

                    <div className="p-1.5 space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateActionMenu(false);
                          setCreationMode("TEACHER_OPEN");
                          setShowCreateModal(true);
                        }}
                        className="group w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#F0FDFA] flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#00A19A] text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                          <PlusCircle className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#003B3A]">Đăng ký tiết dạy</div>
                          <div className="text-[11px] text-slate-500 leading-snug">Mở tiết dạy theo kế hoạch để GV đăng ký dự</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#00A19A] shrink-0" />
                      </button>

                      {canAssignObservation && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateActionMenu(false);
                            setCreationMode("ASSIGNED");
                            setShowCreateModal(true);
                          }}
                          className="group w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#F0FDFA] flex items-center gap-3 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                            <UserCheck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#003B3A]">Chỉ định dự giờ</div>
                            <div className="text-[11px] text-slate-500 leading-snug">Phân công trực tiếp người dự cho tiết dạy</div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#003B3A] shrink-0" />
                        </button>
                      )}

                      {canCreateSurprise && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateActionMenu(false);
                            setCreationMode("SURPRISE");
                            setShowCreateModal(true);
                          }}
                          className="group w-full px-3 py-2.5 rounded-xl text-left hover:bg-amber-50/70 flex items-center gap-3 transition-colors cursor-pointer"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#D97706] text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                            <Zap className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#003B3A]">Dự giờ đột xuất</div>
                            <div className="text-[11px] text-slate-500 leading-snug">Ghi nhận & đánh giá tiết dự giờ đột xuất</div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#D97706] shrink-0" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setShowCreateActionMenu(false);
                          setCreationMode("CAMPUS_SCHEDULE");
                          setShowCreateModal(true);
                        }}
                        className="group w-full px-3 py-2.5 rounded-xl text-left hover:bg-emerald-50/70 flex items-center gap-3 transition-colors cursor-pointer"
                      >
                        <div className="w-9 h-9 rounded-xl bg-[#059669] text-white flex items-center justify-center shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#003B3A]">Đăng ký lịch Cơ sở</div>
                          <div className="text-[11px] text-slate-500 leading-snug">Ghi nhận lịch công tác tại cơ sở</div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#059669] shrink-0" />
                      </button>

                      {viewMode === "TEACHER" && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateActionMenu(false);
                            setCreationMode("OBSERVER_REQUEST");
                            setShowCreateModal(true);
                          }}
                          className="group w-full px-3 py-2.5 rounded-xl text-left hover:bg-[#F0FDFA] flex items-center gap-3 transition-colors cursor-pointer border-t border-slate-100 mt-1 pt-2.5"
                        >
                          <div className="w-9 h-9 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] text-[#00736E] flex items-center justify-center shrink-0 group-hover:bg-[#00736E] group-hover:text-white transition-colors">
                            <Eye className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#003B3A]">Xin dự giờ</div>
                            <div className="text-[11px] text-slate-500 leading-snug">Gửi đề xuất dự giờ tới giáo viên bộ môn</div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-[#00A19A] shrink-0" />
                        </button>
                      )}
                    </div>

                    <div className="px-3.5 py-2 bg-[#F8FAFC] border-t border-[#E2E8F0] text-[11px] text-slate-500 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />
                      <span>Tự động khử trùng lặp — tối đa 01 email/GV</span>
                    </div>
                  </div>
                </>,
                document.body
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MODERN TAB NAVIGATION: UNIFIED ENTERPRISE STYLING */}
      <div className="bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/90 p-1.5 shadow-2xs sticky top-2 z-20 font-sans">
        {viewMode === "ADMIN" ? (
          /* ADMIN MODE TAB BAR — Clean Sky-Line Academic Ledger Navigation */
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none tabular-nums">
            <button
              type="button"
              onClick={() => setActiveMainTab("admin_dashboard")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "admin_dashboard"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Dashboard & Năng lực</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab("overview_slots")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "overview_slots"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Quản lý tiết dự giờ</span>
              <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                activeMainTab === "overview_slots"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}>
                {scopedManagementSlots.length.toLocaleString("vi-VN")}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab("ttcm_summary")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "ttcm_summary"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Báo cáo chi tiết TCM</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab("evaluations")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "evaluations"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Kết quả đánh giá</span>
              {receivedEvaluations.length > 0 && (
                <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                  activeMainTab === "evaluations" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
                }`}>
                  {receivedEvaluations.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveMainTab("re_evaluations")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "re_evaluations"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Duyệt chấm lại</span>
              {pendingReEvalCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] rounded-md font-semibold bg-rose-600 text-white">
                  {pendingReEvalCount}
                </span>
              )}
            </button>
          </div>
        ) : (
          /* TEACHER MODE TAB BAR — Clean Sky-Line Academic Ledger Navigation */
          <div className="flex items-center gap-1 overflow-x-auto scrollbar-none tabular-nums">
            {/* Tab 1: My Schedule & Tasks */}
            <button
              type="button"
              onClick={() => setActiveMainTab("my_schedule")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "my_schedule"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Lịch & Việc của tôi</span>
              <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                activeMainTab === "my_schedule"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}>
                {myTaughtSlots.length + myObservedSlots.length}
              </span>
            </button>

            {/* Tab 2: Overview / Explore Open Slots */}
            <button
              type="button"
              onClick={() => setActiveMainTab("overview_slots")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "overview_slots"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              <span>Danh sách tiết dạy</span>
              <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                activeMainTab === "overview_slots"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}>
                {slots.length.toLocaleString("vi-VN")}
              </span>
            </button>

            {/* Tab 3: Evaluations Received */}
            <button
              type="button"
              onClick={() => setActiveMainTab("evaluations")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "evaluations"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Kết quả đánh giá</span>
              <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                activeMainTab === "evaluations"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}>
                {receivedEvaluations.length}
              </span>
            </button>

            {/* Tab 4: Teacher Personal Report */}
            <button
              type="button"
              onClick={() => setActiveMainTab("teacher_report")}
              className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                activeMainTab === "teacher_report"
                  ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Báo cáo thống kê</span>
              <span className={`px-1.5 py-0.5 text-[10px] rounded-md font-semibold ${
                activeMainTab === "teacher_report"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-600"
              }`}>
                {myTaughtCount} dạy • {myObservedCount} dự
              </span>
            </button>

            {/* Tab 5: TTCM / TBP Department Summary (TTCM / TBP / Admin only) */}
            {(isTTCM || isTBP || isAdminUser) && (
              <button
                type="button"
                onClick={() => setActiveMainTab("ttcm_summary")}
                className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                  activeMainTab === "ttcm_summary"
                    ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isTBP ? "Báo cáo TBP & Tổ CM" : "Báo cáo TTCM"}</span>
              </button>
            )}

            {/* Tab 6: Re-evaluation Approvals (Admin only) */}
            {isAdminUser && (
              <button
                type="button"
                onClick={() => setActiveMainTab("re_evaluations")}
                className={`flex items-center gap-2 py-2 px-3.5 rounded-xl text-xs transition-colors cursor-pointer shrink-0 ${
                  activeMainTab === "re_evaluations"
                    ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-[#003B3A] font-medium"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Duyệt chấm lại</span>
                {pendingReEvalCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] rounded-md font-semibold bg-rose-600 text-white">
                    {pendingReEvalCount}
                  </span>
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: 1. ĐĂNG KÝ & XIN DỰ GIỜ */}
      {(activeMainTab === "register_request" || (activeMainTab === "my_schedule" && myScheduleSubTab === "register")) && (
        <ObservationRegistrationSection
          creationMode={creationMode}
          setCreationMode={setCreationMode}
          isMamNonTeacher={isMamNonTeacher}
          isAdminUser={isAdminUser}
          isTTCM={isTTCM}
          canCreateSurprise={canCreateSurprise}
          canAssignObservation={canAssignObservation}
          onAssignedSuccess={() => {
            refreshSlots();
          }}
          currentTeacher={currentTeacher}
          monthlyLimitCount={monthlyLimitCount}
          myTaughtCount={myTaughtCount}
          myObservedCount={myObservedCount}
          myReceivedEvaluationsStats={myReceivedEvaluationsStats}
          onViewAllSchedule={() => {
            setActiveMainTab("my_schedule");
            setMyScheduleSubTab("all");
          }}
          onViewTaught={() => {
            setActiveMainTab("my_schedule");
            setMyScheduleSubTab("taught");
          }}
          onViewObserved={() => {
            setActiveMainTab("my_schedule");
            setMyScheduleSubTab("observed");
          }}
          onViewEvaluations={() => setActiveMainTab("evaluations")}
          upcomingSlots={upcomingSlots}
          onResetForm={() => {
            setNewTopic("");
            setNewDescription("");
            setReqNotes("");
            setNewLessonPlanName("");
            setNewLessonPlanData("");
            if (fileInputRef.current) fileInputRef.current.value = "";
            showToast("Đã làm mới biểu mẫu đăng ký!", "info");
          }}
          onSaveDraft={() => {
            showToast("Bản nháp thông tin tiết dạy đã được lưu tạm!", "success");
          }}
          editSlotId={editSlotId}
          surpriseDeptId={surpriseDeptId}
          setSurpriseDeptId={setSurpriseDeptId}
          surpriseTeacherId={surpriseTeacherId}
          setSurpriseTeacherId={setSurpriseTeacherId}
          surpriseCampusId={surpriseCampusId}
          setSurpriseCampusId={setSurpriseCampusId}
          surpriseClassId={surpriseClassId}
          setSurpriseClassId={setSurpriseClassId}
          surpriseClassName={surpriseClassName}
          setSurpriseClassName={setSurpriseClassName}
          surpriseSubjectId={surpriseSubjectId}
          setSurpriseSubjectId={setSurpriseSubjectId}
          surpriseSubjectName={surpriseSubjectName}
          setSurpriseSubjectName={setSurpriseSubjectName}
          surpriseLevel={surpriseLevel}
          setSurpriseLevel={setSurpriseLevel}
          surpriseGrade={surpriseGrade}
          setSurpriseGrade={setSurpriseGrade}
          surpriseTopic={surpriseTopic}
          setSurpriseTopic={setSurpriseTopic}
          surpriseDate={surpriseDate}
          setSurpriseDate={setSurpriseDate}
          surprisePeriod={surprisePeriod}
          setSurprisePeriod={setSurprisePeriod}
          surpriseRoom={surpriseRoom}
          setSurpriseRoom={setSurpriseRoom}
          surpriseScoresK12={surpriseScoresK12}
          setSurpriseScoresK12={setSurpriseScoresK12}
          surpriseScoresMN={surpriseScoresMN}
          setSurpriseScoresMN={setSurpriseScoresMN}
          surpriseStrengths={surpriseStrengths}
          setSurpriseStrengths={setSurpriseStrengths}
          surpriseImprovements={surpriseImprovements}
          setSurpriseImprovements={setSurpriseImprovements}
          surpriseGeneral={surpriseGeneral}
          setSurpriseGeneral={setSurpriseGeneral}
          surpriseOverall={surpriseOverall}
          setSurpriseOverall={setSurpriseOverall}
          surpriseSubmitting={surpriseSubmitting}
          handleSurpriseSubmit={handleSurpriseSubmit}
          ttcmAllowedDepartments={ttcmAllowedDepartments}
          filteredTeachersForSurprise={filteredTeachersForSurprise}
          filteredClassesForSurprise={filteredClassesForSurprise}
          reqCampusId={reqCampusId}
          setReqCampusId={setReqCampusId}
          reqDeptId={reqDeptId}
          setReqDeptId={setReqDeptId}
          reqTeacherId={reqTeacherId}
          setReqTeacherId={setReqTeacherId}
          reqSubjectId={reqSubjectId}
          setReqSubjectId={setReqSubjectId}
          reqLevel={reqLevel}
          setReqLevel={setReqLevel}
          reqGrade={reqGrade}
          setReqGrade={setReqGrade}
          reqClassId={reqClassId}
          setReqClassId={setReqClassId}
          reqDate={reqDate}
          setReqDate={setReqDate}
          reqPeriod={reqPeriod}
          setReqPeriod={setReqPeriod}
          reqTopic={reqTopic}
          setReqTopic={setReqTopic}
          reqNotes={reqNotes}
          setReqNotes={setReqNotes}
          handleRequestSubmit={handleRequestSubmit}
          isSubmittingRequest={submitting}
          filteredTeachersForRequest={filteredTeachersForRequest}
          filteredReqClasses={filteredReqClasses}
          openDeptId={newTargetDeptId}
          setOpenDeptId={setNewTargetDeptId}
          openSubjectId={newSubjectId}
          setOpenSubjectId={setNewSubjectId}
          openSubjectName={newSubjectName}
          setOpenSubjectName={setNewSubjectName}
          openCampusId={newCampusId}
          setOpenCampusId={setNewCampusId}
          openClassId={newClassId}
          setOpenClassId={setNewClassId}
          openClassName={newClassNameText}
          setOpenClassName={setNewClassNameText}
          openLevel={newLevel}
          setOpenLevel={setNewLevel}
          openGrade={newGrade}
          setOpenGrade={setNewGrade}
          openTopic={newTopic}
          setOpenTopic={setNewTopic}
          openDate={newDate}
          setOpenDate={setNewDate}
          openPeriod={newStartTime}
          setOpenPeriod={setNewStartTime}
          openRoom={newClassNameText}
          setOpenRoom={setNewClassNameText}
          openMaxSeats={4}
          setOpenMaxSeats={() => {}}
          openLessonPlanUrl={newLessonPlanData}
          setOpenLessonPlanUrl={setNewLessonPlanData}
          openLessonPlanFile={null}
          setOpenLessonPlanFile={() => {}}
          openNotes={newDescription}
          setOpenNotes={setNewDescription}
          sendEmailNotif={sendEmailNotif}
          setSendEmailNotif={setSendEmailNotif}
          selectedEmailTeacherIds={selectedEmailTeacherIds}
          setSelectedEmailTeacherIds={setSelectedEmailTeacherIds}
          myDeptTeachers={myDeptTeachers}
          isSubmittingOpen={submitting}
          handleOpenSlotSubmit={handleCreateSubmit}
          newCampusId={newCampusId}
          setNewCampusId={setNewCampusId}
          newDeptId={newTargetDeptId}
          setNewDeptId={setNewTargetDeptId}
          newSubjectId={newSubjectId}
          setNewSubjectId={setNewSubjectId}
          newLevel={newLevel}
          setNewLevel={setNewLevel}
          newGrade={newGrade}
          setNewGrade={setNewGrade}
          newClassId={newClassId}
          setNewClassId={setNewClassId}
          newDate={newDate}
          setNewDate={setNewDate}
          newStartTime={newStartTime}
          setNewStartTime={setNewStartTime}
          newEndTime={newEndTime}
          setNewEndTime={setNewEndTime}
          newIsDoublePeriod={newIsDoublePeriod}
          setNewIsDoublePeriod={setNewIsDoublePeriod}
          newTopic={newTopic}
          setNewTopic={setNewTopic}
          newChuDe={newChuDe}
          setNewChuDe={setNewChuDe}
          newHoatDong={newHoatDong}
          setNewHoatDong={setNewHoatDong}
          newDeTai={newDeTai}
          setNewDeTai={setNewDeTai}
          newLessonPlanName={newLessonPlanName}
          setNewLessonPlanName={setNewLessonPlanName}
          newLessonPlanData={newLessonPlanData}
          setNewLessonPlanData={setNewLessonPlanData}
          fileInputRef={fileInputRef}
          handleCreateSubmit={handleCreateSubmit}
          handleStartTimeChange={handleStartTimeChange}
          handleDoublePeriodChange={handleDoublePeriodChange}
          handleFileChange={handleFileChange}
          filteredClassesForCreation={filteredClassesForCreation}
          submitting={submitting}
          minAllowedDate={minAllowedDate}
          subjects={subjects}
          departments={departments}
          teachers={teachers}
          campuses={campuses}
          classes={activeYearClasses}
          academicYears={academicYears}
          selectedYearId={currentAcademicYearId}
          periodOptions={periodOptions}
          getGradesForLevel={getGradesForLevel}
          getKhacChuyenDeSubjectId={getKhacChuyenDeSubjectId}
          isPreschoolDepartment={isPreschoolDepartment}
          k12Labels={k12Labels}
          maxScoresK12={maxScoresK12}
          getK12RankingDetails={getK12RankingDetails}
          getMamNonRankingDetails={getMamNonRankingDetails}
        />
      )}
      {/* TAB 0: DASHBOARD ĐIỀU HÀNH & NĂNG LỰC DẠY HỌC (ADMIN MODE) */}
      {activeMainTab === "admin_dashboard" && viewMode === "ADMIN" && (
        <AdminObservationDashboard
          slots={scopedManagementSlots}
          departments={departments}
          campuses={campuses}
          teachers={teachers}
          isPreschool={isMamNonTeacher}
          academicYearName={activeAcademicYear?.name}
          scopeLabel={
            managementScope === "BAN_DHCM"
              ? "Toàn trường"
              : managementScope === "GDCS"
              ? myCampusName
              : managementScope === "TBP"
              ? `Bộ phận ${myTBPDivisionName}`
              : formatDeptName(myTTCMDeptNames)
          }
          onNavigateToSlots={(opts) => {
            if (opts?.deptId) setFilterDeptId(opts.deptId);
            if (opts?.campusId) setFilterCampusId(opts.campusId);
            if (opts?.searchQuery) setSearchTeacherQuery(opts.searchQuery);
            setActiveMainTab("overview_slots");
          }}
          onNavigateToTTCMReport={() => setActiveMainTab("ttcm_summary")}
        />
      )}

      {/* TAB 2: TỔNG HỢP & DANH SÁCH TIẾT DẠY */}
      {activeMainTab === "overview_slots" && (
        <div className="w-full space-y-5 animate-in fade-in duration-300">
          {/* Admin Mode KPI Dashboard Cards */}
          {viewMode === "ADMIN" && (
            <AdminObservationKpiCards
              slots={scopedManagementSlots}
              isPreschool={isMamNonTeacher}
              selectedMonth={filterMonth}
              academicYearName={activeAcademicYear?.name}
            />
          )}

          {/* Teacher Mode: Compact Quick Register Bar (Space-saving, Simple & Elegant) */}
          {viewMode === "TEACHER" && (
            <div className="w-full bg-gradient-to-r from-teal-50/90 via-white to-amber-50/60 rounded-2xl border border-teal-200/90 p-3 shadow-2xs">
              <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
                {/* Title Tag */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#00A19A] to-[#004f4a] text-white text-xs font-black flex items-center gap-1.5 shadow-2xs">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span>Đăng ký nhanh</span>
                  </span>
                  <span className="hidden sm:inline-block text-xs font-bold text-slate-500">
                    Gợi ý tiết mới nhất:
                  </span>
                </div>

                {/* Suggested 3 Compact Slim Cards */}
                <div className="flex-1">
                  {(() => {
                    const today = new Date();
                    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());

                    const getScore = (slot: any) => {
                      let score = 0;
                      const sRegs = slot.registrations || [];
                      const slotDate = new Date(slot.date);
                      const isPast = slotDate < todayStart || slot.status === "EXPIRED";
                      const isFull = sRegs.length >= (slot.maxSeats || 4);

                      // Tiết đã hết hạn hoặc đã đủ người bị hạ điểm cực thấp
                      if (isPast || isFull) {
                        return -999999;
                      }

                      // MỨC ƯU TIÊN 1: Thuộc Tổ chuyên môn của GV đăng nhập (10,000 điểm)
                      const isSameDept = checkIsMyDept(slot);
                      if (isSameDept) {
                        score += 10000;
                      }

                      // MỨC ƯU TIÊN 2: Thuộc cùng Bộ phận của GV đăng nhập (1,000 điểm)
                      const isSameDivision = myTeacherDivisionCodes.size > 0 
                        ? checkSlotMatchesDivision(slot, myTeacherDivisionCodes)
                        : false;
                      if (isSameDivision) {
                        score += 1000;
                      }

                      // MỨC ƯU TIÊN 3: Thuộc cùng Cơ sở của GV đăng nhập (100 điểm)
                      const myCId = currentTeacher?.campusId || myCampusId;
                      const slotCId = slot.campusId || slot.teacher?.campusId;
                      const isSameCampus = Boolean(myCId && slotCId && (slotCId === myCId || slotCId === myCampus?.campusCode));
                      if (isSameCampus) {
                        score += 100;
                      }

                      // Khối học tương đồng (Mầm non vs Phổ thông)
                      const isSlotMamNon = slot.level === "Mầm non" ||
                        (slot.teacher?.departmentRel?.blockCM || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes("mam non");
                      if ((isMamNonTeacher && isSlotMamNon) || (!isMamNonTeacher && !isSlotMamNon)) {
                        score += 50;
                      }

                      return score;
                    };

                    const suggested = (slots || [])
                      .filter(s => {
                        if (s.teacherId === currentTeacher?.id) return false;
                        if ((s.registrations || []).some((r: any) => r.teacherId === currentTeacher?.id)) return false;
                        if (s.requestOrigin === "OBSERVER_REQUEST") return false;
                        if (s.status === "CANCELLED") return false;
                        return true;
                      })
                      .sort((a, b) => {
                        const aScore = getScore(a);
                        const bScore = getScore(b);
                        if (bScore !== aScore) {
                          return bScore - aScore;
                        }

                        // Cùng mức ưu tiên: Tiết có ngày dạy gần nhất từ hôm nay xếp trước
                        const aDate = new Date(a.date).getTime();
                        const bDate = new Date(b.date).getTime();
                        if (aDate !== bDate) {
                          return aDate - bDate;
                        }

                        // Cùng ngày dạy: Tiết tạo mới nhất xếp trước
                        const aTime = new Date(a.createdAt || a.date).getTime();
                        const bTime = new Date(b.createdAt || b.date).getTime();
                        return bTime - aTime;
                      })
                      .slice(0, 3);
                    
                    if (suggested.length === 0) {
                      return (
                        <div className="py-2 text-xs font-bold text-slate-400 italic text-center">
                          Chưa có tiết dạy dự giờ nào khả dụng.
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                        {suggested.map(slot => {
                          const slotDate = new Date(slot.date);
                          const sRegs = slot.registrations || [];
                          const isPastSlot = slotDate < todayStart || slot.status === "EXPIRED" || sRegs.length >= (slot.maxSeats || 4);
                          const campusDisplay = slot.campusName || slot.teacher?.campus?.campusName || (campuses.find(c => c.id === slot.campusId || c.campusCode === slot.campusId)?.campusName) || "";
                          const remainingSeats = Math.max(0, (slot.maxSeats || 4) - sRegs.length);
                          const tName = slot.teacher?.teacherName || slot.teacherName || "GV";
                          const isSameDept = checkIsMyDept(slot);
                          const isSameDivision = myTeacherDivisionCodes.size > 0 ? checkSlotMatchesDivision(slot, myTeacherDivisionCodes) : false;

                          return (
                            <div 
                              key={slot.id} 
                              className="flex items-center justify-between gap-2.5 p-2.5 px-3 bg-white hover:bg-teal-50/50 border border-slate-200/90 hover:border-teal-400 rounded-xl transition-all shadow-2xs hover:shadow-xs text-xs"
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {campusDisplay && (
                                    <span className="px-1.5 py-0.2 rounded-md bg-amber-100 text-amber-900 font-extrabold text-[10px] shrink-0 border border-amber-200">
                                      {campusDisplay}
                                    </span>
                                  )}
                                  {isSameDept ? (
                                    <span className="px-1.5 py-0.2 rounded-md bg-teal-100 text-teal-900 font-black text-[10px] shrink-0 border border-teal-300">
                                      Tổ CM
                                    </span>
                                  ) : isSameDivision ? (
                                    <span className="px-1.5 py-0.2 rounded-md bg-teal-50 text-teal-800 font-black text-[10px] shrink-0 border border-teal-200">
                                      Bộ phận
                                    </span>
                                  ) : null}
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="font-black text-slate-900 truncate text-xs" title={slot.topic}>
                                      {slot.topic}
                                    </span>
                                    {isSurpriseSlot(slot) && (
                                      <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded shrink-0">
                                        Đột xuất
                                      </span>
                                    )}
                                    {slot.requestOrigin === "ASSIGNED" && (
                                      <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-teal-50 text-teal-800 border border-teal-200 rounded shrink-0">
                                        Chỉ định
                                      </span>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-medium truncate">
                                  <span className="font-bold text-slate-700 truncate max-w-[100px]">{tName}</span>
                                  <span>•</span>
                                  <span>{slotDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} ({slot.startTime})</span>
                                  <span>•</span>
                                  <span className="text-emerald-700 font-extrabold shrink-0">Còn {remainingSeats} chỗ</span>
                                </div>
                              </div>

                              <button 
                                disabled={isPastSlot}
                                onClick={() => setRegisterDetailSlot(slot)}
                                className={`px-3 py-1.5 text-[11px] font-black uppercase rounded-lg transition-all shrink-0 cursor-pointer shadow-2xs ${
                                  isPastSlot
                                    ? "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                                    : "bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-600 text-white hover:scale-105 active:scale-95"
                                }`}
                              >
                                {isPastSlot ? "Hết" : "Đăng ký"}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}

        {/* ROW 2: Danh sách tiết dạy đăng ký dự giờ (Academic Ledger Card) */}
      <div className="w-full bg-white rounded-2xl border border-[#E2E8F0] shadow-2xs p-5 flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-1 h-8 rounded-full bg-[#003B3A] shrink-0" />
            <div>
              <h3 className="font-bold text-sm text-[#003B3A]">
                {viewMode === "ADMIN" 
                  ? (managementScope === "BAN_DHCM"
                      ? "Quản lý tiết dự giờ"
                      : managementScope === "GDCS"
                      ? `Quản lý tiết dự giờ — ${myCampusName}`
                      : managementScope === "TBP"
                      ? `Quản lý tiết dự giờ — Bộ phận ${myTBPDivisionName}`
                      : `Quản lý tiết dự giờ — ${formatDeptName(myTTCMDeptNames)}`)
                  : (myTeacherDivisionCodes.size > 0 && !isSuperOrBanDHCM
                      ? `Danh sách đăng ký tiết dạy — ${myTeacherDivisionName}`
                      : "Danh sách đăng ký tiết dạy")}
              </h3>
              <p className="text-xs text-slate-500">
                {viewMode === "ADMIN" 
                  ? (managementScope === "BAN_DHCM"
                      ? "Điều phối, phê duyệt và theo dõi tiến độ dự giờ toàn trường"
                      : `Điều phối và theo dõi tiến độ dự giờ trong phạm vi ${managementScope === "GDCS" ? myCampusName : managementScope === "TBP" ? myTBPDivisionName : formatDeptName(myTTCMDeptNames)}`)
                  : (myTeacherDivisionCodes.size > 0 && !isSuperOrBanDHCM
                      ? `Chỉ hiển thị các tiết dạy thuộc ${myTeacherDivisionName}.`
                      : "Tìm kiếm, lọc theo tổ chuyên môn và chọn tiết dự giờ phù hợp")}
              </p>
            </div>
            {isSearching && (
              <div className="flex items-center gap-1.5 ml-2 text-xs font-medium text-[#00736E]">
                <div className="w-2 h-2 border border-teal-500 border-t-transparent rounded-full animate-spin" />
                <span>Đang tải...</span>
              </div>
            )}
          </div>

          {(props.isAdminPage || managementScope === "BAN_DHCM" || managementScope === "GDCS") && (
            <button
              type="button"
              onClick={handleSyncStatuses}
              disabled={isSyncingStatuses}
              className="px-3 py-1.5 text-xs font-semibold rounded-xl bg-white hover:bg-slate-50 text-[#003B3A] border border-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
              title="Rà soát và tự động cập nhật lại toàn bộ các tiết Chờ duyệt sang Đã duyệt hoặc Hết hạn"
            >
              <RotateCcw className={`w-3.5 h-3.5 text-[#00A19A] ${isSyncingStatuses ? "animate-spin" : ""}`} />
              <span>{isSyncingStatuses ? "Đang đồng bộ..." : "Rà soát trạng thái"}</span>
            </button>
          )}
        </div>

        {/* Clean Segmented Status Filter Bar */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/80 tabular-nums">
          {(
            [
              { key: "all", label: "Đang mở", count: tabCounts.all },
              { key: "self_open", label: "GV tự mở", count: tabCounts.self_open },
              { key: "assigned", label: "Chỉ định", count: tabCounts.assigned },
              { key: "gbm_request", label: "Xin dự giờ", count: tabCounts.gbm_request },
              { key: "expired", label: "Đã qua / Hết hạn", count: tabCounts.expired },
              { key: "my_dept", label: "Thuộc TCM", count: tabCounts.my_dept },
              { key: "other_dept", label: "TCM khác", count: tabCounts.other_dept },
            ] as const
          ).map((item) => {
            const isActive = activeFilterTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveFilterTab(item.key)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isActive
                    ? "bg-[#003B3A] text-white font-semibold shadow-2xs"
                    : "text-slate-600 hover:text-[#003B3A] hover:bg-white/70 font-medium"
                }`}
              >
                <span>{item.label}</span>
                <span className={`px-1.5 py-0.2 text-[10px] rounded font-semibold ${
                  isActive ? "bg-white/20 text-white" : "bg-slate-200/80 text-slate-700"
                }`}>
                  {item.count.toLocaleString("vi-VN")}
                </span>
              </button>
            );
          })}
        </div>
        
        {/* Clean Integrated Search Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTeacherQuery}
              onChange={e => setSearchTeacherQuery(e.target.value)}
              placeholder="Tìm theo họ tên giáo viên, mã SKL hoặc tên bài dạy..."
              className="w-full pl-10 pr-9 py-2 text-xs font-medium rounded-xl bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 outline-none focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 transition-all"
            />
            {searchTeacherQuery && (
              <button
                type="button"
                onClick={() => setSearchTeacherQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
                title="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {searchTeacherQuery.trim() && (
            <div className="flex items-center gap-2 text-xs font-bold text-teal-900 bg-white px-3.5 py-1.5 rounded-xl border border-teal-200 shadow-2xs shrink-0 animate-in fade-in duration-200">
              <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
              <span>Đang lọc: <span className="text-teal-700 underline underline-offset-2">"{searchTeacherQuery.trim()}"</span></span>
              <button
                type="button"
                onClick={() => setSearchTeacherQuery("")}
                className="ml-1 text-slate-400 hover:text-rose-500 p-0.5 rounded-full cursor-pointer"
                title="Hủy lọc"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Compact Advanced Filter Bar (5 Filters: Tháng, Cơ sở, Tổ chuyên môn, Bậc học, Tiết dạy) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-xl text-xs">
          {/* 1. Tháng */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-500">Tháng</span>
            <select value={filterMonth} onChange={e => handleMonthChange(e.target.value)}
              className="w-full text-xs font-bold rounded-xl border border-slate-200 p-2 bg-white text-slate-800 outline-none focus:border-[#00A19A] focus:ring-1 focus:ring-[#00A19A]">
              <option value="all">Tất cả tháng</option>
              {availableMonths.map(m => {
                const [y, mon] = m.split("-");
                const isCurrent = m === `${new Date().getFullYear()}-${(new Date().getMonth() + 1).toString().padStart(2, "0")}`;
                return (
                  <option key={m} value={m}>
                    Tháng {mon}/{y} {isCurrent ? " (Hiện tại)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          {/* 2. Cơ sở */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-500">Cơ sở</span>
            {viewMode === "ADMIN" && managementScope === "GDCS" ? (
              <select 
                value={myCampusId} 
                disabled 
                className="w-full text-xs font-bold rounded-xl border border-teal-200 p-2 bg-teal-50 text-teal-800 outline-none cursor-not-allowed"
                title={`Giám đốc cơ sở được phân quyền quản lý tại ${myCampusName}`}
              >
                <option value={myCampusId}>{myCampusName}</option>
              </select>
            ) : (
              <select value={filterCampusId} onChange={e => { setFilterCampusId(e.target.value); setFilterClassId("all"); }}
                className="w-full text-xs font-bold rounded-xl border border-slate-200 p-2 bg-white text-slate-800 outline-none focus:border-[#00A19A] focus:ring-1 focus:ring-[#00A19A]">
                <option value="all">Tất cả cơ sở</option>
                {campuses.map(c => <option key={c.id} value={c.id}>{c.campusName}</option>)}
              </select>
            )}
          </div>

          {/* 3. Tổ chuyên môn */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-500">Tổ chuyên môn</span>
            <select value={filterDeptId} onChange={e => setFilterDeptId(e.target.value)}
              className="w-full text-xs font-bold rounded-xl border border-slate-200 p-2 bg-white text-slate-800 outline-none focus:border-[#00A19A] focus:ring-1 focus:ring-[#00A19A]">
              {viewMode === "ADMIN" && managementScope === "TTCM" ? (
                <>
                  {myTTCMDeptIds.size > 1 && <option value="all">Tất cả {myTTCMDeptIds.size} tổ phụ trách</option>}
                  {departments.filter(d => myTTCMDeptIds.has(d.id)).map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </>
              ) : viewMode === "ADMIN" && managementScope === "TBP" ? (
                <>
                  <option value="all">Tất cả TCM thuộc bộ phận</option>
                  {departments.filter(d => myTBPDeptIds.has(d.id)).map(d => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </>
              ) : (
                <>
                  <option value="all">{isMamNonTeacher ? "Tất cả Tổ Mầm non & TA" : "Tất cả TCM"}</option>
                  {(
                    departments
                      .filter(d => {
                        if (isMamNonTeacher) {
                          return isPreschoolDepartment(d.name || d.code || "") || ((d as any).blockCM || "").toLowerCase().includes("mam non") || (d.code && ["TO_TACTQ_MN.S", "TO_TACTQ_PT.G"].includes(d.code));
                        }
                        return true;
                      })
                  ).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </>
              )}
            </select>
          </div>

          {/* 4. Bậc học */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-500">Bậc học</span>
            <select value={filterLevel} onChange={e => { setFilterLevel(e.target.value); setFilterGrade("all"); setFilterClassId("all"); }}
              className="w-full text-xs font-bold rounded-xl border border-slate-200 p-2 bg-white text-slate-800 outline-none focus:border-[#00A19A] focus:ring-1 focus:ring-[#00A19A]">
              <option value="all">Tất cả bậc</option>
              <option value="Mầm non">Mầm non</option>
              <option value="Tiểu học">Tiểu học</option>
              <option value="THCS">THCS</option>
              <option value="THPT">THPT</option>
              <option value="Phổ thông K-12">Phổ thông K-12</option>
            </select>
          </div>

          {/* 5. Tiết dạy */}
          <div className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-500">Tiết dạy</span>
            <select value={filterPeriod} onChange={e => setFilterPeriod(e.target.value)}
              className="w-full text-xs font-bold rounded-xl border border-slate-200 p-2 bg-white text-slate-800 outline-none focus:border-[#00A19A] focus:ring-1 focus:ring-[#00A19A]">
              <option value="all">Tất cả tiết</option>
              {periodOptions.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>

        {/* Active Filter Tags */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {activeFilterTags.map(tag => (
              <span key={tag.key} className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-xl bg-teal-50 text-[#00A19A] border border-teal-200">
                <span>{tag.label}:</span> <span className="font-bold">{tag.value}</span>
                <button onClick={tag.onRemove} className="p-0.5 hover:bg-teal-200/50 rounded-full transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
            <button onClick={clearAllFilters} className="text-xs font-black text-rose-500 hover:underline ml-2">
              Xóa tất cả bộ lọc
            </button>
          </div>
        )}

        {/* Slots Table */}
        {tabFilteredSlots.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400 border border-dashed border-slate-200 rounded-3xl bg-slate-50/50">
            <Calendar className="w-12 h-12 text-slate-300 stroke-1 mb-2" />
            <div className="text-center space-y-1">
              <p className="text-sm font-bold text-slate-800">Không tìm thấy tiết dạy dự giờ nào!</p>
              <p className="text-xs text-slate-400">Thay đổi bộ lọc hoặc khởi tạo thêm tiết dạy mới của bạn.</p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                {activeFilterTab === "gbm_request" ? (
                  <tr className="border-b text-[11px] font-semibold">
                    {canDeleteAnySlot && (
                      <th className="p-4 text-center w-10 font-semibold">
                        <input
                          type="checkbox"
                          checked={isAllCurrentSelected}
                          onChange={handleToggleSelectAll}
                          className="w-4 h-4 rounded text-teal-800 border-teal-200 focus:ring-teal-500 cursor-pointer"
                          title="Chọn / Bỏ chọn tất cả tiết hiển thị"
                        />
                      </th>
                    )}
                    <th className="p-4 text-center w-12 font-semibold">TT</th>
                    <th className="p-4 font-semibold">GV Xin dự giờ</th>
                    <th className="p-4 font-semibold">GV Dạy</th>
                    <th className="p-4 font-semibold">Thời gian đăng ký</th>
                    <th className="p-4 font-semibold">Môn học</th>
                    <th className="p-4 font-semibold">Tên bài dạy / Chủ đề</th>
                    <th className="p-4 font-semibold">Lớp</th>
                    <th className="p-4 font-semibold">Tiết</th>
                    <th className="p-4 font-semibold">Ngày dạy</th>
                    <th className="p-4 text-center font-semibold">Trạng thái</th>
                    <th className="p-4 text-right font-semibold">Thao tác</th>
                  </tr>
                ) : (
                  <tr className="border-b text-[11px] font-semibold">
                    {canDeleteAnySlot && (
                      <th className="py-3.5 px-3 text-center w-10 font-semibold">
                        <input
                          type="checkbox"
                          checked={isAllCurrentSelected}
                          onChange={handleToggleSelectAll}
                          className="w-4 h-4 rounded text-teal-600 border-slate-300 focus:ring-teal-500 cursor-pointer"
                          title="Chọn / Bỏ chọn tất cả tiết hiển thị"
                        />
                      </th>
                    )}
                    <th className="py-3.5 px-3 text-center w-12 font-semibold">TT</th>
                    <th className="py-3.5 px-4 font-semibold">Giáo viên & Đơn vị</th>
                    <th className="py-3.5 px-4 font-semibold">Tiết dạy & Môn học</th>
                    <th className="py-3.5 px-4 font-semibold">Lịch dạy & Phòng</th>
                    <th className="py-3.5 px-4 font-semibold">Người dự & Chỗ trống</th>
                    <th className="py-3.5 px-4 text-center font-semibold">Trạng thái</th>
                    <th className="py-3.5 px-4 text-right font-semibold">{canDeleteAnySlot ? "Thao tác Quản trị" : "Thao tác"}</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs font-semibold text-slate-700 bg-white">
                {tabFilteredSlots.map((slot, index) => {
                  const isHost = slot.teacherId === currentTeacher?.id;
                  const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
                  const isRegistered = !!myReg;
                  const observerCount = (slot.registrations || []).length;
                  const slotDate = new Date(slot.date);
                  
                  const today = new Date();
                  const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
                  const isExpired = slotDate < todayStart || slot.status === "EXPIRED";
                  const isSelected = selectedSlotIds.includes(slot.id);

                  if (activeFilterTab === "gbm_request") {
                    const observerReg = slot.registrations?.[0];
                    const observerName = observerReg?.teacher?.teacherName || observerReg?.teacherName || "GVBM";

                    return (
                      <tr 
                        key={slot.id} 
                        id={`slot-row-${slot.id}`}
                        className={`hover:bg-teal-50/30 transition-all duration-500 ${
                          isSelected ? "bg-teal-50/70" : ""
                        } ${
                          highlightedSlotId === slot.id ? "bg-amber-100/90 ring-4 ring-amber-400 ring-offset-2 rounded-xl shadow-lg scale-[1.01]" : ""
                        }`}
                      >
                        {canDeleteAnySlot && (
                          <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleToggleSelectSlot(slot.id)}
                              className="w-4 h-4 rounded text-teal-800 border-teal-200 focus:ring-teal-500 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="p-4 text-center font-black text-slate-400">{index + 1}</td>
                        <td className="p-4 font-bold text-slate-800">
                          <div className="flex flex-col">
                            <span className="font-semibold text-teal-800">{observerName}</span>
                            {(observerReg?.teacher?.teacherCode || observerReg?.teacherCode) && (
                              <span className="text-[10px] font-mono text-teal-800 font-bold">
                                {observerReg?.teacher?.teacherCode || observerReg?.teacherCode}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-4 font-bold text-slate-800">
                          <div className="flex flex-col">
                            <span className="font-semibold text-slate-800">{slot.teacher?.teacherName}</span>
                            {(slot.teacher?.teacherCode || slot.teacherCode) && (
                              <span className="text-[10px] font-mono text-teal-700 font-bold">
                                {slot.teacher?.teacherCode || slot.teacherCode}
                              </span>
                            )}
                          </div>
                        </td>
                        {/* Thời gian đăng ký */}
                        <td className="p-4 whitespace-nowrap">
                          {slot.createdAt ? (() => {
                            const createdDate = new Date(slot.createdAt);
                            if (isNaN(createdDate.getTime())) {
                              return <span className="text-slate-400 italic text-xs">—</span>;
                            }
                            return (
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-slate-800 text-xs">
                                  <Calendar className="w-3.5 h-3.5 text-teal-800 shrink-0" />
                                  <span>{createdDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</span>
                                </div>
                                <div className="flex items-center gap-1.5 text-slate-500 text-[11px] font-semibold">
                                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{createdDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                                </div>
                              </div>
                            );
                          })() : (
                            <span className="text-slate-400 italic text-xs">—</span>
                          )}
                        </td>
                        <td className="p-4">
                          <span className="px-2.5 py-1 bg-slate-100 text-slate-700 font-bold rounded-lg text-xs">
                            {slot.subjectName}
                          </span>
                        </td>
                        <td className="p-4 font-bold text-[#003B3A]">{slot.topic}</td>
                        <td className="p-4 font-bold text-slate-700">{slot.className || "Chưa xếp"}</td>
                        <td className="p-4 font-bold text-teal-700">{slot.startTime}</td>
                        <td className="p-4 font-bold text-slate-800">
                          {slotDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}
                        </td>
                        <td className="p-4 text-center">
                          {(() => {
                            const hasApprovedReg = (slot.registrations || []).some((r: any) => r.isApproved || !!r.evaluation);
                            if (hasApprovedReg || slot.status === "ACTIVE" || slot.status === "COMPLETED") {
                              return (
                                <span className="inline-flex items-center justify-center px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  Đã duyệt
                                </span>
                              );
                            }
                            if (slot.status === "REJECTED") {
                              return (
                                <span className="inline-flex items-center justify-center px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-rose-50 text-rose-700 border border-rose-200">
                                  Từ chối
                                </span>
                              );
                            }
                            if (slot.status === "EXPIRED" || isExpired) {
                              return (
                                <span className="inline-flex items-center justify-center px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-slate-100 text-slate-600 border border-slate-200">
                                  Hết hạn
                                </span>
                              );
                            }
                            return (
                              <span className="inline-flex items-center justify-center px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-amber-50 text-amber-700 border border-amber-200">
                                Chờ duyệt
                              </span>
                            );
                          })()}
                        </td>
                        <td className="p-4 text-right">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {(isHost || props.isAdminPage || canDeleteAnySlot || canManageSlot(slot)) && slot.status === "PENDING_TEACHER_APPROVAL" && !isExpired && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleRespondRequest(slot.id, true)}
                                  className="px-3 py-1.5 text-xs font-black bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl transition-all shadow-xs cursor-pointer hover:scale-105"
                                  title="Phê duyệt yêu cầu dự giờ"
                                >
                                  Đồng ý
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRespondRequest(slot.id, false, "Giáo viên bận hoặc từ chối")}
                                  className="px-3 py-1.5 text-xs font-black bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-200 cursor-pointer hover:scale-105"
                                  title="Từ chối yêu cầu dự giờ"
                                >
                                  Từ chối
                                </button>
                              </>
                            )}
                            {(canDeleteAnySlot || canManageSlot(slot)) && (
                              <button
                                type="button"
                                onClick={() => handleDeleteSlot(slot.id)}
                                className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all cursor-pointer shadow-2xs hover:scale-105 text-xs font-semibold"
                                title="Xóa tiết yêu cầu dự giờ này"
                              >
                                Xóa
                              </button>
                            )}
                            {!isHost && slot.status !== "PENDING_TEACHER_APPROVAL" && !canDeleteAnySlot && (
                              <span className="text-xs text-slate-400 italic font-medium">
                                Đã gửi yêu cầu
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return (
                    <tr 
                      key={slot.id} 
                      id={`slot-row-${slot.id}`}
                      className={`hover:bg-teal-50/20 transition-all duration-200 border-b border-slate-100 ${
                        isSelected ? "bg-teal-50/60" : ""
                      } ${
                        highlightedSlotId === slot.id ? "bg-amber-100/90 ring-4 ring-amber-400 ring-offset-2 rounded-xl shadow-lg scale-[1.01]" : ""
                      }`}
                    >
                      {(canDeleteAnySlot || (viewMode === "ADMIN" && canManageSlot(slot))) && (
                        <td className="py-3.5 px-3 text-center align-top" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectSlot(slot.id)}
                            className="w-4 h-4 rounded text-teal-600 border-slate-300 focus:ring-teal-500 cursor-pointer mt-1"
                          />
                        </td>
                      )}
                      <td className="py-3.5 px-3 text-center font-bold text-slate-400 text-xs align-top pt-4">
                        {index + 1}
                      </td>
                      
                      {/* Cột 1: GIÁO VIÊN & ĐƠN VỊ */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-col gap-1 min-w-[170px]">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-slate-900 text-xs tracking-tight">
                              {slot.teacher?.teacherName || slot.teacherName}
                            </span>
                            {(slot.teacher?.teacherCode || slot.teacherCode) && (
                              <span className="text-[10px] font-mono text-teal-800 bg-teal-50/90 px-1 py-0.5 rounded border border-teal-200/60 font-bold">
                                {slot.teacher?.teacherCode || slot.teacherCode}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/70 text-[10px] font-bold">
                              {slot.campusName || slot.teacher?.campus?.campusName || (campuses.find(c => c.id === slot.campusId || c.campusCode === slot.campusId)?.campusName) || "Sky-Line"}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/70 text-[10px] font-semibold truncate max-w-[130px]" title={slot.teacher?.departmentRel?.name || ""}>
                              {slot.teacher?.departmentRel?.name || (departments.find((d: any) => d.id === slot.teacher?.departmentId)?.name) || "Chưa xếp tổ"}
                            </span>
                          </div>
                          {slot.createdAt && (() => {
                            const createdDate = new Date(slot.createdAt);
                            if (!isNaN(createdDate.getTime())) {
                              return (
                                <span className="text-[10px] text-slate-400 font-medium flex items-center gap-1 mt-0.5">
                                  <Clock className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                                  <span>ĐK: {createdDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} {createdDate.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </div>
                      </td>

                      {/* Cột 2: TIẾT DẠY & MÔN HỌC */}
                      <td className="py-3.5 px-4 align-top">
                        {(slot.level === "Mầm non" && (slot.subjectName || "").includes(" | ")) ? (() => {
                          const parts = (slot.subjectName || "").split(" | ");
                          const chuDe = parts[0] || "";
                          const hoatDong = parts[1] || "";
                          const deTai = slot.topic || "";
                          return (
                            <div className="flex flex-col gap-1 min-w-[180px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="px-1.5 py-0.5 text-[11px] font-black rounded bg-amber-100 text-amber-900 border border-amber-200">Mầm non</span>
                                {slot.requestOrigin === "ASSIGNED" && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-bold bg-teal-50 text-teal-800 border border-teal-200 rounded shrink-0">
                                    Chỉ định
                                  </span>
                                )}
                                <span className="text-[11px] font-bold text-amber-950 truncate max-w-[150px]" title={`Chủ đề: ${chuDe}`}>
                                  Chủ đề: {chuDe}
                                </span>
                              </div>
                              <p 
                                className="font-extrabold text-slate-900 text-xs leading-snug cursor-pointer hover:text-teal-700 hover:underline transition-colors"
                                onClick={() => setDrawerSlot(slot)}
                                title="Bấm để xem chi tiết tiết dạy"
                              >
                                {deTai}
                              </p>
                              <p className="text-[11px] text-slate-500 font-medium">
                                Hoạt động: <span className="text-amber-800 font-semibold">{hoatDong}</span> • Lớp: <span className="font-bold text-slate-700">{slot.className || "Chưa xếp"}</span>
                              </p>
                            </div>
                          );
                        })() : (
                          <div className="flex flex-col gap-1 min-w-[180px]">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {slot.level === "Mầm non" && (
                                <span className="px-1.5 py-0.5 text-[11px] font-black rounded bg-amber-100 text-amber-900 border border-amber-200">
                                  Mầm non
                                </span>
                              )}
                              <p 
                                className="font-extrabold text-[#003B3A] text-xs leading-snug cursor-pointer hover:text-[#00A19A] hover:underline transition-colors" 
                                onClick={() => setDrawerSlot(slot)} 
                                title="Bấm để xem chi tiết tiết dạy"
                              >
                                {slot.topic}
                              </p>
                              {isSurpriseSlot(slot) && (
                                <span className="px-1.5 py-0.5 text-[9px] font-bold bg-rose-50 text-rose-700 border border-rose-200 rounded shrink-0 flex items-center gap-0.5">
                                  <span>⚡</span> Đột xuất
                                </span>
                              )}
                              {slot.requestOrigin === "ASSIGNED" && (
                                <span className="px-1.5 py-0.5 text-[9px] font-bold bg-teal-50 text-teal-800 border border-teal-200 rounded shrink-0">
                                  Chỉ định
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap text-slate-500 font-medium text-[11px]">
                              <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/60 font-bold text-[10px]">
                                {slot.subjectName}
                              </span>
                              <span>•</span>
                              <span className="font-semibold text-slate-700">Lớp {slot.className || "Chưa xếp"}</span>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* Cột 3: LỊCH DẠY & PHÒNG */}
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="flex flex-col gap-1 min-w-[130px]">
                          <div className="flex items-center gap-1.5 font-extrabold text-slate-900 text-xs">
                            <Calendar className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />
                            <span>{slotDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-slate-600 text-[11px] font-semibold">
                            <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="font-bold text-slate-700">{slot.startTime || `Tiết ${slot.period || 1}`}</span>
                            <span className="text-slate-300">•</span>
                            <span className="truncate max-w-[120px] font-medium text-slate-500" title={slot.room || "Phòng học"}>
                              {slot.room ? `Phòng ${slot.room}` : "Phòng học"}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Cột 4: NGƯỜI DỰ & CHỖ TRỐNG */}
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-col gap-1.5 min-w-[150px] max-w-[210px]">
                          {/* Tình trạng chỗ trống */}
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 text-[10px] font-black rounded-lg border shadow-2xs ${
                              observerCount >= (slot.maxSeats || 4)
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : observerCount > 0
                                ? "bg-amber-50 text-amber-800 border-amber-200"
                                : "bg-teal-50 text-teal-800 border-teal-200"
                            }`}>
                              {observerCount >= (slot.maxSeats || 4) ? "Đã đủ chỗ" : `Còn ${(slot.maxSeats || 4) - observerCount} chỗ`} ({observerCount}/{slot.maxSeats || 4})
                            </span>
                          </div>

                          {/* Danh sách GV đã đăng ký */}
                          {slot.registrations && slot.registrations.length > 0 ? (
                            <div className="flex flex-col gap-1">
                              {slot.registrations.map((reg: any) => {
                                const regTeacherName = reg.teacher?.teacherName || reg.teacherName || "GV";
                                return (
                                  <div key={reg.id} className="flex items-center justify-between gap-1.5 text-[11px] bg-slate-50/90 px-2 py-0.5 rounded-md border border-slate-200/60">
                                    <span className="font-semibold text-slate-800 truncate" title={regTeacherName}>
                                      {regTeacherName}
                                    </span>
                                    {reg.isApproved ? (
                                      <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-emerald-100 text-emerald-800 shrink-0">
                                        Đã duyệt
                                      </span>
                                    ) : (
                                      <span className="px-1.5 py-0.2 text-[9px] font-bold rounded bg-amber-100 text-amber-800 shrink-0">
                                        Chờ duyệt
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-[11px] text-slate-400 italic">Chưa có người dự</span>
                          )}
                        </div>
                      </td>

                      {/* Cột 5: TRẠNG THÁI */}
                      <td className="py-3.5 px-4 align-top text-center whitespace-nowrap">
                        {isExpired ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-xl bg-slate-100 text-slate-500 border border-slate-200">
                            Hết hạn
                          </span>
                        ) : observerCount >= (slot.maxSeats || 4) ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-xl bg-teal-50 text-teal-800 border border-teal-200">
                            Đã đủ
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700">
                            Mở ĐK
                          </span>
                        )}
                      </td>

                      {/* Cột 6: THAO TÁC */}
                      <td className="py-3.5 px-4 align-top text-right">
                        {canDeleteAnySlot || viewMode === "ADMIN" ? (
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Nút Xem Chi tiết (Chính — duy nhất trực tiếp trên dòng) */}
                            <button
                              type="button"
                              onClick={() => setDrawerSlot(slot)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#F0FDFA] hover:bg-[#CCFBF1] text-[#00736E] border border-[#00A19A]/30 transition-colors cursor-pointer text-xs font-semibold flex items-center gap-1"
                              title="Xem chi tiết tiết dạy"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Chi tiết</span>
                            </button>

                            <RowActionMenu
                              ariaLabel={`Thao tác khác cho tiết dạy ${slot.subject?.name || ""}`}
                              items={[
                                {
                                  id: "print",
                                  label: "Xem & in phiếu đánh giá",
                                  icon: <Printer className="w-3.5 h-3.5" />,
                                  onClick: () => {
                                    const reg = slot.registrations?.[0] || null;
                                    setPrintModalSlot({ slot, registration: reg });
                                  },
                                },
                                {
                                  id: "edit",
                                  label: "Chỉnh sửa thông tin tiết dạy",
                                  icon: <Edit className="w-3.5 h-3.5" />,
                                  hidden: !(canDeleteAnySlot || canManageSlot(slot)),
                                  onClick: () => openEditModal(slot),
                                },
                                {
                                  id: "remind",
                                  label: "Gửi email nhắc nộp phiếu",
                                  icon: <Mail className="w-3.5 h-3.5" />,
                                  hidden: !(
                                    (canDeleteAnySlot || canManageSlot(slot)) &&
                                    slot.registrations &&
                                    slot.registrations.length > 0 &&
                                    slot.registrations.some((r: any) => !r.evaluation)
                                  ),
                                  onClick: () => {
                                    startTransition(async () => {
                                      const res = await triggerSlotReminder(slot.id);
                                      if (res.success) {
                                        showToast("Đã gửi email nhắc nhở giáo viên tham gia dự giờ / nộp phiếu!", "success");
                                      } else {
                                        showToast(res.error || "Gửi email nhắc nhở thất bại", "error");
                                      }
                                    });
                                  },
                                },
                                {
                                  id: "delete",
                                  label:
                                    slot.registrations && slot.registrations.length > 0
                                      ? `Xóa tiết dạy (${slot.registrations.length} GV đăng ký)`
                                      : "Xóa tiết dạy",
                                  icon: <Trash2 className="w-3.5 h-3.5" />,
                                  danger: true,
                                  dividerBefore: true,
                                  hidden: !(canDeleteAnySlot || canManageSlot(slot)),
                                  onClick: () => handleDeleteSlot(slot.id),
                                },
                              ]}
                            />
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Xem chi tiết DetailDrawer */}
                            <button
                              type="button"
                              onClick={() => setDrawerSlot(slot)}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 transition-all cursor-pointer shadow-2xs text-xs font-bold flex items-center gap-1"
                              title="Xem chi tiết tiết dạy (Detail Drawer)"
                            >
                              <Eye className="w-3.5 h-3.5 text-slate-500" />
                              <span>Chi tiết</span>
                            </button>
                            {isHost ? (
                              <div className="flex items-center gap-1.5">
                                <span className="px-2.5 py-1 text-xs font-black rounded-xl bg-amber-50 text-amber-800 border border-amber-200 inline-block shadow-2xs">
                                  Tôi dạy
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSlot(slot.id)}
                                  className="p-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition-all cursor-pointer shadow-2xs"
                                  title="Xóa tiết dạy của tôi"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : isExpired ? (
                              <button disabled className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">
                                Hết hạn
                              </button>
                            ) : isRegistered ? (
                              myReg?.isApproved ? (
                                <span className="px-2.5 py-1.5 text-xs font-black rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 inline-block shadow-2xs">
                                  Đã duyệt
                                </span>
                              ) : (
                                <button onClick={() => handleCancelRegistration(myReg.id)}
                                  className="px-3 py-1.5 text-xs font-black bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-all border border-rose-200 cursor-pointer shadow-2xs">
                                  Hủy dự
                                </button>
                              )
                            ) : observerCount >= (slot.maxSeats || 4) ? (
                              <button disabled className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed">
                                Đã đủ
                              </button>
                            ) : (
                              <button 
                                onClick={() => setRegisterDetailSlot(slot)}
                                className="px-3.5 py-1.5 text-xs font-black rounded-xl transition-all shadow-md shadow-teal-800/15 bg-gradient-to-r from-[#00A19A] to-[#008B85] hover:from-[#008B85] hover:to-[#005854] text-white cursor-pointer hover:scale-105 active:scale-95"
                              >
                                Đăng ký
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Sticky / Floating Bulk Action Toolbar for Admin */}
        {canDeleteAnySlot && selectedSlotIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-slate-900/95 backdrop-blur-md text-white px-5 py-3 rounded-2xl shadow-2xl border border-slate-700/80 animate-in fade-in slide-in-from-bottom-4 duration-200 max-w-[90vw]">
            <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
              <CheckSquare className="w-5 h-5 text-teal-400" />
              <span className="text-xs font-black tracking-wide">
                Đã chọn <span className="text-teal-300 text-sm font-black">{selectedSlotIds.length}</span> / {tabFilteredSlots.length} tiết
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleSelectAll}
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600/80 transition-all cursor-pointer"
              >
                {isAllCurrentSelected ? "Bỏ chọn trang này" : "Chọn tất cả đang hiện"}
              </button>

              <button
                type="button"
                onClick={handleClearSelection}
                className="px-3 py-1.5 text-xs font-bold rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600/80 transition-all cursor-pointer"
              >
                Bỏ chọn
              </button>

              <button
                type="button"
                disabled={isDeletingBulk}
                onClick={handleDeleteMultipleSlots}
                className="px-4 py-2 text-xs font-black rounded-xl bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-700 hover:to-red-700 text-white shadow-lg shadow-rose-600/30 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:scale-105 active:scale-95"
              >
                {isDeletingBulk ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang xóa...</span>
                  </>
                ) : (
                  <>
                    <span>Xóa {selectedSlotIds.length} tiết đã chọn</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )}

      {/* TAB 3: 3. LỊCH DẠY & DỰ GIỜ CỦA TÔI (Compact & Structured Table Layout) */}
      {activeMainTab === "my_schedule" && myScheduleSubTab !== "register" && (
        <div className="w-full space-y-6 animate-in fade-in duration-300">
          {/* Personal Target Tracker Progress Bars */}
          <TeacherTargetTracker
            campusTheme={campusTheme}
            campusCodeOrName={currentTeacher?.campus?.campusCode || currentTeacher?.campus?.campusName}
            taughtCount={myTaughtCount}
            targetTaught={taughtTarget}
            observedCount={myObservedCount}
            targetObserved={obsTarget}
            totalTaughtSlots={myTaughtSlots.length}
            totalObservedSlots={myObservedSlots.length}
            pendingEvaluationCount={myPendingEvaluationsCount}
            avgScore={myReceivedEvaluationsStats.avgScore}
            receivedEvaluationCount={myReceivedEvaluationsStats.count}
            surpriseTaughtCount={mySurpriseTaughtCount}
            totalSurpriseTaughtSlots={totalSurpriseTaughtSlots}
            surpriseObservedCount={mySurpriseObservedCount}
            totalSurpriseObservedSlots={totalSurpriseObservedSlots}
            isPreschool={isMamNonTeacher}
            academicYearName={activeAcademicYear?.name || ""}
            selectedMonth={filterMonth}
            onSelectMonth={handleMonthChange}
            availableMonths={availableMonths}
            monthlyStatsList={teacherMonthlyStatsList}
            onViewReport={() => setActiveMainTab("teacher_report")}
            onGoToPendingEvals={() => setMyScheduleSubTab("observed")}
            observerType={localObserverType || currentTeacher?.observerType}
            targetConfirmed={localTargetConfirmed || Boolean(currentTeacher?.targetConfirmed)}
            isRegularTeacher={isRegularTeacher}
            onOpenConfirmModal={() => setShowExperienceModal(true)}
          />
          
          {/* Sub-navigation inside My Workspace */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100/90 p-2 rounded-2xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setMyScheduleSubTab("all")}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                  myScheduleSubTab === "all"
                    ? (campusTheme.type === "HILL" ? "bg-[#AE882E] text-white shadow-xs" : campusTheme.type === "GLOBAL" ? "bg-[#003B3A] text-white shadow-xs" : "bg-[#003B3A] text-white shadow-xs")
                    : "text-slate-600 hover:text-slate-900 bg-white/70 hover:bg-white"
                }`}
              >
                <span>Tất cả</span>
                <span className={`px-2 py-0.5 text-[10px] rounded-full font-bold ${
                  myScheduleSubTab === "all" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-700"
                }`}>
                  {myTaughtSlots.length + myObservedSlots.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMyScheduleSubTab("taught")}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                  myScheduleSubTab === "taught"
                    ? "bg-amber-600 text-white shadow-xs"
                    : "text-slate-600 hover:text-amber-800 bg-white/70 hover:bg-white"
                }`}
              >
                <span>Tiết tôi dạy</span>
                <span className={`px-2 py-0.5 text-[10px] rounded-full font-bold ${
                  myScheduleSubTab === "taught" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-900"
                }`}>
                  {myTaughtSlots.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMyScheduleSubTab("observed")}
                className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 cursor-pointer ${
                  myScheduleSubTab === "observed"
                    ? (campusTheme.type === "HILL" ? "bg-[#01A49D] text-white shadow-xs" : "bg-[#00A19A] text-white shadow-xs")
                    : "text-slate-600 hover:text-teal-800 bg-white/70 hover:bg-white"
                }`}
              >
                <span>Tiết tôi đi dự</span>
                <span className={`px-2 py-0.5 text-[10px] rounded-full font-bold ${
                  myScheduleSubTab === "observed" ? "bg-white/20 text-white" : "bg-teal-100 text-teal-900"
                }`}>
                  {myObservedSlots.length}
                </span>
                {myPendingEvaluationsCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-md bg-rose-500 text-white text-[9px] font-black animate-pulse">
                    {myPendingEvaluationsCount} chưa nộp phiếu
                  </span>
                )}
              </button>
            </div>

            {/* Right: Tìm kiếm theo GV / Mã SKL & Selector Năm học */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Ô TÌM KIẾM THEO GV HOẶC MÃ SKL */}
              <div className="relative min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={myScheduleSearchQuery}
                  onChange={e => setMyScheduleSearchQuery(e.target.value)}
                  placeholder="Tìm theo GV hoặc Mã SKL..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs font-semibold rounded-xl bg-white border border-slate-200 text-slate-800 placeholder:text-slate-400 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 shadow-2xs"
                />
                {myScheduleSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setMyScheduleSearchQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-rose-500 rounded-full hover:bg-slate-100 cursor-pointer"
                    title="Xóa tìm kiếm"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>

              {/* BỘ CHỌN & HIỂN THỊ NĂM HỌC TRỰC TIẾP TRONG BẢNG TIẾT DẠY & DỰ GIỜ */}
              {academicYears && academicYears.length > 0 && (
                <div className="flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-xl border border-slate-200/90 shadow-2xs">
                  <Calendar className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />
                  <span className="text-[11px] font-black text-slate-500 tracking-wide">Năm học:</span>
                  <select
                    value={filterAcademicYearId}
                    onChange={e => handleAcademicYearChange(e.target.value)}
                    className="bg-transparent text-xs font-black text-slate-800 outline-none cursor-pointer pr-1"
                  >
                    {academicYears.map(y => (
                      <option key={y.id} value={y.id} className="text-slate-800 font-bold">
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
          
          {/* SECTION 1: TIẾT DẠY CỦA TÔI (TÔI DẠY) - SKY-LINE ACADEMIC LEDGER (EXECUTIVE ACCENTS) */}
          {(myScheduleSubTab === "all" || myScheduleSubTab === "taught") && (() => {
            const totalPendingApprovals = myTaughtSlots.reduce(
              (acc, s) => acc + (s.registrations || []).filter((r: any) => !r.isApproved).length,
              0
            );
            const totalPendingEvals = myTaughtSlots.reduce(
              (acc, s) => acc + (s.registrations || []).filter((r: any) => r.isApproved && !r.evaluation).length,
              0
            );
            const totalPendingSupplementals = myTaughtSlots.reduce(
              (acc, s) => acc + (s.registrations || []).filter((r: any) => r.evaluation?.isSupplemental && r.evaluation?.supplementalStatus === "PENDING").length,
              0
            );
            const totalEvaluated = myTaughtSlots.reduce(
              (acc, s) => acc + (s.registrations || []).filter((r: any) => r.isApproved && r.evaluation && r.evaluation.reEvaluationStatus !== "DRAFT").length,
              0
            );

            return (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden flex flex-col">
            {/* Executive Masthead Header — Sky-Line Deep Pine */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#003B3A] via-[#004D4B] to-[#006663] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 text-[#5EEAD4] flex items-center justify-center shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap tabular-nums">
                    <h3 className="font-bold text-sm sm:text-base text-white tracking-tight">
                      Tiết dạy của tôi (Tôi trực tiếp giảng dạy)
                    </h3>
                    <span className="px-2.5 py-0.5 text-[11px] font-bold bg-[#5EEAD4] text-[#003B3A] rounded-full">
                      NH {activeAcademicYear?.name || "2026-2027"}
                    </span>
                    <span className="px-2.5 py-0.5 text-[11px] font-semibold bg-white/15 text-teal-50 rounded-full border border-white/20">
                      {myTaughtSlots.length} tiết
                    </span>
                  </div>
                  <p className="text-xs text-teal-100/85 mt-0.5">
                    Quản lý tiết đã mở, duyệt giáo viên đăng ký dự giờ và theo dõi tiến độ nộp phiếu đánh giá
                  </p>
                </div>
              </div>

              {/* Chỉ số điều hành nhanh */}
              {myTaughtSlots.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap tabular-nums">
                  {totalPendingApprovals > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#00A19A] text-white border border-[#5EEAD4]/40 shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      {totalPendingApprovals} chờ duyệt ĐK
                    </span>
                  )}
                  {totalPendingSupplementals > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#E11D48] text-white shadow-2xs">
                      <span className="w-1.5 h-1.5 rounded-full bg-white" />
                      {totalPendingSupplementals} phiếu bổ sung
                    </span>
                  )}
                  {totalPendingEvals > 0 && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#D97706] text-white shadow-2xs">
                      <Mail className="w-3 h-3" />
                      {totalPendingEvals} chưa chấm
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-white/12 text-[#CCFBF1] border border-white/15">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    {totalEvaluated} đã chấm
                  </span>
                </div>
              )}
            </div>

            {/* Filter Strip — Alabaster Surface */}
            {myTaughtSlots.length > 0 && (
              <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2.5 flex-wrap tabular-nums">
                <div className="inline-flex items-center gap-0.5 bg-white p-1 rounded-xl border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setTaughtOriginFilter("all")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtOriginFilter === "all"
                        ? "bg-[#003B3A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#003B3A] hover:bg-[#F0FDFA]"
                    }`}
                  >
                    Tất cả ({myTaughtSlots.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaughtOriginFilter("PLAN")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtOriginFilter === "PLAN"
                        ? "bg-[#003B3A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#003B3A] hover:bg-[#F0FDFA]"
                    }`}
                  >
                    Kế hoạch ({myTaughtSlots.filter(s => !isSurpriseSlot(s) && s.requestOrigin !== "ASSIGNED").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaughtOriginFilter("SURPRISE")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtOriginFilter === "SURPRISE"
                        ? "bg-[#E11D48] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#E11D48] hover:bg-rose-50"
                    }`}
                  >
                    Đột xuất ({myTaughtSlots.filter(s => isSurpriseSlot(s)).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaughtOriginFilter("ASSIGNED")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtOriginFilter === "ASSIGNED"
                        ? "bg-[#00A19A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#00736E] hover:bg-[#F0FDFA]"
                    }`}
                  >
                    Chỉ định ({myTaughtSlots.filter(s => s.requestOrigin === "ASSIGNED").length})
                  </button>
                </div>

                {/* Danh mục filter pills */}
                <div className="inline-flex items-center gap-0.5 bg-white p-1 rounded-xl border border-[#E2E8F0]">
                  <button
                    type="button"
                    onClick={() => setTaughtCategoryFilter("all")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtCategoryFilter === "all"
                        ? "bg-[#003B3A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#003B3A]"
                    }`}
                  >
                    Mọi danh mục
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaughtCategoryFilter("MN")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtCategoryFilter === "MN"
                        ? "bg-[#D97706] text-white shadow-2xs"
                        : "text-slate-600 hover:text-amber-800 hover:bg-amber-50"
                    }`}
                  >
                    Mầm non ({myTaughtSlots.filter(s => getSlotCategoryInfo(s).key === "MAM_NON").length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setTaughtCategoryFilter("PT")}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      taughtCategoryFilter === "PT"
                        ? "bg-[#00A19A] text-white shadow-2xs"
                        : "text-slate-600 hover:text-[#00736E] hover:bg-[#F0FDFA]"
                    }`}
                  >
                    Phổ thông ({myTaughtSlots.filter(s => getSlotCategoryInfo(s).key !== "MAM_NON").length})
                  </button>
                </div>
              </div>
            )}

            <div className="p-4 sm:p-5 flex flex-col gap-3.5">
            {/* Inline feedback banner cho thao tác nhắc email */}
            {remindFeedback && (
              <div
                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                  remindFeedback.type === "success"
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : "bg-rose-50 border-rose-200 text-rose-800"
                }`}
              >
                <div className="flex items-center gap-2">
                  {remindFeedback.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
                  )}
                  <span>{remindFeedback.message}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setRemindFeedback(null)}
                  className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
                  aria-label="Đóng thông báo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {myTaughtSlots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-500 border border-dashed border-[#E2E8F0] rounded-2xl bg-[#F8FAFC]">
                <Calendar className="w-9 h-9 text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-semibold text-center">Bạn chưa khởi tạo tiết dạy nào trong tháng.</p>
                <button
                  type="button"
                  onClick={() => setActiveMainTab("register_request")}
                  className="mt-3 px-4 py-2 text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#00736E] rounded-xl transition-colors cursor-pointer"
                >
                  + Mở tiết dạy mới ngay
                </button>
              </div>
            ) : displayedMyTaughtSlots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-500 border border-dashed border-[#E2E8F0] rounded-2xl bg-[#F8FAFC]">
                <Calendar className="w-9 h-9 text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-semibold text-center">Không có tiết dạy nào phù hợp với bộ lọc đã chọn.</p>
                <button
                  type="button"
                  onClick={() => {
                    setTaughtOriginFilter("all");
                    setTaughtCategoryFilter("all");
                  }}
                  className="mt-3 px-4 py-1.5 text-xs font-semibold text-[#00736E] bg-[#F0FDFA] hover:bg-[#CCFBF1] border border-[#99F6E4] rounded-xl transition-colors cursor-pointer"
                >
                  Xem tất cả ({myTaughtSlots.length}) tiết dạy
                </button>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-3 px-3 text-center w-12 text-teal-100">TT</th>
                        <th className="py-3 px-3 text-white min-w-[240px]">Bài dạy & phân loại</th>
                        <th className="py-3 px-3 text-teal-100 w-44">Lịch dạy & phòng</th>
                        <th className="py-3 px-3 text-[#5EEAD4] min-w-[390px]">Giáo viên dự giờ & duyệt phiếu</th>
                        <th className="py-3 px-3 text-right text-white w-28">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {displayedMyTaughtSlots.map((slot, index) => {
                        const slotDate = new Date(slot.date);
                        const campusDisplay =
                          slot.campusName ||
                          slot.teacher?.campus?.campusName ||
                          campuses.find(c => c.id === slot.campusId || c.campusCode === slot.campusId)?.campusName ||
                          "Sky-Line";
                        const cat = getSlotCategoryInfo(slot);
                        const regs: any[] = slot.registrations || [];
                        const hasPendingSupplemental = regs.some(
                          (r: any) => r.evaluation?.isSupplemental && r.evaluation?.supplementalStatus === "PENDING"
                        );
                        const pendingApprovalCount = regs.filter((r: any) => !r.isApproved).length;
                        const evaluatedCount = regs.filter((r: any) => r.isApproved && r.evaluation && r.evaluation.reEvaluationStatus !== "DRAFT").length;
                        const pendingEvalRegs = regs.filter((r: any) => r.isApproved && !r.evaluation);
                        const unremindedPendingRegs = pendingEvalRegs.filter((r: any) => !remindedRegIds[r.id]);
                        const needsAction = pendingApprovalCount > 0 || hasPendingSupplemental;
                        const evalProgressPct = regs.length > 0 ? Math.round((evaluatedCount / regs.length) * 100) : 0;

                        // Sắp xếp ưu tiên: Chờ duyệt / Phiếu bổ sung chờ duyệt lên trước -> Đã chấm -> Chờ chấm
                        const sortedRegs = [...regs].sort((a, b) => {
                          const rank = (r: any) => {
                            if (!r.isApproved) return 0;
                            if (r.evaluation?.isSupplemental && r.evaluation?.supplementalStatus === "PENDING") return 1;
                            if (r.evaluation && !r.evaluation.teacherAcknowledgedAt && !r.evaluation.isSupplemental) return 2;
                            if (!r.evaluation) return 3;
                            return 4;
                          };
                          return rank(a) - rank(b);
                        });

                        const isExpanded = Boolean(expandedTaughtSlots[slot.id]);
                        const MAX_VISIBLE_REGS = 3;
                        const visibleRegs = isExpanded ? sortedRegs : sortedRegs.slice(0, MAX_VISIBLE_REGS);
                        const hiddenCount = sortedRegs.length - visibleRegs.length;

                        return (
                          <tr
                            key={slot.id}
                            id={`my-taught-slot-${slot.id}`}
                            className={`transition-colors align-top hover:bg-[#F8FAFC] ${
                              highlightedSlotId === slot.id
                                ? "bg-[#F0FDFA] ring-2 ring-[#00A19A] ring-inset"
                                : needsAction
                                ? "bg-amber-50/20"
                                : ""
                            }`}
                          >
                            {/* TT có điểm nhấn ưu tiên */}
                            <td className="py-3.5 px-3 text-center">
                              <span
                                className={`inline-flex items-center justify-center w-6 h-6 rounded-lg text-[11px] font-bold border ${
                                  needsAction
                                    ? "bg-amber-100 text-amber-900 border-amber-300"
                                    : "bg-[#F0FDFA] text-[#003B3A] border-[#99F6E4]"
                                }`}
                                title={needsAction ? "Tiết có đăng ký hoặc phiếu bổ sung cần duyệt" : undefined}
                              >
                                {index + 1}
                              </span>
                            </td>

                            {/* Bài dạy & Phân loại */}
                            <td className="py-3.5 px-3">
                              <div className="space-y-1.5 max-w-[320px]">
                                <p className="font-bold text-[#003B3A] text-xs leading-snug" title={slot.topic}>
                                  {slot.topic}
                                </p>

                                {/* Dòng metadata có điểm nhấn thương hiệu Sky-Line */}
                                <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                                  <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-[#5EEAD4] font-bold">
                                    {campusDisplay}
                                  </span>
                                  <span
                                    className={`px-2 py-0.5 rounded-md font-semibold border ${cat.badgeClass}`}
                                    title={cat.label}
                                  >
                                    {cat.shortCode}
                                  </span>
                                  <span className="px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] font-bold">
                                    {slot.subjectName}
                                  </span>
                                  <span className="text-slate-700 font-semibold">
                                    Lớp {slot.className || "Chưa xếp"}
                                  </span>
                                </div>

                                {/* Nhãn ngữ nghĩa đặc biệt + Giáo án PDF */}
                                {(hasPendingSupplemental || isSurpriseSlot(slot) || slot.requestOrigin === "ASSIGNED" || slot.isDoublePeriod || slot.lessonPlanData || slot.lessonPlanUrl) && (
                                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                                    {hasPendingSupplemental && (
                                      <span className="px-2 py-0.5 text-[10.5px] font-bold bg-[#D97706] text-white rounded-md">
                                        Có phiếu bổ sung chờ duyệt
                                      </span>
                                    )}
                                    {isSurpriseSlot(slot) && (
                                      <span className="px-2 py-0.5 text-[10.5px] font-bold bg-rose-50 text-[#E11D48] border border-rose-200 rounded-md">
                                        Đột xuất
                                      </span>
                                    )}
                                    {slot.requestOrigin === "ASSIGNED" && (
                                      <span className="px-2 py-0.5 text-[10.5px] font-bold bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4] rounded-md">
                                        {isAssignedSlotCreator(slot, currentTeacher?.id) ? "Chỉ định (Người chỉ đạo)" : "Chỉ định"}
                                      </span>
                                    )}
                                    {slot.isDoublePeriod && (
                                      <span className="px-2 py-0.5 text-[10.5px] font-bold bg-amber-50 text-amber-800 border border-amber-300 rounded-md">
                                        Tiết đôi (x2)
                                      </span>
                                    )}
                                    {slot.requestOrigin === "ASSIGNED" && isAssignedSlotCreator(slot, currentTeacher?.id) && slot.teacherId !== currentTeacher?.id && (
                                      <span className="text-[11px] text-[#00736E] font-bold">
                                        GV dạy: {slot.teacher?.teacherName || "Đồng nghiệp"}
                                      </span>
                                    )}
                                    {(slot.lessonPlanData || slot.lessonPlanUrl) && (
                                      <a
                                        href={slot.lessonPlanData || slot.lessonPlanUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#003B3A] hover:bg-[#003B3A] hover:text-white border border-[#99F6E4] text-[11px] font-semibold transition-colors"
                                      >
                                        <FileText className="w-3 h-3" />
                                        Giáo án PDF
                                      </a>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Lịch dạy & Phòng */}
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="border-l-2 border-l-[#00A19A] bg-[#F8FAFC] rounded-r-lg pl-2.5 pr-2 py-1.5 space-y-1">
                                <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                                  <Calendar className="w-3.5 h-3.5 text-[#00A19A] shrink-0" />
                                  <span>{slotDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</span>
                                </div>
                                <div className="text-[11px] text-slate-600 font-medium pl-5">
                                  <span className="text-[#00736E] font-bold">{slot.startTime}</span>
                                  <span className="mx-1 text-slate-300">•</span>
                                  <span>{slot.room ? (/^phòng\b/i.test(slot.room.trim()) ? slot.room.trim() : `Phòng ${slot.room.trim()}`) : "Phòng học"}</span>
                                </div>
                              </div>
                            </td>

                            {/* Giáo viên dự giờ & Duyệt phiếu */}
                            <td className="py-3.5 px-3">
                              <div className="space-y-2">
                                {/* Thanh tóm tắt đầu ô có tiến độ & CTA Nhắc tất cả nổi bật */}
                                <div className="flex items-center justify-between gap-2 flex-wrap px-2.5 py-1.5 rounded-xl bg-[#F0FDFA]/70 border border-[#CCFBF1]">
                                  <div className="flex items-center gap-2 text-[11px]">
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#003B3A] text-white font-bold">
                                      {regs.length} / {slot.maxSeats || 4} chỗ
                                    </span>
                                    {regs.length > 0 && (
                                      <div className="flex items-center gap-2">
                                        <span className="text-slate-600 font-medium">
                                          {evaluatedCount > 0 && <span className="text-[#059669] font-bold">{evaluatedCount} đã chấm</span>}
                                          {evaluatedCount > 0 && (pendingEvalRegs.length > 0 || pendingApprovalCount > 0) && " · "}
                                          {pendingEvalRegs.length > 0 && <span className="text-[#D97706] font-bold">{pendingEvalRegs.length} chưa chấm</span>}
                                          {pendingEvalRegs.length > 0 && pendingApprovalCount > 0 && " · "}
                                          {pendingApprovalCount > 0 && <span className="text-[#00736E] font-bold">{pendingApprovalCount} chờ duyệt</span>}
                                        </span>
                                        <div className="hidden sm:block w-14 h-1.5 rounded-full bg-slate-200 overflow-hidden" title={`Tiến độ chấm phiếu: ${evalProgressPct}%`}>
                                          <div
                                            className="h-full bg-[#059669] rounded-full transition-all"
                                            style={{ width: `${evalProgressPct}%` }}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  </div>

                                  {pendingEvalRegs.length >= 2 && (
                                    <button
                                      type="button"
                                      disabled={remindingSlotId === slot.id || unremindedPendingRegs.length === 0}
                                      onClick={() => handleRemindAllPendingInSlot(slot, unremindedPendingRegs)}
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                                        unremindedPendingRegs.length === 0
                                          ? "bg-emerald-100 text-emerald-800 border border-emerald-200 cursor-default"
                                          : "bg-[#D97706] hover:bg-[#B45309] text-white shadow-2xs cursor-pointer disabled:opacity-50"
                                      }`}
                                      title="Gửi email nhắc tất cả giáo viên đã duyệt nhưng chưa nhập phiếu đánh giá"
                                    >
                                      {remindingSlotId === slot.id ? (
                                        <>
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                          <span>Đang gửi...</span>
                                        </>
                                      ) : unremindedPendingRegs.length === 0 ? (
                                        <>
                                          <Check className="w-3 h-3" />
                                          <span>Đã nhắc tất cả</span>
                                        </>
                                      ) : (
                                        <>
                                          <Mail className="w-3 h-3" />
                                          <span>Nhắc tất cả ({unremindedPendingRegs.length})</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                </div>

                                {regs.length === 0 ? (
                                  <div className="text-xs text-slate-400 italic px-1 py-1">Chưa có giáo viên đăng ký dự giờ</div>
                                ) : (
                                  <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white overflow-hidden">
                                    {visibleRegs.map((reg: any) => {
                                      const regName = reg.teacher?.teacherName || reg.teacherName || "Giáo viên";
                                      const regCode = reg.teacher?.teacherCode || reg.teacherCode;
                                      const isRemindingThis = remindingRegId === reg.id || (remindingSlotId === slot.id && reg.isApproved && !reg.evaluation);
                                      const isRemindedThis = Boolean(remindedRegIds[reg.id]);
                                      const scoreStr =
                                        reg.evaluation?.totalScore != null && Number(reg.evaluation.totalScore) > 0
                                          ? `${Number(reg.evaluation.totalScore).toFixed(2).replace(/\.00$/, "")}đ`
                                          : "";

                                      const railClass = !reg.isApproved
                                        ? "border-l-[#00A19A] bg-[#F0FDFA]/35"
                                        : reg.evaluation?.isSupplemental && reg.evaluation?.supplementalStatus === "PENDING"
                                        ? "border-l-[#E11D48] bg-amber-50/40"
                                        : !reg.evaluation
                                        ? "border-l-[#D97706] bg-white"
                                        : "border-l-[#059669] bg-white";

                                      return (
                                        <div
                                          key={reg.id}
                                          className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 border-l-[3px] hover:bg-[#F8FAFC] transition-colors ${railClass}`}
                                        >
                                          {/* Tên GV + Mã GV rõ ràng */}
                                          <div className="min-w-0 flex items-baseline gap-1.5 flex-wrap">
                                            <span className="font-bold text-slate-800 text-xs" title={regName}>
                                              {regName}
                                            </span>
                                            {regCode && (
                                              <span className="text-[11px] text-[#00736E]/80 font-semibold">
                                                ({regCode})
                                              </span>
                                            )}
                                          </div>

                                          {/* Trạng thái + Hành động có điểm nhấn màu rõ ràng */}
                                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                                            {!reg.isApproved ? (
                                              <>
                                                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-teal-50 text-[#00736E] border border-[#99F6E4]">
                                                  Chờ duyệt
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() => handleApprove(reg.id)}
                                                  className="px-3 py-1 text-[11px] font-bold rounded-lg bg-[#00A19A] hover:bg-[#003B3A] text-white shadow-2xs transition-colors cursor-pointer"
                                                >
                                                  Duyệt
                                                </button>
                                              </>
                                            ) : !reg.evaluation ? (
                                              <>
                                                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-emerald-50 text-[#059669] border border-emerald-200">
                                                  Đã duyệt
                                                </span>
                                                {isRemindedThis ? (
                                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-bold rounded-md bg-[#059669] text-white">
                                                    <Check className="w-3 h-3" />
                                                    Đã nhắc
                                                  </span>
                                                ) : (
                                                  <button
                                                    type="button"
                                                    disabled={isRemindingThis}
                                                    title={`Gửi email nhắc nhập phiếu đánh giá tới ${regName}`}
                                                    onClick={() => handleRemindSingleObserver(reg.id, regName)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold rounded-md bg-amber-50 hover:bg-[#D97706] text-amber-900 hover:text-white border border-amber-300 transition-colors cursor-pointer disabled:opacity-50"
                                                  >
                                                    {isRemindingThis ? (
                                                      <Loader2 className="w-3 h-3 animate-spin" />
                                                    ) : (
                                                      <Mail className="w-3 h-3" />
                                                    )}
                                                    <span>Nhắc mail</span>
                                                  </button>
                                                )}
                                              </>
                                            ) : reg.evaluation.isSupplemental ? (
                                              reg.evaluation.supplementalStatus === "PENDING" ? (
                                                <button
                                                  type="button"
                                                  onClick={() => setReviewSupplementalModal({ slot, registration: reg })}
                                                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white shadow-2xs transition-colors cursor-pointer"
                                                >
                                                  Duyệt phiếu bổ sung
                                                </button>
                                              ) : reg.evaluation.supplementalStatus === "APPROVED" ? (
                                                <>
                                                  <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-[#059669] text-white">
                                                    Bổ sung{scoreStr ? ` · ${scoreStr}` : ""}
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => openEvalModal(reg, slot)}
                                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold text-[#003B3A] bg-[#F0FDFA] hover:bg-[#003B3A] hover:text-white border border-[#99F6E4] rounded-md transition-colors cursor-pointer"
                                                  >
                                                    <Eye className="w-3 h-3" />
                                                    Xem phiếu
                                                  </button>
                                                </>
                                              ) : reg.evaluation.supplementalStatus === "NEEDS_REVISION" ? (
                                                <>
                                                  <span
                                                    className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-amber-100 text-amber-900 border border-amber-300"
                                                    title={reg.evaluation.supplementalReviewNote || "Đã yêu cầu sửa"}
                                                  >
                                                    Yêu cầu sửa
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => setReviewSupplementalModal({ slot, registration: reg })}
                                                    className="px-2.5 py-0.5 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-[#D97706] hover:text-white border border-amber-300 rounded-md transition-colors cursor-pointer"
                                                  >
                                                    Xem lại
                                                  </button>
                                                </>
                                              ) : (
                                                <span
                                                  className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-rose-50 text-[#E11D48] border border-rose-200"
                                                  title={reg.evaluation.supplementalReviewNote || "Đã từ chối"}
                                                >
                                                  Đã từ chối
                                                </span>
                                              )
                                            ) : (
                                              <>
                                                {reg.evaluation.reEvaluationStatus === "DRAFT" ? (
                                                  <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                                                    Bản nháp
                                                  </span>
                                                ) : (
                                                  <>
                                                    <span className="px-2 py-0.5 text-[11px] font-bold rounded-md bg-[#059669] text-white">
                                                      {reg.evaluation.overallRating || "Đã chấm"}{scoreStr ? ` · ${scoreStr}` : ""}
                                                    </span>
                                                    {reg.evaluation.teacherAcknowledgedAt ? (
                                                      <span
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded-md text-[#059669] bg-emerald-50 border border-emerald-200"
                                                        title={`Đã tiếp thu ngày ${new Date(reg.evaluation.teacherAcknowledgedAt).toLocaleDateString("vi-VN")}`}
                                                      >
                                                        <Check className="w-3 h-3" />
                                                        Đã tiếp thu
                                                      </span>
                                                    ) : (
                                                      <span
                                                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-semibold rounded-md bg-amber-50 text-amber-900 border border-amber-300"
                                                        title="Chờ Giáo viên dạy tiếp thu góp ý"
                                                      >
                                                        <Clock className="w-3 h-3 text-[#D97706]" />
                                                        Chờ tiếp thu
                                                      </span>
                                                    )}
                                                  </>
                                                )}
                                                <button
                                                  type="button"
                                                  onClick={() => openEvalModal(reg, slot)}
                                                  className="inline-flex items-center gap-1 px-2.5 py-0.5 text-[11px] font-bold text-[#003B3A] bg-[#F0FDFA] hover:bg-[#003B3A] hover:text-white border border-[#99F6E4] rounded-md transition-colors cursor-pointer"
                                                >
                                                  <Eye className="w-3 h-3" />
                                                  {reg.evaluation.reEvaluationStatus === "DRAFT" && reg.teacherId === currentTeacher?.id
                                                    ? "Tiếp tục"
                                                    : "Xem phiếu"}
                                                </button>
                                              </>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}

                                    {sortedRegs.length > MAX_VISIBLE_REGS && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedTaughtSlots((prev) => ({
                                            ...prev,
                                            [slot.id]: !prev[slot.id],
                                          }))
                                        }
                                        className="w-full py-1.5 px-3 text-[11px] font-bold text-[#00736E] hover:text-white bg-[#F0FDFA] hover:bg-[#003B3A] flex items-center justify-center gap-1 transition-colors cursor-pointer"
                                      >
                                        {isExpanded ? (
                                          <>
                                            <span>Thu gọn danh sách</span>
                                            <ChevronUp className="w-3.5 h-3.5" />
                                          </>
                                        ) : (
                                          <>
                                            <span>Xem thêm {hiddenCount} người dự giờ</span>
                                            <ChevronDown className="w-3.5 h-3.5" />
                                          </>
                                        )}
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Thao tác có điểm nhấn màu rõ ràng */}
                            <td className="py-3.5 px-3 text-right whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                {slot.requestOrigin === "ASSIGNED" && !canAssignObservation ? (
                                  <span
                                    className="text-[11px] text-[#00736E] bg-[#F0FDFA] border border-[#99F6E4] px-2.5 py-1 rounded-lg font-bold"
                                    title="Tiết do Cán bộ quản lý chỉ định, GV không thể tự sửa hoặc hủy"
                                  >
                                    Chỉ định
                                  </span>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(slot)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#003B3A] bg-[#F0FDFA] hover:bg-[#003B3A] hover:text-white border border-[#99F6E4] rounded-lg transition-colors cursor-pointer"
                                      title="Chỉnh sửa thông tin tiết dạy"
                                    >
                                      <Edit className="w-3.5 h-3.5" />
                                      <span>Sửa</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteSlot(slot.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#E11D48] bg-rose-50 hover:bg-[#E11D48] hover:text-white border border-rose-200 rounded-lg transition-colors cursor-pointer"
                                      title="Hủy tiết dạy này"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Hủy</span>
                                    </button>
                                  </>
                                )}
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
            </div>
          </div>
            );
          })()}

          {/* SECTION 2: TIẾT TÔI DỰ (ĐÃ ĐĂNG KÝ) - DATA TABLE */}
          {(myScheduleSubTab === "all" || myScheduleSubTab === "observed") && (
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 flex flex-col gap-4 border-t-4 border-t-[#00A19A]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-teal-50 text-[#00A19A] flex items-center justify-center font-black border border-teal-200 shadow-2xs">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-black text-sm text-[#003B3A]">
                      Tiết tôi dự (Đã đăng ký tham gia)
                    </h3>
                    <span className="px-2.5 py-0.5 text-xs font-black bg-blue-50 text-blue-700 rounded-full border border-blue-200 shadow-2xs">
                      Năm học {activeAcademicYear?.name || "2026-2027"}
                    </span>
                    <span className="px-2.5 py-0.5 text-xs font-black bg-teal-100 text-teal-900 rounded-full border border-teal-300">
                      {myObservedSlots.length} tiết
                    </span>
                    {myObservedSlots.filter(s => isSurpriseSlot(s)).length > 0 && (
                      <span className="px-2.5 py-0.5 text-xs font-semibold bg-rose-50 text-rose-700 rounded-full border border-rose-200 inline-block shadow-2xs">
                        {myObservedSlots.filter(s => isSurpriseSlot(s)).length} đột xuất
                      </span>
                    )}
                    {myObservedSlots.filter(s => s.requestOrigin === "ASSIGNED").length > 0 && (
                      <span className="px-2.5 py-0.5 text-xs font-semibold bg-teal-50 text-teal-800 rounded-full border border-teal-200 inline-block shadow-2xs">
                        {myObservedSlots.filter(s => s.requestOrigin === "ASSIGNED").length} chỉ định
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">
                    Theo dõi trạng thái duyệt, tiến hành nhập phiếu chấm điểm hoặc xem lại kết quả đánh giá
                  </p>
                </div>
              </div>

              {/* Filter tabs: Origin + Phân loại (GVNN, MN, PT nếu Dự) */}
              {myObservedSlots.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap self-start sm:self-auto">
                  <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => setObservedOriginFilter("all")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        observedOriginFilter === "all"
                          ? "bg-white text-slate-800 shadow-xs"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      Tất cả ({myObservedSlots.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedOriginFilter("PLAN")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedOriginFilter === "PLAN"
                          ? "bg-white text-teal-800 shadow-xs"
                          : "text-slate-500 hover:text-teal-800"
                      }`}
                    >
                      <span>Kế hoạch</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => !isSurpriseSlot(s) && s.requestOrigin !== "ASSIGNED").length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedOriginFilter("SURPRISE")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedOriginFilter === "SURPRISE"
                          ? "bg-white text-rose-700 shadow-xs"
                          : "text-slate-500 hover:text-rose-700"
                      }`}
                    >
                      <span>Đột xuất</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => isSurpriseSlot(s)).length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedOriginFilter("ASSIGNED")}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedOriginFilter === "ASSIGNED"
                          ? "bg-white text-teal-800 shadow-xs"
                          : "text-slate-500 hover:text-teal-800"
                      }`}
                    >
                      <span>Chỉ định</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => s.requestOrigin === "ASSIGNED").length})</span>
                    </button>
                  </div>

                  {/* Danh mục (Dự giờ GVNN, ĐG Mầm non, GV Phổ thông) filter pills */}
                  <div className="flex items-center gap-1 bg-teal-50/80 p-1 rounded-2xl border border-teal-200/80">
                    <button
                      type="button"
                      onClick={() => setObservedCategoryFilter("all")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                        observedCategoryFilter === "all"
                          ? "bg-white text-teal-950 shadow-xs border border-teal-300/60"
                          : "text-teal-800/80 hover:text-teal-950"
                      }`}
                    >
                      Tất cả danh mục
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedCategoryFilter("GVNN")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedCategoryFilter === "GVNN"
                          ? "bg-white text-sky-950 shadow-xs border border-sky-300"
                          : "text-sky-800/80 hover:text-sky-950"
                      }`}
                    >
                      <span>GV Nước ngoài</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => getSlotCategoryInfo(s).key === "GVNN_ESL").length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedCategoryFilter("MN")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedCategoryFilter === "MN"
                          ? "bg-white text-amber-950 shadow-xs border border-amber-300"
                          : "text-amber-800/80 hover:text-amber-950"
                      }`}
                    >
                      <span>ĐG Mầm non</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => getSlotCategoryInfo(s).key === "MAM_NON").length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setObservedCategoryFilter("PT")}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1 ${
                        observedCategoryFilter === "PT"
                          ? "bg-white text-emerald-950 shadow-xs border border-emerald-300"
                          : "text-emerald-800/80 hover:text-emerald-950"
                      }`}
                    >
                      <span>GV Phổ thông</span>
                      <span className="text-[11px] opacity-75">({myObservedSlots.filter(s => getSlotCategoryInfo(s).key === "K12").length})</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Banner Rà soát các tiết dự giờ trong tháng hiện hành đủ điều kiện nộp bổ sung */}
            {eligibleSupplementalSlots.length > 0 && (
              <div className="mb-4 p-4 rounded-2xl bg-gradient-to-r from-amber-50 via-amber-50/80 to-amber-50/60 border border-amber-200/90 shadow-2xs">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs mt-0.5">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="text-sm font-black text-amber-950">
                          Rà soát tiết dự giờ tháng {new Date().getMonth() + 1}/{new Date().getFullYear()}: Có {eligibleSupplementalSlots.length} tiết chưa có phiếu đánh giá
                        </h4>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-200/80 text-amber-900 border border-amber-300">
                          Đủ điều kiện nộp bổ sung
                        </span>
                      </div>
                      <p className="text-xs text-amber-900/85 mt-1 leading-relaxed">
                        Các tiết dự này đã được Giáo viên dạy phê duyệt nhưng chưa có phiếu đánh giá chính thức. Thầy/Cô được phép nộp <strong>Phiếu dự giờ bổ sung</strong> kèm lý do đến hết tháng phát sinh tiết dự. Phiếu sẽ được tính vào thống kê KPI sau khi GV dạy phê duyệt.
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    {eligibleSupplementalSlots.length === 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const singleSlot = eligibleSupplementalSlots[0];
                          const reg = (singleSlot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
                          if (reg) openEvalModal(reg, singleSlot, true);
                        }}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-600 to-amber-600 hover:from-amber-700 hover:to-amber-600 text-white font-black text-xs shadow-xs flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                      >
                        <FileText className="w-4 h-4" />
                        <span>Nộp phiếu bổ sung ngay</span>
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-amber-800 bg-white/90 px-3 py-1.5 rounded-xl border border-amber-200 shadow-2xs">
                        Bấm nút &quot;Nộp bổ sung&quot; tại từng tiết bên dưới
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {myObservedSlots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <ClipboardList className="w-10 h-10 text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-bold text-center">Bạn chưa đăng ký tham gia dự giờ tiết học nào.</p>
                <button
                  type="button"
                  onClick={() => setActiveMainTab("overview_slots")}
                  className="mt-3 px-4 py-2 text-xs font-black text-white bg-[#00A19A] hover:bg-[#008B85] rounded-xl transition-all shadow-xs cursor-pointer"
                >
                  Xem danh sách tiết dạy để đăng ký
                </button>
              </div>
            ) : displayedMyObservedSlots.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-slate-400 border border-dashed border-slate-200 rounded-2xl bg-slate-50/50">
                <ClipboardList className="w-10 h-10 text-slate-300 mb-2 stroke-1" />
                <p className="text-xs font-bold text-center">Không có tiết dự nào phù hợp với bộ lọc hình thức đã chọn.</p>
                <button
                  type="button"
                  onClick={() => setObservedOriginFilter("all")}
                  className="mt-3 px-4 py-1.5 text-xs font-bold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl transition-all cursor-pointer"
                >
                  Xem tất cả ({myObservedSlots.length}) tiết dự
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200/80 shadow-2xs">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                    <tr className="border-b text-[11px] font-semibold">
                      <th className="p-3.5 text-center w-12 font-semibold">TT</th>
                      <th className="p-3.5 text-center w-20 font-semibold">Cơ sở</th>
                      <th className="p-3.5 text-center w-36 font-semibold">Danh mục</th>
                      <th className="p-3.5 font-semibold">Giáo viên dạy</th>
                      <th className="p-3.5 font-semibold">Môn học & Tên bài dạy / Chủ đề</th>
                      <th className="p-3.5 font-semibold">Thời gian & Lớp</th>
                      <th className="p-3.5 text-center font-semibold">Trạng thái duyệt</th>
                      <th className="p-3.5 font-semibold">Đánh giá kết quả</th>
                      <th className="p-3.5 text-right font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 text-xs font-semibold text-slate-700">
                    {displayedMyObservedSlots.map((slot, index) => {
                      const slotDate = new Date(slot.date);
                      const myReg = (slot.registrations || []).find((r: any) => r.teacherId === currentTeacher?.id);
                      const campusDisplay = slot.campusName || slot.teacher?.campus?.campusName || (campuses.find(c => c.id === slot.campusId || c.campusCode === slot.campusId)?.campusName) || "Sky-Line";

                      return (
                        <tr 
                          key={slot.id} 
                          id={`my-observed-slot-${slot.id}`}
                          className={`hover:bg-teal-50/20 transition-all duration-500 ${
                            highlightedSlotId === slot.id ? "bg-amber-100/90 ring-4 ring-amber-400 ring-offset-2 rounded-xl shadow-lg scale-[1.01]" : ""
                          }`}
                        >
                          {/* TT */}
                          <td className="p-3.5 text-center font-black text-slate-400">{index + 1}</td>

                          {/* Cơ sở */}
                          <td className="p-3.5 text-center">
                            <span className="px-2.5 py-1 rounded-xl bg-teal-50 text-teal-800 border border-teal-200/80 text-xs font-black inline-block shadow-2xs">
                              {campusDisplay}
                            </span>
                          </td>

                          {/* Cột Danh mục (Khối Phổ thông, Khối Mầm non, Giáo viên nước ngoài) */}
                          <td className="p-3.5 text-center">
                            {(() => {
                              const cat = getSlotCategoryInfo(slot);
                              const icon = cat.key === "GVNN_ESL" ? "🌐" : (cat.key === "MAM_NON" ? "🍼" : "🏫");
                              return (
                                <span
                                  className={`px-2.5 py-1 rounded-xl text-xs font-black border inline-flex items-center justify-center gap-1 shadow-2xs whitespace-nowrap min-w-[110px] ${cat.badgeClass}`}
                                  title={cat.label}
                                >
                                  <span>{cat.shortCode}</span>
                                </span>
                              );
                            })()}
                          </td>

                          {/* Giáo viên dạy */}
                          <td className="p-3.5">
                            <div>
                              <span className="font-semibold text-slate-900 text-xs tracking-tight block">
                                {slot.teacher?.teacherName || slot.teacherName}
                              </span>
                              <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-medium">
                                {(slot.teacher?.teacherCode || slot.teacherCode) && (
                                  <span className="text-teal-700 font-bold font-mono">
                                    {slot.teacher?.teacherCode || slot.teacherCode}
                                  </span>
                                )}
                                {(slot.teacher?.teacherCode || slot.teacherCode) && <span>•</span>}
                                <span>{slot.teacher?.departmentRel?.name || (departments.find((d: any) => d.id === slot.teacher?.departmentId)?.name) || "TCM"}</span>
                              </div>
                            </div>
                          </td>

                          {/* Môn học & Chủ đề */}
                          <td className="p-3.5">
                            <div className="space-y-1 max-w-[280px]">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-black text-[#003B3A] text-xs leading-snug" title={slot.topic}>
                                  {slot.topic}
                                </p>
                                {isSurpriseSlot(slot) && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-rose-50 text-rose-700 border border-rose-200 rounded shrink-0">
                                    Đột xuất
                                  </span>
                                )}
                                {slot.requestOrigin === "ASSIGNED" && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-semibold bg-teal-50 text-teal-800 border border-teal-200 rounded shrink-0">
                                    Chỉ định
                                  </span>
                                )}
                                {slot.isDoublePeriod && (
                                  <span className="px-1.5 py-0.5 text-[9px] font-black bg-amber-50 text-amber-800 border border-amber-300 rounded shrink-0">
                                    Tiết đôi (x2)
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                                <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-800 border border-teal-200/60 font-bold">
                                  {slot.subjectName}
                                </span>
                                <span className="text-slate-400">•</span>
                                <span className="text-slate-600 font-bold">Lớp {slot.className || "Chưa xếp"}</span>
                              </div>
                            </div>
                          </td>

                          {/* Thời gian & Lớp */}
                          <td className="p-3.5">
                            <div className="space-y-0.5">
                              <p className="font-extrabold text-slate-800 flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span>{slotDate.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</span>
                              </p>
                              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                                <span className="font-bold text-teal-700">
                                  {slot.startTime} • {slot.room ? (/^phòng\b/i.test(slot.room.trim()) ? slot.room.trim() : `Phòng ${slot.room.trim()}`) : "Phòng học"}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Trạng thái duyệt */}
                          <td className="p-3.5 text-center">
                            {myReg?.isApproved ? (
                              <span className="inline-flex items-center justify-center px-3 py-1 text-xs font-semibold rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                                Đã duyệt
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center px-3 py-1 text-xs font-semibold rounded-xl bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
                                Chờ duyệt
                              </span>
                            )}
                          </td>

                          {/* Đánh giá kết quả */}
                          <td className="p-3.5">
                            {myReg?.evaluation ? (
                              <div className="flex flex-col gap-1.5 py-0.5">
                                <div className="flex items-center gap-2 flex-wrap">
                                  {myReg.evaluation.isSupplemental ? (
                                    myReg.evaluation.supplementalStatus === "PENDING" ? (
                                      <span className="px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-300 font-bold text-xs shadow-2xs flex items-center gap-1">
                                        <span>⏳ Chờ GV dạy duyệt</span>
                                      </span>
                                    ) : myReg.evaluation.supplementalStatus === "NEEDS_REVISION" ? (
                                      <span className="px-2.5 py-1 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 font-bold text-xs shadow-2xs flex items-center gap-1" title={myReg.evaluation.supplementalReviewNote || "Yêu cầu chỉnh sửa"}>
                                        <span>⚠️ Yêu cầu sửa</span>
                                      </span>
                                    ) : myReg.evaluation.supplementalStatus === "REJECTED" ? (
                                      <span className="px-2.5 py-1 rounded-xl bg-rose-50 text-rose-800 border border-rose-300 font-bold text-xs shadow-2xs flex items-center gap-1" title={myReg.evaluation.supplementalReviewNote || "Bị từ chối"}>
                                        <span>❌ Bị từ chối</span>
                                      </span>
                                    ) : (
                                      <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold text-xs shadow-2xs">
                                        ✅ Đã duyệt bổ sung {myReg.evaluation.totalScore != null && Number(myReg.evaluation.totalScore) > 0 ? `(${Number(myReg.evaluation.totalScore).toFixed(2).replace(/\.00$/, "")}đ)` : ""}
                                      </span>
                                    )
                                  ) : myReg.evaluation.reEvaluationStatus === "DRAFT" ? (
                                    <span className="px-2.5 py-1 rounded-xl bg-sky-50 text-sky-700 font-semibold text-xs border border-sky-200 shadow-2xs">
                                      Bản nháp
                                    </span>
                                  ) : (
                                    <span className="px-2.5 py-1 rounded-xl bg-emerald-50 text-emerald-700 font-semibold text-xs border border-emerald-200 shadow-2xs">
                                      {myReg.evaluation.overallRating || myReg.evaluation.rating || "Đã đánh giá"} {myReg.evaluation.totalScore != null && Number(myReg.evaluation.totalScore) > 0 ? `(${Number(myReg.evaluation.totalScore).toFixed(2).replace(/\.00$/, "")}đ)` : ""}
                                    </span>
                                  )}

                                  {myReg.evaluation.isSupplemental && myReg.evaluation.supplementalStatus === "NEEDS_REVISION" ? (
                                    <button
                                      type="button"
                                      onClick={() => openEvalModal(myReg, slot, true)}
                                      className="px-3 py-1 bg-gradient-to-r from-amber-600 to-amber-600 hover:from-amber-700 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-xs animate-pulse flex items-center gap-1 cursor-pointer"
                                    >
                                      <span>Sửa phiếu bổ sung</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => openEvalModal(myReg, slot, !!myReg.evaluation.isSupplemental)}
                                      className="px-3 py-1 text-xs font-bold text-teal-800 bg-white hover:bg-teal-50 border border-teal-200 rounded-xl transition-all shadow-2xs cursor-pointer"
                                    >
                                      {myReg.evaluation.reEvaluationStatus === "DRAFT" ? "Tiếp tục đánh giá" : "Xem phiếu"}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => setPrintModalSlot({ slot, registration: myReg })}
                                    className="px-2.5 py-1 text-xs font-bold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-xl transition-all shadow-2xs cursor-pointer flex items-center gap-1"
                                    title="In phiếu đánh giá chuẩn A4"
                                  >
                                    <span>In phiếu</span>
                                  </button>

                                  {myReg.evaluation.reEvaluationStatus === "REQUESTED" && (
                                    <span className="px-2 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black">
                                      ⏳ Chờ duyệt mở lại
                                    </span>
                                  )}
                                  {myReg.evaluation.reEvaluationStatus === "APPROVED" && (
                                    <button
                                      type="button"
                                      onClick={() => openEvalModal(myReg, slot)}
                                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black shadow-xs animate-pulse flex items-center gap-1 cursor-pointer"
                                    >
                                      <span>Đánh giá lại</span>
                                    </button>
                                  )}
                                </div>

                                {/* Thời gian đánh giá: hiển thị thời gian, ngày giờ GV hoàn thành */}
                                {(myReg.evaluation.submittedAt || myReg.evaluation.updatedAt || myReg.evaluation.createdAt) && (
                                  <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    <span>
                                      Thời gian {myReg.evaluation.isSupplemental ? "nộp bổ sung" : "đánh giá"}: <strong className="text-slate-800 font-bold">{formatEvalDateTimeVi(myReg.evaluation.supplementalSubmittedAt || myReg.evaluation.submittedAt || myReg.evaluation.updatedAt || myReg.evaluation.createdAt)}</strong>
                                    </span>
                                  </div>
                                )}
                              </div>
                            ) : myReg?.isApproved ? (
                              (() => {
                                const now = new Date();
                                const slotD = new Date(slot.date);
                                const endOfSlotMonth = new Date(slotD.getFullYear(), slotD.getMonth() + 1, 0, 23, 59, 59, 999);
                                const isWithinMonth = now <= endOfSlotMonth;
                                const hasHappened = slotD <= now;

                                if (!isWithinMonth) {
                                  return (
                                    <div className="flex flex-col gap-1 items-start">
                                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 text-xs font-bold shadow-2xs" title="Tiết dạy đã qua tháng, đã hết hạn đánh giá">
                                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                        <span>Hết hạn đánh giá</span>
                                      </span>
                                      <span className="text-[10px] text-slate-400 italic">
                                        Hết hạn nộp vào cuối tháng {!isNaN(slotD.getTime()) ? `${slotD.getMonth() + 1}/${slotD.getFullYear()}` : ""}
                                      </span>
                                    </div>
                                  );
                                }

                                if (!hasHappened) {
                                  return (
                                    <div className="flex flex-col gap-1 items-start">
                                      <span className="inline-flex items-center justify-center px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold shadow-2xs" title="Chưa đến thời gian diễn ra tiết dạy">
                                        <span>Chưa diễn ra</span>
                                      </span>
                                      <span className="text-[10px] text-slate-400 italic">
                                        Đánh giá sau khi tiết học bắt đầu
                                      </span>
                                    </div>
                                  );
                                }

                                const isPastDate = !isNaN(slotD.getTime()) && new Date(slotD.getFullYear(), slotD.getMonth(), slotD.getDate()) < new Date(now.getFullYear(), now.getMonth(), now.getDate());

                                if (isPastDate && !isAdminUser) {
                                  return (
                                    <div className="flex flex-col gap-1 items-start">
                                      <button
                                        type="button"
                                        onClick={() => openEvalModal(myReg, slot, true)}
                                        className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95 flex items-center gap-1.5"
                                        title="Tiết dạy đã qua ngày. Nhấn để nộp Phiếu dự giờ bổ sung (yêu cầu GV dạy phê duyệt)"
                                      >
                                        <FileText className="w-3.5 h-3.5" />
                                        <span>Nộp bổ sung</span>
                                      </button>
                                      <span className="text-[10px] text-amber-800/80 font-medium">
                                        (Đã qua ngày • Cần GV dạy duyệt)
                                      </span>
                                    </div>
                                  );
                                }

                                return (
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <button
                                      type="button"
                                      onClick={() => openEvalModal(myReg, slot, false)}
                                      className="px-3.5 py-1.5 bg-gradient-to-r from-[#00A19A] to-teal-700 hover:from-teal-700 hover:to-emerald-700 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer hover:scale-105 active:scale-95"
                                    >
                                      <span>Nhập đánh giá</span>
                                    </button>
                                    {isAdminUser && (
                                      <button
                                        type="button"
                                        onClick={() => openEvalModal(myReg, slot, true)}
                                        className="px-3 py-1 bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 rounded-xl text-xs font-bold shadow-2xs transition-all cursor-pointer"
                                        title="Nộp phiếu dự giờ bổ sung (Cần GV dạy duyệt)"
                                      >
                                        <span>Nộp bổ sung</span>
                                      </button>
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <span className="text-xs text-slate-400 italic">Chờ duyệt xong</span>
                            )}
                          </td>

                          {/* Thao tác */}
                          <td className="p-3.5 text-right">
                            {myReg?.evaluation ? (
                              <span className="px-2.5 py-1 text-xs text-emerald-700 font-semibold rounded-lg bg-emerald-50 border border-emerald-200 inline-block">
                                 Hoàn thành
                               </span>
                            ) : myReg?.isApproved ? (
                              <span className="px-2.5 py-1 text-[11px] font-semibold rounded-xl bg-slate-100 text-slate-500 border border-slate-200 inline-block shadow-2xs" title="Tiết dạy đã được duyệt, không thể tự ý hủy">
                                Đã duyệt (Không thể hủy)
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleCancelRegistration(myReg?.id)}
                                className="px-3 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition-all shadow-2xs cursor-pointer"
                              >
                                Hủy đăng ký
                              </button>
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
          )}

        </div>
      )}

      {/* TAB 3: 3. KẾT QUẢ ĐÁNH GIÁ TIẾT DẠY NHẬN ĐƯỢC */}
      {activeMainTab === 'evaluations' && (
        <ReceivedEvaluationsTab
          receivedEvaluations={receivedEvaluations}
          isPreschoolEvaluations={isPreschoolEvaluations}
          openEvalModal={openEvalModal}
          getAvatarGradient={getAvatarGradient}
          RATING_COLORS={RATING_COLORS}
          currentTeacher={currentTeacher}
          setPrintModalSlot={setPrintModalSlot}
          selectedMonth={filterMonth}
          onSelectMonth={handleMonthChange}
        />
      )}

      {/* TAB 4: BÁO CÁO THỐNG KÊ DỰ GIỜ & TIẾT DẠY CỦA GIÁO VIÊN */}
      {activeMainTab === 'teacher_report' && (
        <TeacherObservationReportTab
          currentTeacher={currentTeacher}
          academicYearName={activeAcademicYear?.name || "Năm học hiện tại"}
          personalSlots={personalSlots}
          myTaughtSlots={myTaughtSlots}
          myObservedSlots={myObservedSlots}
          myTaughtCount={myTaughtCount}
          myObservedCount={myObservedCount}
          taughtTarget={taughtTarget}
          obsTarget={obsTarget}
          avgScore={myReceivedEvaluationsStats?.avgScore}
          totalReceivedEvalCount={totalReceivedEvalCount}
          myPendingEvaluationsCount={myPendingEvaluationsCount}
          monthlyStatsList={teacherMonthlyStatsList}
          availableMonths={availableMonths}
          isPreschool={isMamNonTeacher}
        />
      )}

      {/* TAB 5: THEO DÕI TỔNG HỢP TỔ CHUYÊN MÔN (DÀNH CHO TTCM / TBP / ADMIN) */}
      {activeMainTab === 'ttcm_summary' && (isTTCM || isTBP || isAdminUser) && (
        <TTCMDepartmentSummaryTab
          currentTeacher={currentTeacher}
          departments={departments}
          ttcmAllowedDepartments={ttcmAllowedDepartments}
          academicYears={academicYears}
          selectedYearId={filterAcademicYearId}
          openEvalModal={openEvalModal}
          getAvatarGradient={getAvatarGradient}
          RATING_COLORS={RATING_COLORS}
          isMamNonTeacher={isMamNonTeacher}
        />
      )}

      {/* Register Details Modal */}
      {registerDetailSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto" onClick={(e) => { if (e.target === e.currentTarget) setRegisterDetailSlot(null); }}>
          <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 sm:px-6 py-4 sm:py-5 bg-[#003B3A] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-black text-base">Xác nhận Đăng ký Dự giờ</h3>
                <p className="text-white/70 text-xs font-medium mt-0.5">Kiểm tra thông tin tiết dạy trước khi gửi đăng ký</p>
              </div>
              <button 
                onClick={() => setRegisterDetailSlot(null)} 
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5 text-white/80" />
              </button>
            </div>
            
            <div className="p-4 sm:p-6 space-y-4 text-xs font-semibold overflow-y-auto flex-1">
              <div className="bg-teal-50/40 p-4 rounded-2xl border border-teal-100 space-y-1">
                <span className="text-[11px] font-black text-[#00A19A]">Chủ đề bài dạy</span>
                <h4 className="text-sm font-black text-[#003B3A] leading-snug">{registerDetailSlot.topic}</h4>
                <p className="text-xs text-slate-500 font-medium">Môn: {registerDetailSlot.subjectName}</p>
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col">
                  <span className="text-[11px] font-black text-slate-400">Giáo viên dạy</span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5">{registerDetailSlot.teacher?.teacherName}</span>
                </div>
                
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col">
                  <span className="text-[11px] font-black text-slate-400">Lớp & Phòng</span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5">{registerDetailSlot.className || "Lớp"} • Phòng {registerDetailSlot.room || "Phòng học"}</span>
                </div>
                
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col">
                  <span className="text-[11px] font-black text-slate-400">Thời gian</span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5">
                    {registerDetailSlot.startTime || ""} • {registerDetailSlot.date ? (
                      typeof registerDetailSlot.date === "string"
                        ? (registerDetailSlot.date.includes("T") ? new Date(registerDetailSlot.date).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" }) : registerDetailSlot.date)
                        : registerDetailSlot.date instanceof Date
                          ? registerDetailSlot.date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })
                          : ""
                    ) : ""}
                  </span>
                </div>
                
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-col">
                  <span className="text-[11px] font-black text-slate-400">Cơ sở</span>
                  <span className="text-xs font-bold text-slate-800 mt-0.5">{registerDetailSlot.campus?.campusName || registerDetailSlot.campusName || "Sky-Line"}</span>
                </div>
              </div>
            </div>
            
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-150 flex items-center justify-end gap-3 shrink-0">
              <button 
                type="button" 
                onClick={() => setRegisterDetailSlot(null)} 
                className="px-5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl transition-all text-xs cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button 
                type="button" 
                onClick={() => handleRegister(registerDetailSlot.id)} 
                className="px-5 py-2 bg-[#00A19A] hover:bg-[#008B85] text-white font-bold rounded-xl transition-all text-xs shadow-md shadow-teal-800/20 cursor-pointer"
              >
                Xác nhận Đăng ký
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Evaluation Modal (Phiếu đánh giá chuyên môn chuẩn) */}
      {evalModal && (() => {
        const isApprovedForReEval = evalModal.registration.evaluation?.reEvaluationStatus === "APPROVED";
        const isDraft = evalModal.registration.evaluation?.reEvaluationStatus === "DRAFT";
        const isReadOnly = !!evalModal.registration.evaluation && !isApprovedForReEval && !isDraft;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200 overflow-y-auto" onClick={(e) => { if (e.target === e.currentTarget && !evalSubmitting) setEvalModal(null); }}>
            <div className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-100 overflow-hidden flex flex-col max-h-[92vh] sm:max-h-[90vh] my-auto animate-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
              <div className="px-6 py-5 bg-gradient-to-r from-[#003B3A] to-[#007068] text-white flex items-center justify-between shrink-0">
                <div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                        <ClipboardList className="w-5 h-5" />
                        {getSlotCategoryInfo(evalModal.slot).key === "CTHS_WORK"
                          ? "Ghi Nhận Làm Việc Tại Cơ Sở – Tổ CTHS"
                          : getSlotCategoryInfo(evalModal.slot).key === "MAM_NON"
                          ? "Phiếu Đánh Giá Mầm Non (10.00đ)"
                          : getSlotCategoryInfo(evalModal.slot).key === "GVNN_ESL"
                          ? "Phiếu Dự Giờ Tiết Dạy GVNN (4.00đ)"
                          : "Phiếu Đánh Giá Tiết Dạy Phổ Thông (20.00đ)"}
                      </h3>
                      <span className={`px-2 py-0.5 text-[10px] font-black rounded-lg border ${getSlotCategoryInfo(evalModal.slot).badgeClass}`}>
                        {getSlotCategoryInfo(evalModal.slot).shortCode}
                      </span>
                      {isSurpriseSlot(evalModal.slot) && (
                        <span className="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-rose-500/90 text-white border border-rose-300/40 shadow-2xs">
                          ⚡ Dự giờ đột xuất
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-white/80 text-xs mt-0.5 font-medium">
                    {getSlotCategoryInfo(evalModal.slot).key === "CTHS_WORK" ? (
                      <>Nhân sự CTHS: <span className="font-bold text-white">{evalModal.slot.teacher?.teacherName}</span> • Nội dung: <span className="font-bold text-white">{evalModal.slot.topic}</span></>
                    ) : (
                      <>GV Dạy: <span className="font-bold text-white">{evalModal.slot.teacher?.teacherName}</span> • Bài dạy: <span className="font-bold text-white">{evalModal.slot.topic}</span></>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPrintModalSlot({ slot: evalModal.slot, registration: evalModal.registration })}
                    className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white font-bold rounded-xl text-xs transition-all flex items-center gap-1.5 border border-white/20 cursor-pointer shadow-xs"
                  >
                    <span>In phiếu A4</span>
                  </button>
                  <button onClick={() => setEvalModal(null)} className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer">
                    <X className="w-5 h-5 text-white/80" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar text-xs font-semibold">
                {/* Draft Status Alert Banner */}
                {isDraft && (
                  <div className="p-4 bg-sky-50/90 rounded-2xl border border-sky-300 flex items-start gap-3 shadow-xs">
                    <FileText className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-black text-sky-950 tracking-wide">Bản nháp phiếu đánh giá chuyên môn</h5>
                      <p className="text-xs text-sky-800 font-medium mt-0.5">
                        Phiếu đánh giá này hiện đang được lưu dưới dạng <strong>Bản nháp</strong>. Thầy/Cô có thể tiếp tục chấm điểm các tiêu chí, hoàn thiện nhận xét và bấm nút <strong>"Hoàn thành & nộp biên bản"</strong> bên dưới để hoàn tất.
                      </p>
                    </div>
                  </div>
                )}

                {/* Supplemental Evaluation Alert Banner */}
                {isSupplementalEval && (
                  <div className="p-4 bg-gradient-to-r from-amber-50 to-amber-600 rounded-2xl border-2 border-amber-300 flex items-start gap-3 shadow-xs">
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-amber-400 text-amber-950 text-[11px] font-black">
                          Cơ chế bổ sung
                        </span>
                        <h5 className="text-xs font-black text-amber-950 tracking-wide">
                          PHIẾU DỰ GIỜ BỔ SUNG TRONG THÁNG
                        </h5>
                      </div>
                      <p className="text-xs text-amber-900 font-medium leading-relaxed">
                        Phiếu này được nộp bổ sung cho tiết dự giờ trong tháng. Sau khi Thầy/Cô gửi, phiếu sẽ được chuyển tới <strong>Giáo viên giảng dạy ({evalModal.slot.teacher?.teacherName})</strong> để xét duyệt. Chỉ sau khi được duyệt, phiếu mới được ghi nhận chính thức và tính vào thống kê chỉ tiêu.
                      </p>
                      {evalModal.registration.evaluation?.supplementalStatus === "NEEDS_REVISION" && evalModal.registration.evaluation?.supplementalReviewNote && (
                        <div className="mt-2 p-3 bg-white/90 rounded-xl border border-amber-300 text-slate-800 text-xs font-semibold">
                          <span className="text-amber-800 font-black">💬 Ý kiến yêu cầu chỉnh sửa từ GV giảng dạy:</span>
                          <p className="mt-0.5 italic">{evalModal.registration.evaluation.supplementalReviewNote}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Re-evaluation Status Alert Banners */}
                {isApprovedForReEval && (
                  <div className="p-4 bg-emerald-50/90 rounded-2xl border border-emerald-300 flex items-start gap-3 shadow-xs">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-black text-emerald-950 tracking-wide">Phiếu đánh giá đã được Admin phê duyệt mở lại</h5>
                      <p className="text-xs text-emerald-800 font-medium mt-0.5">
                        Thầy/Cô có thể chỉnh sửa lại điểm các tiêu chí, nhận xét và xếp loại. Sau khi chỉnh sửa, vui lòng bấm nút "Cập nhật phiếu đánh giá" bên dưới.
                      </p>
                      {evalModal.registration.evaluation?.reEvaluationNote && (
                        <p className="text-[11px] text-emerald-900 font-bold mt-1.5 bg-white/80 p-2 rounded-xl border border-emerald-200">
                          💬 Ghi chú từ Admin: {evalModal.registration.evaluation.reEvaluationNote}
                        </p>
                      )}
                    </div>
                  </div>
                )}

                {evalModal.registration.evaluation?.reEvaluationStatus === "REQUESTED" && (
                  <div className="p-4 bg-amber-50/90 rounded-2xl border border-amber-300 flex items-start gap-3 shadow-xs">
                    <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-black text-amber-950 tracking-wide">Đang chờ Ban Quản trị / Admin xét duyệt mở lại phiếu</h5>
                      <p className="text-xs text-amber-800 font-medium mt-0.5">
                        Lý do xin mở lại: "{evalModal.registration.evaluation.reEvaluationReason}"
                      </p>
                      <p className="text-[10px] text-amber-600 font-bold mt-1">
                        Thời gian gửi: {evalModal.registration.evaluation.reEvaluationRequestedAt ? new Date(evalModal.registration.evaluation.reEvaluationRequestedAt).toLocaleString("vi-VN") : ""}
                      </p>
                    </div>
                  </div>
                )}

                {evalModal.registration.evaluation?.reEvaluationStatus === "REJECTED" && (
                  <div className="p-4 bg-rose-50/90 rounded-2xl border border-rose-300 flex items-start gap-3 shadow-xs">
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div>
                      <h5 className="text-xs font-black text-rose-950 tracking-wide">Yêu cầu mở lại phiếu chưa được phê duyệt</h5>
                      {evalModal.registration.evaluation?.reEvaluationNote && (
                        <p className="text-xs text-rose-800 font-medium mt-0.5">
                          Lý do từ chối: {evalModal.registration.evaluation.reEvaluationNote}
                        </p>
                      )}
                    </div>
                  </div>
                )}
{/* [PHASE 2] Prominent Local Draft Recovery Banner */}
                {hasEvalDraft && !isReadOnly && !evalModal.registration.evaluation && (
                  <div className="p-4 bg-gradient-to-r from-amber-50 to-amber-600 border-2 border-amber-300/80 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in fade-in slide-in-from-top-2">
                    <div className="flex items-center gap-3 text-xs text-amber-950 font-medium">
                      <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center font-black text-sm shadow-xs shrink-0">
                        ⚡
                      </div>
                      <div>
                        <p className="font-extrabold text-amber-900 text-xs sm:text-sm flex items-center gap-1.5">
                          <span>Phát hiện bản nháp đang lưu trên thiết bị!</span>
                          <span className="px-2 py-0.5 bg-amber-200/80 text-amber-900 rounded-full text-[11px] font-black">Chưa gửi</span>
                        </p>
                        <p className="text-[11px] text-amber-800 mt-0.5">
                          {evalDraftSavedAt ? `Lưu lần cuối lúc: ${evalDraftSavedAt.toLocaleTimeString("vi-VN")} ngày ${evalDraftSavedAt.toLocaleDateString("vi-VN")}` : "Tiến độ chấm điểm trước đó đã được tự động bảo lưu."}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={handleRestoreDraft}
                        className="px-4 py-2 bg-gradient-to-r from-amber-600 to-amber-600 hover:from-amber-700 hover:to-amber-600 text-white rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        <span>Khôi phục bản nháp</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (typeof window !== "undefined" && evalModal) {
                            const draftKey = `skyline_eval_draft_${evalModal.slot.id}_${evalModal.registration.id}`;
                            localStorage.removeItem(draftKey);
                            setHasEvalDraft(false);
                            setEvalDraftSavedAt(null);
                            showToast("Đã xóa bản nháp!", "info");
                          }
                        }}
                        className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl text-xs font-bold transition-all cursor-pointer"
                        title="Hủy bỏ và không sử dụng bản nháp này"
                      >
                        Bỏ qua
                      </button>
                    </div>
                  </div>
                )}

                {/* CTHS Work Log View or Pedagogical Score Summary Box */}
                {getSlotCategoryInfo(evalModal.slot).key === "CTHS_WORK" ? (() => {
                  let cthsData: any = null;
                  try {
                    const raw = evalModal.registration?.evaluation?.generalComment || evalGeneral || "";
                    cthsData = typeof raw === "string" && raw.startsWith("{") ? JSON.parse(raw) : null;
                  } catch (e) {}

                  const workItems = Array.isArray(cthsData?.workItems) ? cthsData.workItems : [];
                  const totalPeriods = cthsData?.totalPeriods || 1;
                  const campusName = cthsData?.campusName || evalModal.slot?.campus?.campusName || evalModal.slot?.campusName || "Cơ sở";
                  const notes = cthsData?.notes || evalGeneral || "";

                  return (
                    <div className="space-y-5">
                      {/* Header Summary */}
                      <div className="p-5 bg-gradient-to-r from-[#003B3A] via-[#005B58] to-[#007068] text-white rounded-2xl shadow-sm space-y-2 border border-teal-700/50">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center">
                              <ClipboardList className="w-5 h-5 text-teal-100" />
                            </div>
                            <div>
                              <h4 className="font-black text-sm tracking-wide">
                                Ghi Nhận Buổi Làm Việc Tại Cơ Sở – Tổ CTHS
                              </h4>
                              <p className="text-xs text-teal-100 font-medium">
                                Khối lượng công việc thực tế tại cơ sở (Không chấm điểm chuyên môn)
                              </p>
                            </div>
                          </div>
                          <span className="px-3 py-1 rounded-xl text-xs font-black bg-teal-400/30 text-teal-100 border border-teal-300/40">
                            {totalPeriods} tiết làm việc
                          </span>
                        </div>
                      </div>

                      {/* Info grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[11px] font-black text-slate-400">Cơ sở làm việc</span>
                          <p className="text-xs font-bold text-slate-800 mt-0.5">{campusName}</p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[11px] font-black text-slate-400">Ngày làm việc</span>
                          <p className="text-xs font-bold text-slate-800 mt-0.5">{new Date(evalModal.slot.date).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })}</p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[11px] font-black text-slate-400">Khung giờ / Tiết</span>
                          <p className="text-xs font-bold text-slate-800 mt-0.5">{evalModal.slot.startTime || evalModal.slot.period || `${totalPeriods} tiết`}</p>
                        </div>
                        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                          <span className="text-[11px] font-black text-slate-400">Địa điểm / Phòng</span>
                          <p className="text-xs font-bold text-slate-800 mt-0.5">{evalModal.slot.room || "Phòng CTHS"}</p>
                        </div>
                      </div>

                      {/* Work items list */}
                      <div className="space-y-3">
                        <h5 className="font-black text-xs text-slate-800 flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-[#00A19A]" />
                          <span>Danh sách các đầu việc đã thực hiện ({workItems.length > 0 ? workItems.length : 1} việc)</span>
                        </h5>

                        <div className="space-y-2">
                          {workItems.length > 0 ? (
                            workItems.map((item: any, idx: number) => (
                              <div key={idx} className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-1.5">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-lg bg-teal-100 text-teal-900 flex items-center justify-center text-xs font-black">
                                      {idx + 1}
                                    </span>
                                    <span className="text-xs font-bold text-slate-800">{item.name || item.taskName}</span>
                                  </div>
                                  <span className={`px-2.5 py-0.5 text-[11px] font-black rounded-lg border ${
                                    item.status === "COMPLETED" || item.status === "Hoàn thành"
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                      : "bg-amber-50 text-amber-700 border-amber-300"
                                  }`}>
                                    {item.status === "COMPLETED" || item.status === "Hoàn thành" ? "✓ Hoàn thành" : "⏳ Đang thực hiện"}
                                  </span>
                                </div>
                                {item.notes && (
                                  <p className="text-xs text-slate-600 pl-8 font-medium italic">
                                    Ghi chú / Kết quả: {item.notes}
                                  </p>
                                )}
                              </div>
                            ))
                          ) : (
                            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
                              {evalModal.slot.topic || "Công tác học sinh tại cơ sở"}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Notes & Suggestions */}
                      {notes && (
                        <div className="p-4 bg-teal-50/50 rounded-xl border border-teal-200 space-y-1">
                          <span className="text-[11px] font-black text-teal-900">Ghi chú & Kiến nghị chung</span>
                          <p className="text-xs text-teal-950 font-medium leading-relaxed">{notes}</p>
                        </div>
                      )}
                    </div>
                  );
                })() : evalModal.slot.level !== "Mầm non" ? (
                  <div className="space-y-6">
                    <div className="flex flex-col gap-3 p-4 bg-teal-50/50 rounded-2xl border border-teal-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="text-xs font-black text-teal-900 tracking-wide">Tổng điểm tự động:</span>
                          <span className="text-base font-black text-teal-950 bg-white px-4 py-1.5 rounded-xl shadow-xs border border-teal-200">
                            {evalK12Scores.reduce((a, b) => a + b, 0).toFixed(2)} / 20.00 điểm
                          </span>
                          <span className="text-xs font-black text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                            Xếp loại: {calculateK12Ranking(evalK12Scores)}
                          </span>
                        </div>
                        {!isReadOnly && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                const maxArr = K12_SECTIONS.flatMap(s => s.requirements.map(r => r.max));
                                setEvalK12Scores(maxArr);
                                setEvalOverall(calculateK12Ranking(maxArr));
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95"
                              title="Chấm điểm tối đa 20/20 cho toàn bộ 11 tiêu chí"
                            >
                              <span>Chấm nhanh Max (20/20)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const zeroArr = Array(11).fill(0);
                                setEvalK12Scores(zeroArr);
                                setEvalOverall(calculateK12Ranking(zeroArr));
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                              title="Đặt lại toàn bộ về 0 điểm"
                            >
                              <span>Đặt lại 0đ</span>
                            </button>
                          </div>
                        )}
                      </div>

                      {/* [PHASE 2] K-12 Mandatory Criteria & Progress Tracker */}
                      <div className="w-full pt-3 border-t border-teal-200/60 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-teal-900">Tiêu chí chuẩn Giỏi (buộc đạt Max):</span>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${(evalK12Scores[0] || 0) >= 1.5 ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-extrabold" : "bg-white text-slate-600 border-slate-200"}`}>
                              {(evalK12Scores[0] || 0) >= 1.5 ? "✓" : "○"} Y1 (1.5đ)
                            </span>
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${(evalK12Scores[2] || 0) >= 2.0 ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-extrabold" : "bg-white text-slate-600 border-slate-200"}`}>
                              {(evalK12Scores[2] || 0) >= 2.0 ? "✓" : "○"} Y3 (2.0đ)
                            </span>
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${(evalK12Scores[5] || 0) >= 2.0 ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-extrabold" : "bg-white text-slate-600 border-slate-200"}`}>
                              {(evalK12Scores[5] || 0) >= 2.0 ? "✓" : "○"} Y6 (2.0đ)
                            </span>
                            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 ${(evalK12Scores[6] || 0) >= 3.0 ? "bg-emerald-100 text-emerald-800 border-emerald-300 font-extrabold" : "bg-white text-slate-600 border-slate-200"}`}>
                              {(evalK12Scores[6] || 0) >= 3.0 ? "✓" : "○"} Y7 (3.0đ)
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 self-start md:self-auto text-teal-800 font-semibold text-[11px]">
                          <span>Tiến độ: <strong>{evalK12Scores.filter(s => s > 0).length}/11</strong> tiêu chí đã chấm</span>
                        </div>
                      </div>
                    </div>

                    {K12_SECTIONS.map((sec, sIdx) => {
                      let reqStartIdx = 0;
                      for (let i = 0; i < sIdx; i++) {
                        reqStartIdx += K12_SECTIONS[i].requirements.length;
                      }

                      return (
                        <div key={sIdx} className="space-y-3">
                          <h4 className="font-black text-xs text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-2">
                            <span className="w-5 h-5 bg-teal-100 text-teal-800 rounded-md flex items-center justify-center text-xs font-black">{sIdx + 1}</span>
                            {sec.name}
                          </h4>
                          <div className="space-y-2.5">
                            {sec.requirements.map((req, rSubIdx) => {
                              const globalIdx = reqStartIdx + rSubIdx;
                              const currentScore = evalK12Scores[globalIdx] !== undefined ? evalK12Scores[globalIdx] : 0;
                              const isMaxReached = currentScore === req.max;
                              const options = [];
                              for (let v = 0; v <= req.max; v += 0.25) {
                                options.push(Math.round(v * 100) / 100);
                              }

                              return (
                                <div
                                  key={req.id}
                                  className={`p-4 rounded-2xl border transition-all ${
                                    isMaxReached
                                      ? "bg-emerald-50/40 border-emerald-200/80 shadow-2xs"
                                      : currentScore > 0
                                        ? "bg-teal-50/30 border-teal-200/70 shadow-2xs"
                                        : "bg-slate-50/70 hover:bg-slate-50 border-slate-200/70"
                                  }`}
                                >
                                  <div className="space-y-1.5 min-w-0">
                                    <div className="flex items-center flex-wrap gap-2">
                                      <span className="px-2.5 py-0.5 text-[11px] font-black bg-slate-200 text-slate-700 rounded-md">{req.label}</span>
                                      <span className="text-[11px] font-bold text-slate-400">(Tối đa: {req.max}đ)</span>
                                      {req.mandatoryText && (
                                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md border ${
                                          isMaxReached
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                                            : "bg-amber-50 text-amber-700 border-amber-300"
                                        }`}>
                                          <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                                          {req.mandatoryText}
                                          {isMaxReached && (
                                            <span className="ml-0.5 font-black text-emerald-600">✓ Đạt Max</span>
                                          )}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-medium">{req.text}</p>
                                  </div>

                                  {/* Interactive scoring section: Badge + Quick Pills + Dropdown */}
                                  <div className="mt-3.5 pt-3 border-t border-slate-200/60 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-black text-slate-500 tracking-wide">Điểm:</span>
                                      <div
                                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black border shadow-2xs transition-all ${
                                          isMaxReached
                                            ? "bg-emerald-600 text-white border-emerald-700 shadow-emerald-100"
                                            : currentScore > 0
                                              ? "bg-teal-600 text-white border-teal-700 shadow-teal-100"
                                              : "bg-slate-200 text-slate-700 border-slate-300"
                                        }`}
                                      >
                                        <span>{currentScore.toFixed(2)}đ</span>
                                        <span className="text-[10px] opacity-80">/ {req.max}đ</span>
                                        {isMaxReached && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                      </div>
                                      {isMaxReached ? (
                                        <span className="text-[10px] font-black text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-lg border border-emerald-200">
                                          ✓ Tối đa 100%
                                        </span>
                                      ) : currentScore > 0 ? (
                                        <span className="text-[10px] font-bold text-teal-700 bg-teal-100/80 px-2 py-0.5 rounded-lg border border-teal-200">
                                          Đạt {Math.round((currentScore / req.max) * 100)}%
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                                          Chưa chấm
                                        </span>
                                      )}
                                    </div>

                                    {/* Score Pills & Dropdown */}
                                    <div className="flex items-center flex-wrap gap-1.5 justify-start md:justify-end">
                                      {!isReadOnly && (
                                        <div className="flex items-center flex-wrap gap-1">
                                          {options.map((o) => {
                                            const isSelected = currentScore === o;
                                            const isMax = o === req.max;
                                            return (
                                              <button
                                                key={o}
                                                type="button"
                                                onClick={() => {
                                                  const nextScores = [...evalK12Scores];
                                                  nextScores[globalIdx] = o;
                                                  setEvalK12Scores(nextScores);
                                                  const nextRank = calculateK12Ranking(nextScores);
                                                  setEvalOverall(nextRank);
                                                }}
                                                className={`px-2.5 py-1 text-xs font-bold rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                                                  isSelected
                                                    ? isMax
                                                      ? "bg-emerald-600 text-white border-emerald-700 shadow-xs ring-2 ring-emerald-300/70 scale-105 font-black"
                                                      : "bg-teal-600 text-white border-teal-700 shadow-xs ring-2 ring-teal-300/70 scale-105 font-black"
                                                    : isMax
                                                      ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 font-bold"
                                                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                                                }`}
                                                title={`Chọn ${o.toFixed(2)} điểm`}
                                              >
                                                {isMax ? `★ ${o}` : o}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}

                                      <select
                                        value={evalK12Scores[globalIdx]}
                                        onChange={(e) => {
                                          const nextScores = [...evalK12Scores];
                                          nextScores[globalIdx] = parseFloat(e.target.value);
                                          setEvalK12Scores(nextScores);
                                          const nextRank = calculateK12Ranking(nextScores);
                                          setEvalOverall(nextRank);
                                        }}
                                        disabled={isReadOnly}
                                        className={`rounded-xl border px-2 py-1 text-xs font-black outline-none shadow-2xs transition-all w-20 ${
                                          isReadOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                                        } ${
                                          isMaxReached
                                            ? "border-emerald-300 bg-emerald-50/70 text-emerald-800 focus:ring-2 focus:ring-emerald-500"
                                            : currentScore > 0
                                              ? "border-teal-300 bg-teal-50/70 text-teal-800 focus:ring-2 focus:ring-teal-500"
                                              : "border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-slate-400"
                                        }`}
                                        title="Hoặc chọn điểm từ danh sách"
                                      >
                                        {options.map((o) => (
                                          <option key={o} value={o}>
                                            {o.toFixed(2)}đ
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-amber-50/50 rounded-2xl border border-amber-100">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <span className="text-xs font-black text-amber-900 tracking-wide">Tổng điểm tự động:</span>
                        <span className="text-base font-black text-amber-950 bg-white px-4 py-1.5 rounded-xl shadow-xs border border-amber-200">
                          {evalCriteria.reduce((a, b) => a + b, 0).toFixed(2)} / 10.00 điểm
                        </span>
                        <span className="text-xs font-black text-amber-800 bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200">
                          Xếp loại: {calculateMamNonRanking(evalCriteria)}
                        </span>
                      </div>
                      {!isReadOnly && (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              const maxArr = MAMNON_SECTIONS.flatMap(s => s.requirements.map(r => r.max));
                              setEvalCriteria(maxArr);
                              setEvalOverall(calculateMamNonRanking(maxArr));
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-600 text-white hover:bg-amber-700 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95"
                            title="Chấm điểm tối đa 10/10 cho toàn bộ các tiêu chí Mầm non"
                          >
                            <span>Chấm nhanh Max (10/10)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const zeroArr = Array(18).fill(0);
                              setEvalCriteria(zeroArr);
                              setEvalOverall(calculateMamNonRanking(zeroArr));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200 text-xs font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                            title="Đặt lại toàn bộ về 0 điểm"
                          >
                            <span>Đặt lại 0đ</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {MAMNON_SECTIONS.map((sec, sIdx) => {
                      let reqStartIdx = 0;
                      for (let i = 0; i < sIdx; i++) {
                        reqStartIdx += MAMNON_SECTIONS[i].requirements.length;
                      }

                      return (
                        <div key={sIdx} className="space-y-3">
                          <h4 className="font-black text-xs text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-2">
                            <span className="w-5 h-5 bg-amber-100 text-amber-800 rounded-md flex items-center justify-center text-xs font-black">{sIdx + 1}</span>
                            {sec.name}
                          </h4>
                          <div className="space-y-2.5">
                            {sec.requirements.map((req, rSubIdx) => {
                              const globalIdx = reqStartIdx + rSubIdx;
                              const currentScore = evalCriteria[globalIdx] !== undefined ? evalCriteria[globalIdx] : 0;
                              const isMaxReached = currentScore === req.max;
                              const options = [];
                              for (let v = 0; v <= req.max; v += 0.25) {
                                options.push(Math.round(v * 100) / 100);
                              }

                              return (
                                <div
                                  key={req.id}
                                  className={`p-4 rounded-2xl border transition-all ${
                                    isMaxReached
                                      ? "bg-emerald-50/40 border-emerald-200/80 shadow-2xs"
                                      : currentScore > 0
                                        ? "bg-amber-50/30 border-amber-200/70 shadow-2xs"
                                        : "bg-slate-50/70 hover:bg-slate-50 border-slate-200/70"
                                  }`}
                                >
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="px-2.5 py-0.5 text-[11px] font-black bg-slate-200 text-slate-700 rounded-md">{req.label}</span>
                                      <span className="text-[11px] font-bold text-slate-400">(Tối đa: {req.max}đ)</span>
                                      {isMaxReached && (
                                        <span className="px-2 py-0.5 text-[10px] font-bold rounded-md border bg-emerald-50 text-emerald-700 border-emerald-300">
                                          ✓ Đạt Max
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-slate-600 leading-relaxed font-medium">{req.text}</p>
                                  </div>

                                  {/* Interactive scoring section: Badge + Quick Pills + Dropdown */}
                                  <div className="mt-3.5 pt-3 border-t border-slate-200/60 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="text-xs font-black text-slate-500 tracking-wide">Điểm:</span>
                                      <div
                                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-black border shadow-2xs transition-all ${
                                          isMaxReached
                                            ? "bg-emerald-600 text-white border-emerald-700 shadow-emerald-100"
                                            : currentScore > 0
                                              ? "bg-amber-600 text-white border-amber-700 shadow-amber-100"
                                              : "bg-slate-200 text-slate-700 border-slate-300"
                                        }`}
                                      >
                                        <span>{currentScore.toFixed(2)}đ</span>
                                        <span className="text-[10px] opacity-80">/ {req.max}đ</span>
                                        {isMaxReached && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                      </div>
                                      {isMaxReached ? (
                                        <span className="text-[10px] font-black text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded-lg border border-emerald-200">
                                          ✓ Tối đa 100%
                                        </span>
                                      ) : currentScore > 0 ? (
                                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100/80 px-2 py-0.5 rounded-lg border border-amber-200">
                                          Đạt {Math.round((currentScore / req.max) * 100)}%
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200">
                                          Chưa chấm
                                        </span>
                                      )}
                                    </div>

                                    {/* Score Pills & Dropdown */}
                                    <div className="flex items-center flex-wrap gap-1.5 justify-start md:justify-end">
                                      {!isReadOnly && (
                                        <div className="flex items-center flex-wrap gap-1">
                                          {options.map((o) => {
                                            const isSelected = currentScore === o;
                                            const isMax = o === req.max;
                                            return (
                                              <button
                                                key={o}
                                                type="button"
                                                onClick={() => {
                                                  const nextCriteria = [...evalCriteria];
                                                  nextCriteria[globalIdx] = o;
                                                  setEvalCriteria(nextCriteria);
                                                  const nextRank = calculateMamNonRanking(nextCriteria);
                                                  setEvalOverall(nextRank);
                                                }}
                                                className={`px-2.5 py-1 text-xs font-bold rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                                                  isSelected
                                                    ? isMax
                                                      ? "bg-emerald-600 text-white border-emerald-700 shadow-xs ring-2 ring-emerald-300/70 scale-105 font-black"
                                                      : "bg-amber-600 text-white border-amber-700 shadow-xs ring-2 ring-amber-300/70 scale-105 font-black"
                                                    : isMax
                                                      ? "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100 font-bold"
                                                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300"
                                                }`}
                                                title={`Chọn ${o.toFixed(2)} điểm`}
                                              >
                                                {isMax ? `★ ${o}` : o}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      )}

                                      <select
                                        value={evalCriteria[globalIdx]}
                                        onChange={(e) => {
                                          const nextCriteria = [...evalCriteria];
                                          nextCriteria[globalIdx] = parseFloat(e.target.value);
                                          setEvalCriteria(nextCriteria);
                                          const nextRank = calculateMamNonRanking(nextCriteria);
                                          setEvalOverall(nextRank);
                                        }}
                                        disabled={isReadOnly}
                                        className={`rounded-xl border px-2 py-1 text-xs font-black outline-none shadow-2xs transition-all w-20 ${
                                          isReadOnly ? "opacity-75 cursor-not-allowed" : "cursor-pointer"
                                        } ${
                                          isMaxReached
                                            ? "border-emerald-300 bg-emerald-50/70 text-emerald-800 focus:ring-2 focus:ring-emerald-500"
                                            : currentScore > 0
                                              ? "border-amber-300 bg-amber-50/70 text-amber-800 focus:ring-2 focus:ring-amber-500"
                                              : "border-slate-200 bg-white text-slate-800 focus:ring-2 focus:ring-slate-400"
                                        }`}
                                        title="Hoặc chọn điểm từ danh sách"
                                      >
                                        {options.map((o) => (
                                          <option key={o} value={o}>
                                            {o.toFixed(2)}đ
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Quick Comment Presets & Auto Draft Bar */}
                {!isReadOnly && (
                  <QuickCommentPresets
                    isPreschool={evalModal.slot.level === "Mầm non"}
                    evalK12Scores={evalK12Scores}
                    evalCriteria={evalCriteria}
                    onAutoFillFeedback={(s, i) => {
                      setEvalStrengths(s);
                      setEvalImprovements(i);
                      handleSaveLocalDraft();
                    }}
                    onAddStrength={(text) => {
                      setEvalStrengths(prev => prev ? `${prev}\n• ${text}` : `• ${text}`);
                      handleSaveLocalDraft();
                    }}
                    onAddImprovement={(text) => {
                      setEvalImprovements(prev => prev ? `${prev}\n• ${text}` : `• ${text}`);
                      handleSaveLocalDraft();
                    }}
                    draftSavedAt={evalDraftSavedAt}
                    hasDraft={hasEvalDraft}
                    onRestoreDraft={handleRestoreDraft}
                  />
                )}

                {/* Qualitative Feedback */}
                <div className="space-y-4 pt-2">
                  <h4 className="font-black text-xs text-slate-800">Nhận xét & Góp ý chuyên môn</h4>
                  
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-bold text-slate-600">Ưu điểm nổi bật của tiết dạy</label>
                    <textarea
                      placeholder="Những điểm mạnh, sáng tạo trong phương pháp và tổ chức hoạt động..."
                      rows={2}
                      value={evalStrengths}
                      onChange={e => setEvalStrengths(e.target.value)}
                      disabled={isReadOnly}
                      className="w-full text-xs font-medium p-3 rounded-xl border border-slate-200 focus:ring-2 focus:ring-teal-500 outline-none resize-none disabled:opacity-75 disabled:bg-slate-100"
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] font-black text-amber-900 flex items-center gap-1">
                      <span>Góp ý cải thiện / phát triển</span>
                      <span className="text-rose-600 text-xs font-black">* (Bắt buộc)</span>
                    </label>
                    <textarea
                      placeholder="Các gợi ý phương pháp, phân bổ thời gian hoặc tổ chức hoạt động tốt hơn..."
                      rows={2}
                      value={evalImprovements}
                      onChange={e => setEvalImprovements(e.target.value)}
                      disabled={isReadOnly}
                      className={`w-full text-xs font-medium p-3 rounded-xl border focus:ring-2 outline-none resize-none disabled:opacity-75 disabled:bg-slate-100 ${
                        !evalImprovements.trim() && !isReadOnly ? "border-amber-300 focus:ring-amber-500" : "border-slate-200 focus:ring-teal-500"
                      }`}
                    />
                  </div>
                </div>

                {/* Overall Rating & Automatic Reason in EvalModal */}
                {(() => {
                  const isMN = evalModal.slot.level === "Mầm non";
                  const rankInfo = isMN 
                    ? getMamNonRankingDetails(evalCriteria)
                    : getK12RankingDetails(evalK12Scores);
                  const currentRank = evalOverall || rankInfo.rating;

                  return (
                    <div className="flex flex-col gap-4 p-5 bg-gradient-to-b from-slate-50 to-white rounded-2xl border border-slate-200/90 shadow-xs">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-150">
                        <div>
                          <label className="text-xs font-black text-slate-800 tracking-wide flex items-center gap-2">
                            <Award className="w-4 h-4 text-amber-500" />
                            Xếp loại tiết dạy tổng thể
                          </label>
                          <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                            Tự động xác định theo quy chuẩn đánh giá Sky-Line
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[11px] font-bold text-slate-500">Kết quả:</span>
                          <span className={`px-3.5 py-1 text-xs font-black uppercase rounded-xl border shadow-2xs ${
                            currentRank === "Giỏi" || currentRank === "Tốt"
                              ? "bg-emerald-50 text-emerald-700 border-emerald-300"
                              : currentRank === "Khá"
                              ? "bg-sky-50 text-sky-700 border-sky-300"
                              : currentRank === "Trung bình" || currentRank === "Đạt"
                              ? "bg-amber-50 text-amber-700 border-amber-300"
                              : currentRank === "Chưa xếp loại"
                              ? "bg-slate-100 text-slate-700 border-slate-300"
                              : "bg-rose-50 text-rose-700 border-rose-300"
                          }`}>
                            {currentRank || "Chưa xếp loại"}
                          </span>
                        </div>
                      </div>

                      {/* Reason Callout Box */}
                      <div className={`p-4 rounded-xl border flex items-start gap-3 ${
                        rankInfo.color === "emerald"
                          ? "bg-emerald-50/80 border-emerald-200/80 text-emerald-950"
                          : rankInfo.color === "sky"
                          ? "bg-sky-50/80 border-sky-200/80 text-sky-950"
                          : rankInfo.color === "amber"
                          ? "bg-amber-50/80 border-amber-200/80 text-amber-950"
                          : rankInfo.color === "slate"
                          ? "bg-slate-50/90 border-slate-200 text-slate-700"
                          : "bg-rose-50/80 border-rose-200/80 text-rose-950"
                      }`}>
                        <Info className="w-4 h-4 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <h6 className="text-[11px] font-black">
                            Lý do xếp loại:
                          </h6>
                          <p className="text-xs font-medium leading-relaxed">
                            {rankInfo.reason}
                          </p>
                        </div>
                      </div>

                      {/* Evaluation History & Timestamp Info */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 bg-slate-50 rounded-xl border border-slate-200/90 text-xs text-slate-600 font-medium">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#00A19A] shrink-0" />
                          <span>
                            {evalModal.registration.evaluation?.submittedAt ? (
                              <>
                                Thời gian nộp đánh giá:{" "}
                                <strong className="text-slate-900 font-bold">
                                  {new Date(evalModal.registration.evaluation.submittedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} • {new Date(evalModal.registration.evaluation.submittedAt).toLocaleDateString("vi-VN")}
                                </strong>
                              </>
                            ) : (
                              <>
                                Thời gian thực hiện:{" "}
                                <strong className="text-slate-900 font-bold">
                                  {evalModal.slot?.date ? new Date(evalModal.slot.date).toLocaleDateString("vi-VN") : new Date().toLocaleDateString("vi-VN")} ({evalModal.slot.startTime || "Tiết dạy"})
                                </strong>{" "}
                                <span className="text-amber-600 font-semibold">(Đang nhập đánh giá)</span>
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <User className="w-4 h-4 text-slate-500 shrink-0" />
                          <span>
                            Người đánh giá:{" "}
                            <strong className="text-slate-900 font-bold">
                              {evalModal.registration.teacher?.teacherName || currentTeacher?.teacherName}
                            </strong>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
                {!isReadOnly && isSupplementalEval && (
                  <div className="space-y-4 mt-4">
                    <div className="p-4 bg-amber-50/70 border border-amber-300 rounded-2xl space-y-1.5 shadow-2xs">
                      <label className="block text-xs font-black text-amber-950 tracking-wide">
                        * Lý do nộp phiếu dự giờ bổ sung (Bắt buộc)
                      </label>
                      <p className="text-[11px] text-amber-800 font-medium">
                        Vui lòng nêu rõ lý do chưa nộp kịp thời trong buổi dự giờ:
                      </p>
                      <textarea
                        rows={3}
                        value={supplementalReasonText}
                        onChange={(e) => setSupplementalReasonText(e.target.value)}
                        placeholder="Ví dụ: Trùng lịch họp hội đồng / tham gia bồi dưỡng chuyên môn đột xuất nên bổ sung phiếu trước khi kết thúc tháng..."
                        className="w-full p-3 bg-white rounded-xl border border-amber-300 text-xs font-medium focus:ring-2 focus:ring-amber-500 outline-none resize-none"
                      />
                    </div>

                    <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-3.5 flex items-center gap-3 text-amber-950">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 flex items-center justify-center shrink-0 text-amber-700">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div className="text-xs">
                        <p className="font-bold text-amber-900">⏳ Quy trình xét duyệt phiếu bổ sung</p>
                        <p className="text-[11px] text-amber-800 font-medium">
                          Sau khi nộp, phiếu sẽ được chuyển tới <strong>Giáo viên giảng dạy</strong> để xét duyệt. Chỉ sau khi được duyệt, phiếu mới được ghi nhận chính thức và hệ thống sẽ <strong>tự động gửi email kết quả cho GV dạy</strong>.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {!isReadOnly && !isSupplementalEval && (
                  <div className="bg-teal-50 border border-teal-200/80 rounded-2xl p-3.5 flex items-center gap-3 text-teal-950 mt-4">
                    <div className="w-8 h-8 rounded-xl bg-teal-100 flex items-center justify-center shrink-0 text-teal-700">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="text-xs">
                      <p className="font-bold text-teal-900">📧 Tự động gửi Email kết quả đánh giá</p>
                      <p className="text-[11px] text-teal-700 font-medium">Khi Thầy/Cô bấm <strong>"Lưu và hoàn thành biên bản"</strong>, hệ thống sẽ tự động gửi Email thông báo kết quả đánh giá chi tiết tới Giáo viên dạy và gửi bản sao về hòm thư của Thầy/Cô.</p>
                    </div>
                  </div>
                )}

                {/* Two-way Feedback & Acknowledgment Section */}
                {evalModal.registration.evaluation && !isDraft && (() => {
                  const isHostTeacher = 
                    evalModal.slot.teacherId === currentTeacher?.id || 
                    evalModal.slot.teacher?.id === currentTeacher?.id ||
                    (evalModal.slot.teacher?.teacherCode && currentTeacher?.teacherCode && evalModal.slot.teacher.teacherCode === currentTeacher.teacherCode) ||
                    (evalModal.slot.teacher?.email && currentTeacher?.email && evalModal.slot.teacher.email.toLowerCase() === currentTeacher.email.toLowerCase());

                  return (
                    <div className="mt-4 p-5 rounded-2xl border border-slate-200/90 transition-all bg-gradient-to-b from-slate-50/80 to-white shadow-xs">
                      {/* Header */}
                      <div className="flex items-center justify-between pb-3 border-b border-slate-150 gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="w-6 h-6 rounded-lg bg-teal-600 text-white flex items-center justify-center text-xs font-black">💬</span>
                          <h4 className="text-xs font-black text-slate-800">
                            Phản hồi 2 chiều & Kế hoạch khắc phục của Giáo viên dạy
                          </h4>
                        </div>
                        {evalModal.registration.evaluation.teacherAcknowledgedAt ? (
                          <span className="px-3 py-1 text-[11px] font-black rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-300 flex items-center gap-1.5 shadow-2xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            Đã tiếp thu góp ý ({new Date(evalModal.registration.evaluation.teacherAcknowledgedAt).toLocaleDateString("vi-VN")})
                          </span>
                        ) : (
                          <span className="px-3 py-1 text-[11px] font-black rounded-xl bg-amber-50 text-amber-800 border border-amber-300 flex items-center gap-1.5 shadow-2xs">
                            <Clock className="w-3.5 h-3.5 text-amber-600" />
                            Chưa xác nhận tiếp thu
                          </span>
                        )}
                      </div>

                      {/* Content for Host Teacher (Giáo viên dạy) */}
                      {isHostTeacher ? (
                        <div className="space-y-3 pt-3">
                          {!evalModal.registration.evaluation.teacherAcknowledgedAt ? (
                            <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 text-amber-950 text-xs">
                              <p className="font-bold flex items-center gap-1.5">
                                <Info className="w-4 h-4 text-amber-600 shrink-0" />
                                Xác nhận đã đọc biên bản & Tiếp thu ý kiến chuyên môn
                              </p>
                              <p className="text-[11px] text-amber-900 mt-1 leading-relaxed">
                                Thầy/Cô vui lòng nhập ngắn gọn kế hoạch khắc phục điểm tồn tại (nếu có) hoặc ý kiến trao đổi và bấm <strong>"Xác nhận đã tiếp thu góp ý"</strong> để hoàn tất quy trình phản hồi 2 chiều.
                              </p>
                            </div>
                          ) : (
                            <div className="bg-emerald-50/70 p-3.5 rounded-xl border border-emerald-200 text-emerald-950 text-xs">
                              <p className="font-bold flex items-center gap-1.5 text-emerald-900">
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                Thầy/Cô đã xác nhận tiếp thu góp ý của tiết dạy này
                              </p>
                              <p className="text-[11px] text-emerald-800 mt-0.5">
                                Thời gian xác nhận: {new Date(evalModal.registration.evaluation.teacherAcknowledgedAt).toLocaleString("vi-VN")}
                              </p>
                            </div>
                          )}

                          <div className="flex flex-col gap-1.5">
                            <label className="text-[11px] font-bold text-slate-700">
                              Kế hoạch khắc phục / Ý kiến phản hồi của Thầy/Cô:
                            </label>
                            <textarea
                              rows={3}
                              value={teacherFeedbackText}
                              onChange={(e) => setTeacherFeedbackText(e.target.value)}
                              placeholder="Nhập kế hoạch điều chỉnh phương pháp, quản lý thời gian hoặc ý kiến chuyên môn phản hồi lại người dự giờ..."
                              className="w-full text-xs font-medium p-3 rounded-xl border border-slate-300 focus:ring-2 focus:ring-teal-500 outline-none resize-none bg-white text-slate-800"
                            />
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              disabled={teacherFeedbackSubmitting}
                              onClick={handleAcknowledgeAndFeedback}
                              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-black rounded-xl text-xs shadow-md shadow-emerald-900/20 transition-all cursor-pointer flex items-center gap-2 disabled:opacity-60 hover:scale-105 active:scale-95"
                            >
                              {teacherFeedbackSubmitting ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>Đang cập nhật trạng thái...</span>
                                </>
                              ) : evalModal.registration.evaluation.teacherAcknowledgedAt ? (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                                  <span>Cập nhật phản hồi</span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                                  <span>Xác nhận Đã Tiếp Thu Góp Ý & Gửi Phản Hồi</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        /* Content for Observer / TTCM / Ban DHCM / Admin */
                        <div className="pt-3 text-xs">
                          {evalModal.registration.evaluation.teacherAcknowledgedAt ? (
                            <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200 text-slate-800 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] font-bold text-emerald-900">
                                <span>Phản hồi từ Giáo viên dạy ({evalModal.slot.teacher?.teacherName}):</span>
                                <span className="text-slate-500 font-medium">
                                  {new Date(evalModal.registration.evaluation.teacherAcknowledgedAt).toLocaleString("vi-VN")}
                                </span>
                              </div>
                              <p className="text-xs text-slate-700 font-medium leading-relaxed italic bg-white p-2.5 rounded-lg border border-emerald-100 whitespace-pre-line">
                                "{evalModal.registration.evaluation.teacherFeedback || "Đã tiếp thu toàn bộ góp ý chuyên môn."}"
                              </p>
                            </div>
                          ) : (
                            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-500 text-xs italic flex items-center gap-2">
                              <Clock className="w-4 h-4 text-slate-400" />
                              <span>Giáo viên dạy chưa gửi phản hồi xác nhận tiếp thu biên bản này.</span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-150 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 flex-wrap">
                  {evalDraftSavedAt && !isReadOnly && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-xl shadow-2xs animate-in fade-in">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                      Đã tự lưu nháp ({evalDraftSavedAt.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })})
                    </span>
                  )}
                  {isReadOnly && !isDraft && evalModal.registration.teacherId === currentTeacher?.id && (
                    <>
                      {evalModal.registration.evaluation?.reEvaluationStatus === "REQUESTED" ? (
                        <span className="px-3 py-1.5 bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-black inline-flex items-center gap-1.5">
                          ⏳ Đang chờ BGH/Admin xét duyệt
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReEvalModal(evalModal);
                            setReEvalReason("");
                            setReEvalError(null);
                          }}
                          className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-600 text-white font-black rounded-xl text-xs shadow-sm flex items-center gap-1.5 transition-all cursor-pointer"
                        >
                          <span>Yêu cầu đánh giá lại</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setEvalModal(null)}
                    className="px-5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold rounded-xl transition-all text-xs cursor-pointer"
                  >
                    Đóng
                  </button>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={handleSubmitEval}
                      disabled={evalSubmitting}
                      className={`px-6 py-2.5 disabled:bg-slate-200 disabled:text-slate-400 text-white font-extrabold rounded-xl transition-all shadow-md text-xs cursor-pointer flex items-center gap-2 ${
                        isSupplementalEval
                          ? "bg-gradient-to-r from-amber-600 to-amber-600 hover:from-amber-700 hover:to-amber-600 shadow-amber-600/30"
                          : "bg-gradient-to-r from-[#00A19A] to-[#006059] hover:from-[#007068] hover:to-[#004f4a]"
                      }`}
                    >
                      {evalSubmitting
                        ? "Đang lưu..."
                        : isSupplementalEval
                        ? (evalModal.registration.evaluation?.supplementalStatus === "NEEDS_REVISION"
                            ? "Cập nhật & Gửi lại phiếu bổ sung"
                            : "Gửi phiếu dự giờ bổ sung (Chờ GV dạy duyệt)")
                        : isApprovedForReEval
                        ? "Lưu & Cập nhật biên bản"
                        : isDraft
                        ? "Hoàn thành & nộp biên bản"
                        : "Lưu và hoàn thành biên bản"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ======================================================== */}
      {/* TAB 5: XÉT DUYỆT ĐÁNH GIÁ LẠI (SKY-LINE ACADEMIC LEDGER) */}
      {/* ======================================================== */}
      {activeMainTab === "re_evaluations" && isAdminUser && (() => {
        const totalCount = allReEvalRequests.length;
        const approvedCount = allReEvalRequests.filter(r => r.evaluation.reEvaluationStatus === "APPROVED").length;
        const completedCount = allReEvalRequests.filter(r => r.evaluation.reEvaluationStatus === "COMPLETED").length;
        const rejectedCount = allReEvalRequests.filter(r => r.evaluation.reEvaluationStatus === "REJECTED").length;

        const ledgerItems: {
          id: "ALL" | "REQUESTED" | "APPROVED" | "COMPLETED" | "REJECTED";
          label: string;
          count: number;
          dotColor: string;
          activeRing: string;
          valueColor: string;
        }[] = [
          {
            id: "ALL",
            label: "Tất cả yêu cầu",
            count: totalCount,
            dotColor: "bg-[#003B3A]",
            activeRing: "bg-[#F0FDFA]/70 border-b-2 border-b-[#003B3A]",
            valueColor: "text-[#003B3A]"
          },
          {
            id: "REQUESTED",
            label: "Chờ xét duyệt",
            count: pendingReEvalCount,
            dotColor: "bg-[#D97706]",
            activeRing: "bg-amber-50/70 border-b-2 border-b-[#D97706]",
            valueColor: pendingReEvalCount > 0 ? "text-[#D97706]" : "text-slate-700"
          },
          {
            id: "APPROVED",
            label: "Đã phê duyệt",
            count: approvedCount,
            dotColor: "bg-[#059669]",
            activeRing: "bg-emerald-50/70 border-b-2 border-b-[#059669]",
            valueColor: "text-[#059669]"
          },
          {
            id: "COMPLETED",
            label: "Đã nộp lại",
            count: completedCount,
            dotColor: "bg-[#00A19A]",
            activeRing: "bg-[#F0FDFA]/80 border-b-2 border-b-[#00A19A]",
            valueColor: "text-[#00736E]"
          },
          {
            id: "REJECTED",
            label: "Đã từ chối",
            count: rejectedCount,
            dotColor: "bg-[#E11D48]",
            activeRing: "bg-rose-50/70 border-b-2 border-b-[#E11D48]",
            valueColor: rejectedCount > 0 ? "text-[#E11D48]" : "text-slate-700"
          }
        ];

        const getRatingBadgeClass = (rating?: string | null) => {
          const r = (rating || "").toLowerCase();
          if (r.includes("giỏi") || r.includes("tốt")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
          if (r.includes("khá")) return "bg-sky-50 text-sky-700 border-sky-200";
          if (r.includes("trung bình") || r.includes("đạt")) return "bg-amber-50 text-amber-700 border-amber-200";
          if (r.includes("không")) return "bg-rose-50 text-rose-700 border-rose-200";
          return "bg-slate-100 text-slate-600 border-slate-200";
        };

        return (
          <div className="w-full space-y-4">
            {/* Unified Academic Ledger Header + Interactive KPI Strip + Search */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              {/* Top Masthead */}
              <div className="px-5 py-4 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-1 h-9 rounded-full bg-[#003B3A] shrink-0" />
                  <div>
                    <h3 className="text-sm font-bold text-[#003B3A] flex items-center gap-2">
                      <span>Danh sách yêu cầu mở lại phiếu đánh giá</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tiếp nhận đề xuất từ GVBM, phê duyệt mở khóa phiếu và tự động gửi Email thông báo.
                    </p>
                  </div>
                </div>

                {/* Search Box inline on right for desktop */}
                <div className="relative w-full sm:w-80 lg:w-96 shrink-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Tìm GVBM, GV dạy, môn, lớp, tên bài dạy..."
                    value={reEvalSearchQuery}
                    onChange={(e) => setReEvalSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-8 py-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 outline-none transition-all"
                  />
                  {reEvalSearchQuery && (
                    <button
                      type="button"
                      onClick={() => setReEvalSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                      title="Xóa tìm kiếm"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Unified Clickable Ledger Strip (5 states, tabular-nums, acts as both KPI summary & filter) */}
              <div className="grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E8F0] bg-white tabular-nums">
                {ledgerItems.map((item) => {
                  const isActive = reEvalFilterStatus === item.id;
                  const pct = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setReEvalFilterStatus(item.id)}
                      className={`px-4 py-3 text-left transition-colors cursor-pointer group ${
                        isActive
                          ? item.activeRing
                          : "hover:bg-[#F8FAFC] border-b-2 border-b-transparent"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 group-hover:text-slate-700">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${item.dotColor}`} />
                          <span>{item.label}</span>
                        </span>
                        {item.id !== "ALL" && totalCount > 0 && (
                          <span className="text-[10px] font-medium text-slate-400">{pct}%</span>
                        )}
                      </div>
                      <div className={`text-xl font-bold mt-1 leading-none ${item.valueColor}`}>
                        {item.count.toLocaleString("vi-VN")}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Subtle 3px Distribution Bar */}
              {totalCount > 0 && (
                <div className="h-1 w-full bg-slate-100 flex overflow-hidden">
                  {completedCount > 0 && (
                    <div
                      className="bg-[#00A19A] h-full transition-all duration-300"
                      style={{ width: `${(completedCount / totalCount) * 100}%` }}
                      title={`Đã nộp lại: ${completedCount}`}
                    />
                  )}
                  {approvedCount > 0 && (
                    <div
                      className="bg-[#059669] h-full transition-all duration-300"
                      style={{ width: `${(approvedCount / totalCount) * 100}%` }}
                      title={`Đã phê duyệt: ${approvedCount}`}
                    />
                  )}
                  {pendingReEvalCount > 0 && (
                    <div
                      className="bg-[#D97706] h-full transition-all duration-300"
                      style={{ width: `${(pendingReEvalCount / totalCount) * 100}%` }}
                      title={`Chờ xét duyệt: ${pendingReEvalCount}`}
                    />
                  )}
                  {rejectedCount > 0 && (
                    <div
                      className="bg-[#E11D48] h-full transition-all duration-300"
                      style={{ width: `${(rejectedCount / totalCount) * 100}%` }}
                      title={`Đã từ chối: ${rejectedCount}`}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Active filter status line (only when filtered) */}
            {(reEvalFilterStatus !== "ALL" || reEvalSearchQuery.trim() !== "") && (
              <div className="flex items-center justify-between px-1 text-xs text-slate-500 tabular-nums">
                <span>
                  Đang hiển thị <strong className="text-[#003B3A]">{filteredReEvalRequests.length}</strong> / {totalCount} yêu cầu
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setReEvalFilterStatus("ALL");
                    setReEvalSearchQuery("");
                  }}
                  className="text-[#00736E] hover:text-[#003B3A] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Đặt lại bộ lọc</span>
                </button>
              </div>
            )}

            {/* Sky-Line Academic Ledger Table */}
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              {filteredReEvalRequests.length === 0 ? (
                <div className="p-12 text-center">
                  <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <RotateCcw className="w-5 h-5" />
                  </div>
                  <p className="font-semibold text-sm text-slate-700">Không có yêu cầu đánh giá lại nào</p>
                  <p className="text-xs text-slate-500 mt-1">
                    {reEvalSearchQuery || reEvalFilterStatus !== "ALL"
                      ? "Thử xóa bộ lọc hoặc thay đổi từ khóa tìm kiếm để xem các yêu cầu khác."
                      : "Chưa có yêu cầu mở lại phiếu đánh giá nào từ giáo viên."}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="py-3 px-3 text-white font-semibold w-12 text-center">STT</th>
                        <th className="py-3 px-3 text-white font-semibold">GVBM đánh giá</th>
                        <th className="py-3 px-3 text-teal-100 font-semibold">Tiết dạy & GV dạy</th>
                        <th className="py-3 px-3 text-teal-100 font-semibold">Thời gian dạy</th>
                        <th className="py-3 px-3 text-teal-100 font-semibold">Điểm / Xếp loại cũ</th>
                        <th className="py-3 px-3 text-teal-100 font-semibold">Lý do xin mở lại</th>
                        <th className="py-3 px-3 text-[#5EEAD4] font-semibold">Trạng thái</th>
                        <th className="py-3 px-3 text-white font-semibold text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {filteredReEvalRequests.map((req, idx) => {
                        const status = req.evaluation.reEvaluationStatus;
                        const statusMap: Record<string, { label: string; badge: string; dot: string }> = {
                          REQUESTED: {
                            label: "Chờ xét duyệt",
                            badge: "bg-amber-50 text-amber-800 border-amber-200",
                            dot: "bg-[#D97706]"
                          },
                          APPROVED: {
                            label: "Đã phê duyệt",
                            badge: "bg-emerald-50 text-emerald-800 border-emerald-200",
                            dot: "bg-[#059669]"
                          },
                          REJECTED: {
                            label: "Đã từ chối",
                            badge: "bg-rose-50 text-rose-800 border-rose-200",
                            dot: "bg-[#E11D48]"
                          },
                          COMPLETED: {
                            label: "Đã nộp lại",
                            badge: "bg-[#F0FDFA] text-[#00736E] border-[#99F6E4]",
                            dot: "bg-[#00A19A]"
                          }
                        };
                        const statusInfo = (status && statusMap[status])
                          ? statusMap[status]
                          : { label: status || "Chưa rõ", badge: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-400" };

                        return (
                          <tr key={req.evaluation.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                            <td className="py-3 px-3 text-center text-slate-400 font-medium align-middle">
                              {idx + 1}
                            </td>

                            {/* GVBM đánh giá */}
                            <td className="py-3 px-3 align-middle">
                              <div className="font-semibold text-slate-900">{req.evaluator?.teacherName || "Chưa rõ"}</div>
                              {req.evaluator?.email && (
                                <div className="text-[11px] text-slate-500 mt-0.5">{req.evaluator.email}</div>
                              )}
                              {req.evaluator?.departmentRel?.name && (
                                <span className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md text-[10px] font-medium">
                                  {req.evaluator.departmentRel.name}
                                </span>
                              )}
                            </td>

                            {/* Tiết dạy & GV dạy */}
                            <td className="py-3 px-3 align-middle max-w-[260px]">
                              <div className="font-semibold text-slate-900 line-clamp-1" title={req.slot?.topic}>
                                {req.slot?.topic}
                              </div>
                              <div className="text-[11px] text-[#00736E] font-medium mt-0.5">
                                GV dạy: {req.hostTeacher?.teacherName}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                Lớp {req.slot?.className || req.slot?.grade} • {req.slot?.subjectName}
                              </div>
                            </td>

                            {/* Thời gian dạy */}
                            <td className="py-3 px-3 align-middle whitespace-nowrap">
                              <div className="font-semibold text-slate-800">
                                {new Date(req.slot.date).toLocaleDateString("vi-VN")}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {req.slot.startTime}{req.slot.endTime ? ` – ${req.slot.endTime}` : ""}
                              </div>
                            </td>

                            {/* Điểm / Xếp loại cũ */}
                            <td className="py-3 px-3 align-middle whitespace-nowrap">
                              <div className="font-bold text-slate-900">
                                {req.evaluation.totalScore ? `${req.evaluation.totalScore} điểm` : "—"}
                              </div>
                              <span className={`inline-block mt-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${getRatingBadgeClass(req.evaluation.overallRating)}`}>
                                {req.evaluation.overallRating || "Chưa xếp loại"}
                              </span>
                            </td>

                            {/* Lý do xin mở lại */}
                            <td className="py-3 px-3 align-middle max-w-[260px]">
                              <p className="text-xs text-slate-700 leading-snug line-clamp-2" title={req.evaluation.reEvaluationReason}>
                                {req.evaluation.reEvaluationReason || "—"}
                              </p>
                              {req.evaluation.reEvaluationRequestedAt && (
                                <span className="text-[10px] text-slate-400 block mt-1">
                                  Gửi lúc {new Date(req.evaluation.reEvaluationRequestedAt).toLocaleString("vi-VN")}
                                </span>
                              )}
                              {req.evaluation.reEvaluationNote && (
                                <p className="text-[10px] text-emerald-700 font-medium mt-1 bg-emerald-50/80 px-2 py-0.5 rounded border border-emerald-200/80 line-clamp-1" title={req.evaluation.reEvaluationNote}>
                                  Ghi chú duyệt: {req.evaluation.reEvaluationNote}
                                </p>
                              )}
                            </td>

                            {/* Trạng thái */}
                            <td className="py-3 px-3 align-middle whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusInfo.badge}`}>
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusInfo.dot}`} />
                                <span>{statusInfo.label}</span>
                              </span>
                            </td>

                            {/* Thao tác */}
                            <td className="py-3 px-3 align-middle text-center whitespace-nowrap">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                {status === "REQUESTED" ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAdminReEvalModal({ request: req, action: "approve" });
                                        setAdminReEvalNote("");
                                      }}
                                      className="px-2.5 py-1.5 bg-[#059669] hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Đồng ý</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAdminReEvalModal({ request: req, action: "reject" });
                                        setAdminReEvalNote("");
                                      }}
                                      className="px-2.5 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                      <span>Từ chối</span>
                                    </button>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAdminReEvalModal({ request: req, action: "approve" });
                                      setAdminReEvalNote(req.evaluation.reEvaluationNote || "");
                                    }}
                                    className="px-2.5 py-1.5 text-slate-600 hover:text-[#003B3A] bg-white hover:bg-slate-50 border border-[#E2E8F0] rounded-lg text-[11px] font-medium transition-colors inline-flex items-center gap-1 cursor-pointer"
                                    title="Cập nhật trạng thái phê duyệt"
                                  >
                                    <Edit className="w-3 h-3" />
                                    <span>Cập nhật</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEvalModal(req.registration, req.slot)}
                                  className="px-2.5 py-1.5 text-[#00736E] bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 border border-[#99F6E4] rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Xem phiếu</span>
                                </button>
                              </div>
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
      })()}

      {/* ======================================================== */}
      {/* MODAL 1: GVBM YÊU CẦU ĐÁNH GIÁ LẠI */}
      {/* ======================================================== */}
      {reEvalModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden flex flex-col">
            <div className="px-5 py-4 bg-[#003B3A] text-white flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                  <span>Gửi yêu cầu đánh giá lại</span>
                </h3>
                <p className="text-teal-100/90 text-xs mt-0.5 truncate">
                  Tiết dạy: {reEvalModal.slot?.topic} • GV dạy: {reEvalModal.slot?.teacher?.teacherName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => { setReEvalModal(null); setReEvalError(null); }}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="p-3.5 bg-[#F0FDFA] rounded-xl border border-[#99F6E4] text-[#003B3A] text-xs leading-relaxed flex items-start gap-2.5">
                <Info className="w-4 h-4 text-[#00A19A] shrink-0 mt-0.5" />
                <span>
                  Sau khi gửi yêu cầu, Ban Quản trị sẽ xét duyệt. Khi được phê duyệt mở lại, hệ thống tự động gửi Email thông báo và mở khóa để Thầy/Cô cập nhật phiếu đánh giá.
                </span>
              </div>

              {reEvalError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{reEvalError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Lý do xin đánh giá lại <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={4}
                  placeholder="Nhập chi tiết lý do (ví dụ: Cần điều chỉnh điểm tiêu chí phương pháp, bổ sung góp ý cho giáo viên dạy...)"
                  value={reEvalReason}
                  onChange={(e) => {
                    setReEvalReason(e.target.value);
                    if (reEvalError) setReEvalError(null);
                  }}
                  className={`w-full p-3 rounded-xl border text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 outline-none resize-none transition-all ${reEvalError ? "border-rose-400 bg-rose-50/20" : "border-[#E2E8F0]"}`}
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => { setReEvalModal(null); setReEvalError(null); }}
                className="px-4 py-2 bg-white border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleRequestReEval}
                disabled={reEvalSubmitting}
                className="px-5 py-2 bg-[#003B3A] hover:bg-[#004f4d] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold rounded-xl text-xs shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{reEvalSubmitting ? "Đang gửi..." : "Gửi yêu cầu xét duyệt"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL 2: ADMIN PHÊ DUYỆT / TỪ CHỐI ĐÁNH GIÁ LẠI */}
      {/* ======================================================== */}
      {adminReEvalModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#E2E8F0] overflow-hidden flex flex-col">
            <div className={`px-5 py-4 text-white flex items-center justify-between gap-3 ${
              adminReEvalModal.action === "approve"
                ? "bg-[#003B3A]"
                : "bg-rose-700"
            }`}>
              <div className="min-w-0">
                <h3 className="font-bold text-sm flex items-center gap-2">
                  {adminReEvalModal.action === "approve" ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#5EEAD4] shrink-0" />
                      <span>Phê duyệt mở lại phiếu đánh giá</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-rose-200 shrink-0" />
                      <span>Từ chối yêu cầu đánh giá lại</span>
                    </>
                  )}
                </h3>
                <p className="text-white/80 text-xs mt-0.5 truncate">
                  GVBM: {adminReEvalModal.request.evaluator?.teacherName} • Tiết dạy: {adminReEvalModal.request.slot?.topic}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdminReEvalModal(null)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4 text-white" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs tabular-nums">
              <div className="p-3.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8F0] text-slate-700 space-y-2">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Giáo viên dạy</span>
                  <span className="font-semibold text-slate-900 text-right">{adminReEvalModal.request.hostTeacher?.teacherName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Lớp & ngày dạy</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {adminReEvalModal.request.slot?.className || adminReEvalModal.request.slot?.grade} • {new Date(adminReEvalModal.request.slot?.date).toLocaleDateString("vi-VN")}
                  </span>
                </div>
                <div className="flex justify-between gap-3 pt-1.5 border-t border-[#E2E8F0]">
                  <span className="text-slate-500 shrink-0">Lý do xin mở lại</span>
                  <span className="font-medium text-[#00736E] text-right max-w-[280px]">{adminReEvalModal.request.evaluation?.reEvaluationReason}</span>
                </div>
              </div>

              {adminReEvalModal.action === "approve" ? (
                <div className="p-3.5 bg-emerald-50/80 rounded-xl border border-emerald-200 text-emerald-900 text-xs leading-relaxed flex items-start gap-2.5">
                  <Mail className="w-4 h-4 text-[#059669] shrink-0 mt-0.5" />
                  <span>
                    Hệ thống sẽ <strong>mở khóa phiếu đánh giá</strong> và <strong>tự động gửi Email thông báo</strong> tới {adminReEvalModal.request.evaluator?.email || "hòm thư GVBM"}.
                  </span>
                </div>
              ) : (
                <div className="p-3.5 bg-rose-50/80 rounded-xl border border-rose-200 text-rose-900 text-xs leading-relaxed flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                  <span>
                    Vui lòng nhập lý do từ chối để hệ thống gửi Email phản hồi rõ ràng tới GVBM.
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  {adminReEvalModal.action === "approve" ? "Ghi chú từ Admin (tùy chọn)" : "Lý do từ chối *"}
                </label>
                <textarea
                  rows={3}
                  placeholder={
                    adminReEvalModal.action === "approve"
                      ? "Ví dụ: Đã đồng ý mở lại phiếu. Thầy/Cô vui lòng cập nhật lại trước ngày..."
                      : "Ví dụ: Phiếu đánh giá đã được tổng hợp báo cáo kỳ, không thể chỉnh sửa..."
                  }
                  value={adminReEvalNote}
                  onChange={(e) => setAdminReEvalNote(e.target.value)}
                  className="w-full p-3 rounded-xl border border-[#E2E8F0] text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 outline-none resize-none transition-all"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAdminReEvalModal(null)}
                className="px-4 py-2 bg-white border border-[#E2E8F0] hover:bg-slate-50 text-slate-700 font-semibold rounded-xl text-xs transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={adminReEvalModal.action === "approve" ? handleApproveReEval : handleRejectReEval}
                disabled={adminReEvalSubmitting}
                className={`px-5 py-2 text-white font-semibold rounded-xl text-xs shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  adminReEvalModal.action === "approve"
                    ? "bg-[#00A19A] hover:bg-[#008B85] disabled:bg-slate-200 disabled:text-slate-400"
                    : "bg-[#E11D48] hover:bg-rose-700 disabled:bg-slate-200 disabled:text-slate-400"
                }`}
              >
                {adminReEvalModal.action === "approve" ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <XCircle className="w-3.5 h-3.5" />
                )}
                <span>
                  {adminReEvalSubmitting
                    ? "Đang xử lý..."
                    : adminReEvalModal.action === "approve"
                    ? "Đồng ý & gửi Email"
                    : "Xác nhận từ chối"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: GIÁO VIÊN GIẢNG DẠY XÉT DUYỆT PHIẾU DỰ GIỜ BỔ SUNG */}
      {/* ======================================================== */}
      {reviewSupplementalModal && (
        <ReviewSupplementalModal
          isOpen={!!reviewSupplementalModal}
          onClose={() => setReviewSupplementalModal(null)}
          slot={reviewSupplementalModal.slot}
          registration={reviewSupplementalModal.registration}
          currentTeacher={currentTeacher}
          onSuccess={() => {
            showToast("Đã xử lý xét duyệt phiếu dự giờ bổ sung!", "success");
            refreshSlots();
          }}
        />
      )}

      {/* ======================================================== */}
      {/* MODAL 3: IN PHIẾU ĐÁNH GIÁ DỰ GIỜ A4 CHUẨN SKY-LINE */}
      {/* ======================================================== */}
      {/* PILOT DETAIL DRAWER (LAYER 5) */}
      <ObservationDetailDrawer
        open={!!drawerSlot}
        onOpenChange={(open) => { if (!open) setDrawerSlot(null); }}
        slot={drawerSlot}
        currentTeacher={currentTeacher}
        userRole={currentTeacher?.user?.role || (isAdminUser ? "ADMIN" : "TEACHER")}
        onEvaluate={(s, r) => {
          setDrawerSlot(null);
          setEvalModal({ slot: s, registration: r });
        }}
        onPrint={(s, r) => {
          setDrawerSlot(null);
          setPrintModalSlot({ slot: s, registration: r });
        }}
        onRegister={(s) => {
          setDrawerSlot(null);
          handleRegister(s.id);
        }}
      />

      {printModalSlot && (
        <PrintObservationEvaluationModal
          slot={printModalSlot.slot}
          registration={printModalSlot.registration}
          onClose={() => setPrintModalSlot(null)}
        />
      )}

        </div>
      </div>

      {/* ======================================================== */}
      {/* MODAL 4: TẠO TIẾT DẠY / XIN DỰ GIỜ / DỰ GIỜ ĐỘT XUẤT */}
      {/* (Được đặt ngoài hidden md:block để mở được trên cả Mobile và Desktop) */}
      {/* ======================================================== */}
      <CreateObservationModal
        isOpen={showCreateModal}
        showCreateModal={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        creationMode={creationMode}
        setCreationMode={setCreationMode}
        selectedTeachingPlanLink={selectedTeachingPlanLink}
        setSelectedTeachingPlanLink={setSelectedTeachingPlanLink}
        setLinkedTkbSlotId={setLinkedTkbSlotId}
        isMamNonTeacher={isMamNonTeacher}
        isAdminUser={isAdminUser}
        isTTCM={isTTCM}
        canCreateSurprise={canCreateSurprise}
        canAssignObservation={canAssignObservation}
        onAssignedSuccess={() => {
          setShowCreateModal(false);
          refreshSlots();
        }}
        currentTeacher={currentTeacher}
        monthlyLimitCount={monthlyLimitCount}
        myTaughtCount={myTaughtCount}
        myObservedCount={myObservedCount}
        myReceivedEvaluationsStats={myReceivedEvaluationsStats}
        onViewAllSchedule={() => {
          setShowCreateModal(false);
          setActiveMainTab("my_schedule");
          setMyScheduleSubTab("all");
        }}
        onViewTaught={() => {
          setShowCreateModal(false);
          setActiveMainTab("my_schedule");
          setMyScheduleSubTab("taught");
        }}
        onViewObserved={() => {
          setShowCreateModal(false);
          setActiveMainTab("my_schedule");
          setMyScheduleSubTab("observed");
        }}
        onViewEvaluations={() => {
          setShowCreateModal(false);
          setActiveMainTab("evaluations");
        }}
        upcomingSlots={upcomingSlots}
        onResetForm={() => {
          setNewTopic("");
          setNewDescription("");
          setReqNotes("");
          setNewLessonPlanName("");
          setNewLessonPlanData("");
          if (fileInputRef.current) fileInputRef.current.value = "";
          showToast("Đã làm mới biểu mẫu đăng ký!", "info");
        }}
        onSaveDraft={() => {
          showToast("Bản nháp thông tin tiết dạy đã được lưu tạm!", "success");
        }}
        editSlotId={editSlotId}
        surpriseDeptId={surpriseDeptId}
        setSurpriseDeptId={setSurpriseDeptId}
        surpriseTeacherId={surpriseTeacherId}
        setSurpriseTeacherId={setSurpriseTeacherId}
        surpriseCampusId={surpriseCampusId}
        setSurpriseCampusId={setSurpriseCampusId}
        surpriseClassId={surpriseClassId}
        setSurpriseClassId={setSurpriseClassId}
        surpriseClassName={surpriseClassName}
        setSurpriseClassName={setSurpriseClassName}
        surpriseSubjectId={surpriseSubjectId}
        setSurpriseSubjectId={setSurpriseSubjectId}
        surpriseSubjectName={surpriseSubjectName}
        setSurpriseSubjectName={setSurpriseSubjectName}
        surpriseLevel={surpriseLevel}
        setSurpriseLevel={setSurpriseLevel}
        surpriseGrade={surpriseGrade}
        setSurpriseGrade={setSurpriseGrade}
        surpriseTopic={surpriseTopic}
        setSurpriseTopic={setSurpriseTopic}
        surpriseDate={surpriseDate}
        setSurpriseDate={setSurpriseDate}
        surprisePeriod={surprisePeriod}
        setSurprisePeriod={setSurprisePeriod}
        surpriseRoom={surpriseRoom}
        setSurpriseRoom={setSurpriseRoom}
        surpriseScoresK12={surpriseScoresK12}
        setSurpriseScoresK12={setSurpriseScoresK12}
        surpriseScoresMN={surpriseScoresMN}
        setSurpriseScoresMN={setSurpriseScoresMN}
        surpriseStrengths={surpriseStrengths}
        setSurpriseStrengths={setSurpriseStrengths}
        surpriseImprovements={surpriseImprovements}
        setSurpriseImprovements={setSurpriseImprovements}
        surpriseGeneral={surpriseGeneral}
        setSurpriseGeneral={setSurpriseGeneral}
        surpriseOverall={surpriseOverall}
        setSurpriseOverall={setSurpriseOverall}
        surpriseSubmitting={surpriseSubmitting}
        handleSurpriseSubmit={handleSurpriseSubmit}
        ttcmAllowedDepartments={ttcmAllowedDepartments}
        filteredTeachersForSurprise={filteredTeachersForSurprise}
        filteredClassesForSurprise={filteredClassesForSurprise}
        reqCampusId={reqCampusId}
        setReqCampusId={setReqCampusId}
        reqDeptId={reqDeptId}
        setReqDeptId={setReqDeptId}
        reqTeacherId={reqTeacherId}
        setReqTeacherId={setReqTeacherId}
        reqSubjectId={reqSubjectId}
        setReqSubjectId={setReqSubjectId}
        reqLevel={reqLevel}
        setReqLevel={setReqLevel}
        reqGrade={reqGrade}
        setReqGrade={setReqGrade}
        reqClassId={reqClassId}
        setReqClassId={setReqClassId}
        reqDate={reqDate}
        setReqDate={setReqDate}
        reqPeriod={reqPeriod}
        setReqPeriod={setReqPeriod}
        reqTopic={reqTopic}
        setReqTopic={setReqTopic}
        reqNotes={reqNotes}
        setReqNotes={setReqNotes}
        handleRequestSubmit={handleRequestSubmit}
        isSubmittingRequest={submitting}
        filteredTeachersForRequest={filteredTeachersForRequest}
        filteredReqClasses={filteredReqClasses}
        openDeptId={newTargetDeptId}
        setOpenDeptId={setNewTargetDeptId}
        openSubjectId={newSubjectId}
        setOpenSubjectId={setNewSubjectId}
        openSubjectName={newSubjectName}
        setOpenSubjectName={setNewSubjectName}
        openCampusId={newCampusId}
        setOpenCampusId={setNewCampusId}
        openClassId={newClassId}
        setOpenClassId={setNewClassId}
        openClassName={newClassNameText}
        setOpenClassName={setNewClassNameText}
        openLevel={newLevel}
        setOpenLevel={setNewLevel}
        openGrade={newGrade}
        setOpenGrade={setNewGrade}
        openTopic={newTopic}
        setOpenTopic={setNewTopic}
        openDate={newDate}
        setOpenDate={setNewDate}
        openPeriod={newStartTime}
        setOpenPeriod={setNewStartTime}
        openRoom={newClassNameText}
        setOpenRoom={setNewClassNameText}
        openMaxSeats={4}
        setOpenMaxSeats={() => {}}
        openLessonPlanUrl={newLessonPlanData}
        setOpenLessonPlanUrl={setNewLessonPlanData}
        openLessonPlanFile={null}
        setOpenLessonPlanFile={() => {}}
        openNotes={newDescription}
        setOpenNotes={setNewDescription}
        sendEmailNotif={sendEmailNotif}
        setSendEmailNotif={setSendEmailNotif}
        selectedEmailTeacherIds={selectedEmailTeacherIds}
        setSelectedEmailTeacherIds={setSelectedEmailTeacherIds}
        myDeptTeachers={myDeptTeachers}
        isSubmittingOpen={submitting}
        handleOpenSlotSubmit={handleCreateSubmit}
        newCampusId={newCampusId}
        setNewCampusId={setNewCampusId}
        newDeptId={newTargetDeptId}
        setNewDeptId={setNewTargetDeptId}
        newSubjectId={newSubjectId}
        setNewSubjectId={setNewSubjectId}
        newLevel={newLevel}
        setNewLevel={setNewLevel}
        newGrade={newGrade}
        setNewGrade={setNewGrade}
        newClassId={newClassId}
        setNewClassId={setNewClassId}
        newDate={newDate}
        setNewDate={setNewDate}
        newStartTime={newStartTime}
        setNewStartTime={setNewStartTime}
        newEndTime={newEndTime}
        setNewEndTime={setNewEndTime}
        newIsDoublePeriod={newIsDoublePeriod}
        setNewIsDoublePeriod={setNewIsDoublePeriod}
        newTopic={newTopic}
        setNewTopic={setNewTopic}
        newChuDe={newChuDe}
        setNewChuDe={setNewChuDe}
        newHoatDong={newHoatDong}
        setNewHoatDong={setNewHoatDong}
        newDeTai={newDeTai}
        setNewDeTai={setNewDeTai}
        newLessonPlanName={newLessonPlanName}
        setNewLessonPlanName={setNewLessonPlanName}
        newLessonPlanData={newLessonPlanData}
        setNewLessonPlanData={setNewLessonPlanData}
        fileInputRef={fileInputRef}
        handleCreateSubmit={handleCreateSubmit}
        handleStartTimeChange={handleStartTimeChange}
        handleDoublePeriodChange={handleDoublePeriodChange}
        handleFileChange={handleFileChange}
        filteredClassesForCreation={filteredClassesForCreation}
        submitting={submitting}
        minAllowedDate={minAllowedDate}
        subjects={subjects}
        departments={departments}
        teachers={teachers}
        campuses={campuses}
        classes={activeYearClasses}
        academicYears={academicYears}
        selectedYearId={currentAcademicYearId}
        periodOptions={periodOptions}
        getGradesForLevel={getGradesForLevel}
        getKhacChuyenDeSubjectId={getKhacChuyenDeSubjectId}
        isPreschoolDepartment={isPreschoolDepartment}
        k12Labels={k12Labels}
        maxScoresK12={maxScoresK12}
        getK12RankingDetails={getK12RankingDetails}
        getMamNonRankingDetails={getMamNonRankingDetails}
      />

      {/* POPUP XÁC NHẬN ĐỐI TƯỢNG GIÁO VIÊN (GV MỚI < 2 NĂM / GV CŨ TRÊN 2 NĂM) */}
      <TeacherExperienceConfirmModal
        isOpen={showExperienceModal}
        onClose={handleCloseExperienceModal}
        onConfirm={handleConfirmExperienceCategory}
        academicYearName={activeAcademicYear?.name || "2026-2027"}
        teacherName={currentTeacher?.teacherName || ""}
        currentObserverType={localObserverType || currentTeacher?.observerType}
        isSubmitting={isSubmittingExperience}
      />
    </>
  );
}
