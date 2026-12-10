"use client"
import { getDefaultAcademicYearClient } from "@/lib/academicYear"
import { getCurrentMonthYearKey, getBatchMonthYearKey, getStudentSurveyMonthKey, sortMonthYearKeysDesc } from "@/lib/surveyMonth"
import { useState, useEffect, useCallback, useRef, useMemo } from "react"
import { RowActionMenu } from "@/components/ui/RowActionMenu"
import * as XLSX from "xlsx"
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts"
import { getSurveyFormAgeGroup, getProbationAgeGroup } from "@/lib/preschool";
import {
  suggestPreschoolForm,
  PRESCHOOL_FORM_REGISTRY,
  formatPreschoolSystemLabel,
  resolvePreschoolAdmissionResult,
  addBusinessDays,
  validateFollowUpBusinessDays,
  isPreschoolHeightCriterion,
  isPreschoolWeightCriterion,
  isPreschoolPhysicalCriterion,
  parsePreschoolPhysicalNote,
} from "@/lib/preschool-workflow";
import { PreschoolDossierDrawer } from "@/app/admin/khao-sat-mam-non/PreschoolDossierDrawer";
import {
  PreschoolApprovalEmailConfigModal,
  DEFAULT_PRESCHOOL_APPROVAL_EMAIL_CONFIG,
  parseSavedPreschoolApprovalEmailConfig,
  type PreschoolApprovalEmailConfigData,
} from "./PreschoolApprovalEmailConfigModal";
import {
  isSuperAdminRole,
  isKtdbclEntranceRole,
  isGdcsOrBghEntranceRole,
  isGiaoVuEntranceRole,
  isTuVanEntranceRole,
  isCampusScopedEntranceRole,
} from "@/lib/entrance-progress/constants";
import {
  Baby, Clock, Settings, Users, BarChart3, Calendar, Layers,
  Plus, Trash2, Edit2, Search, RefreshCw, ChevronDown, ChevronUp,
  X, CheckCircle, CheckCircle2, AlertCircle, Download, Upload, Star, Heart, Sparkles, UserCheck, Eye, Send, ClipboardList, Mail, GraduationCap, Phone, Loader2, Info, Building, Printer, RotateCcw
} from "lucide-react"
import { confirmEnrollmentAction, revertEnrollmentAction } from "@/app/admin/student-transfers/actions"
import { DateInput, DateTimeInput } from "@/components/ui/date-input"

interface Period { id: string; code: string; name: string; status: string; startDate?: string; endDate?: string; description?: string; assignedUserId?: string; surveyType?: string; batches: Batch[] }
interface Batch { id: string; periodId: string; batchNumber: number; name: string; startDate: string; endDate: string; status: string; campusId?: string; assignedUserId?: string }
interface PreschoolChild { id: string; studentCode: string; fullName: string; dateOfBirth?: string; gender?: string; grade?: string; admissionCriteria?: string; surveyFormType?: string; admissionResult?: string; admissionCampus?: string; periodId: string; batchId?: string; devProfessionalComment?: string; devPsychologyComment?: string; devImportantNote?: string; devAssessmentResult?: string; bghApprovalStatus?: string; bghApprovalComment?: string; gdcsApprovalStatus?: string; gdcsApprovalComment?: string; bghApprovalUser?: string; bghApprovalDate?: string; gdcsApprovalUser?: string; gdcsApprovalDate?: string; }
interface Camp { id: string; campusName: string; campusCode?: string; manager?: { fullName?: string } }
interface AcademicYear { id: string; name: string }
interface AssessmentConfig { id: string; categoryType: string; code: string; name: string; sortOrder: number }

interface DevArea { id: string; code: string; name: string; description?: string; color?: string; sortOrder: number; criteria: DevCriteria[] }
interface DevCriteria { id: string; areaId: string; code: string; name: string; ageGroup: string; sortOrder: number; status: string }
interface DevScore { id: string; studentId: string; criteriaId: string; result: string; note?: string; assessorId?: string }

const DEFAULT_WATERMARK_SVG = "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' fill='%23007A87'><path d='M10,80 Q50,40 90,20 Q60,50 10,80 Z'/><path d='M30,80 Q60,55 90,35 Q65,60 30,80 Z'/></svg>";

const isPreschoolCampusMatch = (effCampus: string | null | undefined, cCode: string | null | undefined, cName: string | null | undefined): boolean => {
  if (!effCampus) return false;
  const normEff = effCampus.toUpperCase();
  const normCode = (cCode || "").toUpperCase();
  const normName = (cName || "").toUpperCase();
  if (normEff === normCode || normEff === normName) return true;
  if (normEff.includes("CS1") || normEff.includes("RIVERSIDE")) {
    return normCode.includes("CS1") || normCode.includes("RIVERSIDE") || normName.includes("CS1") || normName.includes("RIVERSIDE");
  }
  if (normEff.includes("CS2") || normEff.includes("CENTRAL")) {
    return normCode.includes("CS2") || normCode.includes("CENTRAL") || normName.includes("CS2") || normName.includes("CENTRAL");
  }
  if (normEff.includes("CS3") || normEff.includes("GLOBAL")) {
    return normCode.includes("CS3") || normCode.includes("GLOBAL") || normName.includes("CS3") || normName.includes("GLOBAL");
  }
  if (normEff.includes("CS4") || normEff.includes("HILL")) {
    return normCode.includes("CS4") || normCode.includes("HILL") || normName.includes("CS4") || normName.includes("HILL");
  }
  if (normEff.includes("CS5") || normEff.includes("BEACH")) {
    return normCode.includes("CS5") || normCode.includes("BEACH") || normName.includes("CS5") || normName.includes("BEACH");
  }
  return normEff.includes(normCode) || normEff.includes(normName) || normCode.includes(normEff) || normName.includes(normEff);
};

const getStatusBadge = (status: string | null | undefined) => {
  if (!status) return <span className="text-[11px] text-slate-300 font-semibold">—</span>;
  
  const normStatus = status.toUpperCase();
  const badgeConfig: Record<string, { bg: string, text: string, border: string, label: string }> = {
    DAT_MIEN_HOC_THU: { bg: "bg-teal-50 text-teal-800 border-teal-200/70", label: "Miễn học trải nghiệm" },
    MIEN_HOC_THU: { bg: "bg-teal-50 text-teal-800 border-teal-200/70", label: "Miễn học trải nghiệm" },
    MIEN_HT: { bg: "bg-teal-50 text-teal-800 border-teal-200/70", label: "Miễn học trải nghiệm" },
    DE_XUAT_DAT: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", label: "Đề xuất Đạt (Chờ GĐCS)" },
    DE_XUAT_CHUA_DAT: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", label: "Đề xuất Chưa đạt (Chờ GĐCS)" },
    CAN_PV_TAM_LY: { bg: "bg-amber-50 text-amber-800 border-amber-200/70", label: "Cần đánh giá Tâm lý" },
    HEN_TRAI_NGHIEM: { bg: "bg-sky-50 text-sky-700 border-sky-200/70", label: "Hẹn học trải nghiệm" },
    DAT_HOC_THU: { bg: "bg-sky-50 text-sky-700 border-sky-200/70", label: "Học trải nghiệm" },
    HOC_THU: { bg: "bg-sky-50 text-sky-700 border-sky-200/70", label: "Học trải nghiệm" },
    HOC_THU_LAI: { bg: "bg-sky-50 text-sky-700 border-sky-200/70", label: "Học trải nghiệm" },
    DAT: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", label: "Đạt" },
    KHONG_DAT: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", label: "Không đạt" },
    K_DAT: { bg: "bg-rose-50 text-rose-700 border-rose-200/70", label: "Không đạt" },
    Y_KIEN_KHAC: { bg: "bg-amber-50 text-amber-800 border-amber-200/70", label: "Ý kiến khác" },
    Y_KIEN: { bg: "bg-amber-50 text-amber-800 border-amber-200/70", label: "Ý kiến khác" },
    CHUA_DANH_GIA: { bg: "bg-slate-50 text-slate-500 border-slate-200/70", label: "Chưa đánh giá" },
    DA_DANH_GIA: { bg: "bg-emerald-50 text-emerald-700 border-emerald-200/70", label: "Đã đánh giá" }
  };
  
  const item = badgeConfig[normStatus] || { bg: "bg-slate-50 text-slate-600 border-slate-200/70", label: status };
  return (
    <span className={`inline-flex items-center justify-center ${item.bg} border rounded-md px-2 py-0.5 text-[10px] font-semibold tracking-tight`}>
      {item.label}
    </span>
  );
};

const inp = "w-full bg-white border border-slate-200 rounded-lg px-3.5 py-2 outline-none focus:border-[#003B3A] focus:ring-2 focus:ring-[#003B3A]/10 text-xs font-medium text-slate-800 transition-colors";

function Toast({ msg, type }: { msg: string; type: string }) {
  return <div className={`fixed top-6 right-6 z-[9999] flex items-center gap-3 px-5 py-4 rounded-none shadow-2xl font-bold text-sm animate-in slide-in-from-right-4 fade-in duration-300 ${type === "err" ? "bg-rose-600 text-white" : "bg-emerald-600 text-white"}`}>{type === "err" ? <AlertCircle className="w-5 h-5" /> : <CheckCircle className="w-5 h-5" />}{msg}</div>;
}

function Spin() {
  return <div className="flex items-center justify-center py-16"><div className="relative"><div className="w-12 h-12 rounded-full border-4 border-slate-300 border-t-teal-600 animate-spin"></div><Baby className="w-5 h-5 text-slate-800 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2" /></div></div>;
}

function Empty({ text, sub }: { text: string; sub?: string }) {
  return <div className="flex flex-col items-center justify-center py-16 text-center"><div className="w-20 h-20 bg-[#48BFE3]/5 rounded-full flex items-center justify-center mb-4"><Baby className="w-10 h-10 text-teal-400" /></div><p className="font-black text-slate-500 text-sm">{text}</p>{sub && <p className="text-xs text-slate-400 mt-1 font-medium">{sub}</p>}</div>;
}

function TypeBadge({ t }: { t: string }) {
  const map: Record<string, string> = {
    KHAO_SAT_LE: "bg-blue-50 text-blue-700 border border-blue-200",
    OPEN_DAY: "bg-[#48BFE3]/5 text-teal-800 border border-teal-200"
  };
  const label: Record<string, string> = {
    KHAO_SAT_LE: "Khảo sát lẻ cơ sở",
    OPEN_DAY: "Khảo sát Open Day"
  };
  return <span className="text-[10px] font-bold text-blue-700 text-xs font-semibold">{label[t] || t}</span>;
}
const getCampusFullName = (codeOrName: string) => {
  const clean = (codeOrName || "").toUpperCase();
  if (clean.includes("CS1") || clean.includes("RIVERSIDE")) return "Sky-Line Riverside";
  if (clean.includes("CS2") || clean.includes("CENTRAL")) return "Sky-Line Central";
  if (clean.includes("CS3") || clean.includes("GLOBAL")) return "Sky-Line Global";
  if (clean.includes("CS4") || clean.includes("HILL")) return "Sky-Line Hill";
  if (clean.includes("CS5") || clean.includes("BEACH")) return "Sky-Line Beach";
  return codeOrName;
};

const getCampusDefaultManager = (campusCodeOrName: string) => {
  const clean = (campusCodeOrName || "").toUpperCase();
  if (clean.includes("CS1") || clean.includes("RIVERSIDE")) return "Tống Thiên Long";
  if (clean.includes("CS2") || clean.includes("CENTRAL")) return "Phạm Thị Khánh";
  if (clean.includes("CS3") || clean.includes("GLOBAL")) return "Trần Thị Thanh";
  if (clean.includes("CS4") || clean.includes("HILL")) return "Cao Thanh Trung";
  if (clean.includes("CS5") || clean.includes("BEACH")) return "Đỗ Quang Trung";
  return "Trần Thị Thanh";
};


function Badge({ s }: { s: string }) {
  const map: Record<string, string> = { 
    ACTIVE: "bg-emerald-50 text-emerald-700 border border-emerald-200", 
    INACTIVE: "bg-slate-100 text-slate-600 border border-slate-200", 
    LOCKED: "bg-rose-50 text-rose-700 border border-rose-200", 
    CLOSED: "bg-slate-100 text-slate-600 border border-slate-200" 
  };
  const label: Record<string, string> = { ACTIVE: "Đang mở", INACTIVE: "Tạm đóng", LOCKED: "Đã khóa", CLOSED: "Đã đóng" };
  return <span className={`inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-md border ${map[s] || "bg-slate-100 text-slate-600 border-slate-200"}`}>{label[s] || s}</span>;
}

function ConfirmDialog({ open, onClose, onConfirm, message }: any) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={onClose}/>
      <div className="relative bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 max-w-[360px] w-full text-center animate-in zoom-in-95 duration-200">
        <button onClick={onClose} className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all cursor-pointer"><X className="w-4 h-4" /></button>
        <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-200/70 text-rose-600 flex items-center justify-center mx-auto mb-4"><Trash2 className="w-5 h-5" /></div>
        <h3 className="text-base font-bold text-slate-900 tracking-tight mb-1.5">Xác nhận xóa</h3>
        <p className="text-xs text-slate-500 font-medium leading-relaxed mb-5 px-1">{message}</p>
        <div className="flex gap-2.5">
          <button onClick={onClose} className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer">Hủy</button>
          <button onClick={() => { onConfirm(); onClose(); }} className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-semibold text-white transition-all cursor-pointer">Xóa</button>
        </div>
      </div>
    </div>
  )
}

function Modal({ open, onClose, title, children, footer, size = "md" }: any) {
  if (!open) return null;
  const sizeMap: Record<string, string> = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4" onClick={onClose}>
      <div className={`bg-white rounded-2xl border border-slate-200 shadow-2xl w-full ${sizeMap[size]} overflow-hidden animate-in zoom-in-95 duration-200`} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <span className="w-1 h-4 rounded-full bg-[#003B3A]" />
            <h3 className="font-bold text-slate-900 text-base tracking-tight">{title}</h3>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-200/60 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-6 overflow-y-auto max-h-[70vh]">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5 text-xs font-semibold">{footer}</div>}
      </div>
    </div>
  );
}

function Field({ label, required, children }: any) {
  return <div className="space-y-1.5"><label className="block text-xs font-semibold text-slate-700">{label}{required && <span className="text-rose-600 ml-1">*</span>}</label>{children}</div>;
}

const xetDuyetCols = [
  { id: "stt", label: "#", width: "w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20 text-center" },
  { id: "fullName", label: "Họ và tên", width: "w-[170px] min-w-[170px] max-w-[170px] sticky left-10 z-20 whitespace-normal" },
  { id: "grade", label: "Khối", width: "w-28 min-w-[112px]" },
  { id: "admissionCampus", label: "Cơ sở", width: "w-20 min-w-[80px]" },
  { id: "dossierB1B13", label: "Hồ sơ trẻ", width: "w-[126px] min-w-[126px] text-center" },
  { id: "b5Eval", label: "Đánh giá phát triển", width: "w-[168px] min-w-[168px] whitespace-normal" },
  { id: "bghApproval", label: "NT Mầm non / BGH", width: "w-[158px] min-w-[158px] whitespace-normal" },
  { id: "b6Trial", label: "Học trải nghiệm", width: "w-[152px] min-w-[152px] whitespace-normal" },
  { id: "b7Psych", label: "Đánh giá Tâm lý", width: "w-[162px] min-w-[162px] whitespace-normal" },
  { id: "gdcsApproval", label: "Phê duyệt (GĐCS)", width: "w-[164px] min-w-[164px] whitespace-normal" },
  { id: "enrollment", label: "Nhập học", width: "w-[156px] min-w-[156px] whitespace-normal text-center" }
];

const assessCols = [
  { id: "stt", label: "#", width: "w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20 text-center" },
  { id: "studentCode", label: "Mã bé", width: "w-20 min-w-[80px]" },
  { id: "fullName", label: "Họ và tên", width: "w-[180px] min-w-[180px] max-w-[180px] sticky left-10 z-20 whitespace-normal" },
  { id: "dateOfBirth", label: "Ngày sinh", width: "w-24 min-w-[96px]" },
  { id: "grade", label: "Nhóm tuổi", width: "w-28 min-w-[112px]" },
  { id: "resolvedAgeGroup", label: "Phiếu", width: "w-28 min-w-[112px]" },
  { id: "assignedTeachers", label: "GV Phân công", width: "w-44 min-w-[176px] whitespace-normal" },
  { id: "status", label: "Trạng thái", width: "w-32 min-w-[128px]" },
  { id: "actions", label: "Thao tác", width: "w-28 min-w-[112px]" }
];

const dgkqHocThuCols = [
  { id: "stt", label: "#", width: "w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20 text-center" },
  { id: "studentCode", label: "Mã bé", width: "w-20 min-w-[80px]" },
  { id: "fullName", label: "Họ và tên", width: "w-[180px] min-w-[180px] max-w-[180px] sticky left-10 z-20 whitespace-normal" },
  { id: "dateOfBirth", label: "Ngày sinh", width: "w-24 min-w-[96px]" },
  { id: "grade", label: "Nhóm tuổi", width: "w-28 min-w-[112px]" },
  { id: "resolvedAgeGroup", label: "Phiếu", width: "w-28 min-w-[112px]" },
  { id: "probationaryClass", label: "Lớp học trải nghiệm", width: "w-28 min-w-[112px]" },
  { id: "probationaryTeacher", label: "GV Học trải nghiệm", width: "w-36 min-w-[144px] whitespace-normal" },
  { id: "probationaryResult", label: "KQĐG GV", width: "w-28 min-w-[112px]" },
  { id: "bghStatus", label: "Kết quả", width: "w-28 min-w-[112px]" },
  { id: "actions", label: "BGH Xét duyệt", width: "w-28 min-w-[112px]" }
];

const xuatThuChucMungCols = [
  { id: "stt", label: "#", width: "w-10 min-w-[40px] max-w-[40px] sticky left-0 z-20 text-center" },
  { id: "studentCode", label: "Mã bé", width: "w-20 min-w-[80px]" },
  { id: "fullName", label: "Họ và tên", width: "w-[180px] min-w-[180px] max-w-[180px] sticky left-10 z-20 whitespace-normal" },
  { id: "dateOfBirth", label: "Ngày sinh", width: "w-24 min-w-[96px]" },
  { id: "grade", label: "Nhóm tuổi", width: "w-28 min-w-[112px]" },
  { id: "resolvedAgeGroup", label: "Phiếu", width: "w-28 min-w-[112px]" },
  { id: "admissionCampus", label: "Cơ sở", width: "w-24 min-w-[96px]" },
  { id: "result", label: "Kết quả duyệt", width: "w-32 min-w-[128px]" },
  { id: "actions", label: "Thao tác", width: "w-64 min-w-[256px]" }
];

// Get standardized grade name from age group
const getStandardGrade = (grade: string) => {
  const g = (grade || "").trim();
  if (g === "12 đến 18 tháng") return "Nhà trẻ 12-18 tháng";
  if (g === "18 đến 24 tháng") return "Nhà trẻ 18-24 tháng";
  if (g === "24 đến 36 tháng") return "Nhà trẻ 24-36 tháng";
  if (g === "3 đến 4 tuổi") return "Mẫu giáo bé";
  if (g === "4 đến 5 tuổi") return "Mẫu giáo nhỡ";
  if (g === "5 đến 6 tuổi") return "Mẫu giáo lớn";
  return g;
};
// Helper to render mini cards for developmental areas in unified column
const renderAreaMiniCard = (s: any, areaCode: string) => {
  const areaScores = s.scores?.filter((sc: any) => sc.criteria?.area?.code === areaCode) || [];
  let name = "Thể chất";
  if (areaCode === "NHAN_THUC") name = "Nhận thức";
  if (areaCode === "NGON_NGU") name = "Ngôn ngữ";
  if (areaCode === "TINH_CAM_XH_TM") name = "Tình cảm - XH";

  if (areaScores.length === 0) {
    return (
      <div className="border border-slate-200/50 rounded-xl p-2 bg-slate-50/50 text-slate-400 text-[10px] flex items-center justify-between font-bold shadow-xs">
        <span>{name}</span>
        <span className="text-slate-300 font-medium">—</span>
      </div>
    );
  }
  
  const datCount = areaScores.filter((sc: any) => sc.result === "DAT").length;
  const khongDatCount = areaScores.filter((sc: any) => sc.result === "KHONG_DAT").length;
  const chuaDanhGiaCount = areaScores.length - datCount - khongDatCount;
  const pct = Math.round((datCount / areaScores.length) * 100);

  let cardClass = "bg-gradient-to-br from-teal-600/60 to-emerald-600/20 border-teal-100/60 text-teal-800 shadow-xs";
  let progressBg = "bg-gradient-to-r from-teal-600 to-emerald-600";
  let progressTrack = "bg-teal-50";
  let pillClass = "text-teal-800 bg-teal-50 border-teal-150/50";
  let headerIcon = "🤸";

  if (areaCode === "NHAN_THUC") {
    cardClass = "bg-gradient-to-br from-amber-50/60 to-amber-600/20 border-amber-100/60 text-amber-900 shadow-xs";
    progressBg = "bg-gradient-to-r from-amber-400 to-amber-600";
    progressTrack = "bg-amber-50";
    pillClass = "text-slate-800 bg-amber-50 border-amber-150/50";
    headerIcon = "🧩";
  } else if (areaCode === "NGON_NGU") {
    cardClass = "bg-gradient-to-br from-sky-50/60 to-emerald-600/20 border-sky-100/60 text-sky-900 shadow-xs";
    progressBg = "bg-gradient-to-r from-sky-400 to-emerald-600";
    progressTrack = "bg-sky-50";
    pillClass = "text-sky-700 bg-sky-50 border-sky-150/50";
    headerIcon = "🗣️";
  } else if (areaCode === "TINH_CAM_XH_TM") {
    cardClass = "bg-gradient-to-br from-rose-50/60 to-teal-50/20 border-rose-100/60 text-rose-900 shadow-xs";
    progressBg = "bg-gradient-to-r from-rose-400 to-teal-400";
    progressTrack = "bg-rose-50";
    pillClass = "text-slate-800 bg-rose-50 border-rose-150/50";
    headerIcon = "🎨";
  }

  return (
    <div className={`border rounded-xl p-2.5 space-y-1.5 transition-all hover:scale-[1.01] hover:shadow-xs ${cardClass}`}>
      <div className="flex items-center justify-between text-[11px] font-black pb-1 border-b border-white/60">
        <span className="flex items-center gap-1">
          <span>{headerIcon}</span>
          <span>{name} ({areaScores.length})</span>
        </span>
        <span className={`px-1 rounded border leading-none font-bold text-[8px] ${pillClass}`}>
          {pct}%
        </span>
      </div>
      
      <div className={`w-full h-1 rounded-full overflow-hidden border border-slate-350/10 ${progressTrack}`}>
        <div className={`h-full rounded-full ${progressBg}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="flex items-center justify-between gap-1 text-[8px] font-black leading-none">
        <span className="text-slate-800 flex items-center gap-0.5">
          <span className="w-1 h-1 rounded-full bg-emerald-500" /> {datCount}
        </span>
        {khongDatCount > 0 && (
          <span className="text-slate-800 flex items-center gap-0.5">
            <span className="w-1 h-1 rounded-full bg-rose-500" /> {khongDatCount}
          </span>
        )}
        {chuaDanhGiaCount > 0 && (
          <span className="text-slate-500 flex items-center gap-0.5">
            <span className="w-1 h-1 rounded-full bg-slate-400" /> {chuaDanhGiaCount}
          </span>
        )}
      </div>
    </div>
  );
};


const isStudentHocThu = (s: any): boolean => {
  if (!s) return false;
  const gResult = s.generalResult || "";
  const bgh = s.bghApprovalStatus || "";
  const gdcs = s.gdcsApprovalStatus || "";
  const devAssess = s.devAssessmentResult || "";
  const admResult = s.admissionResult || "";

  const isTrialText = (val: string) => {
    const v = val.toUpperCase();
    return v === "DAT_HOC_THU" || v === "HOC_THU" || v.includes("HỌC TRẢI NGHIỆM") || v.includes("HỌC THỬ") || v.includes("HOC_THU") || v.includes("HOC THU");
  };

  return isTrialText(gResult) || isTrialText(bgh) || isTrialText(gdcs) || isTrialText(devAssess) || isTrialText(admResult);
};

export function XetDuyetMamNonClient({ academicYears, campuses, giaoVuCSUsers, grades: gradesProp, teachers, departments, currentUser, rolePermissions = [], classes = [] }: { academicYears: AcademicYear[]; campuses: Camp[]; giaoVuCSUsers: any[]; grades: string[]; teachers: any[]; departments: any[]; currentUser: any; rolePermissions?: any[]; classes?: any[]; }) {
  const grades = gradesProp && gradesProp.length > 0 ? gradesProp : ["12 đến 18 tháng", "18 đến 24 tháng", "24 đến 36 tháng", "Mẫu giáo bé", "Mẫu giáo nhỡ", "Mẫu giáo lớn"];
  const criteriaGrades = ["12 đến 18 tháng", "18 đến 24 tháng", "24 đến 36 tháng", "3 đến 4 tuổi", "4 đến 5 tuổi", "5 đến 6 tuổi"];

  const userRole = (currentUser?.role || "").toUpperCase();
  const isSystemAdmin = isSuperAdminRole(userRole) || isKtdbclEntranceRole(userRole);
  const isGiaoVuOrTuVan = isGiaoVuEntranceRole(userRole) || isTuVanEntranceRole(userRole);
  const isBGHUser = !isGiaoVuOrTuVan && (isSystemAdmin || ["BGH MN", "BGH_MN", "BGH_MAM_NON", "BGH MẦM NON", "BGH MÂM NON", "BGH", "BGH_CS"].includes(userRole) ||
    (Array.isArray(rolePermissions) && rolePermissions.some((p: any) => (p.module === "XDKQ_MAM_NON" || p.module === "XET_DUYET_MAM_NON" || p.module === "XET_DUYET_KET_QUA") && p.canUpdate)));
  const isGDCSUser = !isGiaoVuOrTuVan && isGdcsOrBghEntranceRole(userRole) && !["BGH MN", "BGH_MN", "BGH_MAM_NON", "BGH MẦM NON", "BGH MÂM NON"].includes(userRole);
  const isCampusScoped = isCampusScopedEntranceRole(userRole) && (currentUser?.campusIds?.length || 0) > 0;

  const filteredCampuses = useMemo(() => {
    return campuses.filter(c => !isCampusScoped || currentUser?.campusIds?.includes(c.id));
  }, [campuses, isCampusScoped, currentUser]);

  const showBghSection = true;
  const showGdcsSection = true;

  const getPreschoolRowWorkflowState = (s: any) => {
    const bghRaw = String(s.bghApprovalStatus || "").trim().toUpperCase();
    const gdcsRaw = String(s.gdcsApprovalStatus || "").trim().toUpperCase();
    const generalRaw = String(s.generalResult || "").trim().toUpperCase();
    const admRaw = String(s.admissionResult || "").trim().toUpperCase();
    const probRes = String(s.probationaryResult || "").trim().toUpperCase();
    const probBgh = String(s.probationaryBghStatus || "").trim().toUpperCase();

    const isPassToken = (v: string) =>
      v === "DAT" ||
      v === "ĐẠT" ||
      v === "DE_XUAT_DAT" ||
      v === "DAT_MIEN_HOC_THU" ||
      v === "MIEN_HOC_THU" ||
      v === "MIEN_HT" ||
      v.includes("MIỄN HT") ||
      v.includes("MIEN HT") ||
      v.includes("MIỄN HỌC TRẢI NGHIỆM") || v.includes("MIỄN HỌC THỬ") ||
      v.includes("MIEN_HOC_THU");

    const isTrialToken = (v: string) =>
      !isPassToken(v) &&
      (v === "HEN_TRAI_NGHIEM" ||
        v === "DAT_HOC_THU" ||
        v === "HOC_THU" ||
        v === "HOC_THU_LAI" ||
        v.includes("HỌC TRẢI NGHIỆM") || v.includes("HỌC THỬ") ||
        v.includes("HOC_THU") ||
        v.includes("TRẢI NGHIỆM"));

    const isBghDirectPass = isPassToken(bghRaw);
    const isBghDirectToB10 = isBghDirectPass || bghRaw === "DE_XUAT_CHUA_DAT";
    const isBghPsy = bghRaw === "CAN_PV_TAM_LY";
    const isBghTrial = isTrialToken(bghRaw);
    const isExemptTrial =
      isBghDirectPass ||
      (!isBghTrial && !isBghPsy && (isPassToken(gdcsRaw) || isPassToken(generalRaw) || isPassToken(admRaw)));

    const hasTrialAssignment = Boolean(s.probationaryTeacher || s.probationaryClass);
    const hasTrialData = Boolean(isBghTrial || hasTrialAssignment || probRes || probBgh);
    const isTrialPassed = probBgh === "DAT";

    // Chỉ mở nút GĐCS xét duyệt khi:
    // 1. BGH MN chọn Đề xuất Đạt / Đề xuất Chưa đạt trình B10 (hoặc Miễn học trải nghiệm), HOẶC
    // 2. Đã qua luồng Học trải nghiệm / Trải nghiệm và BGH duyệt kết quả học trải nghiệm = Đạt, HOẶC
    // 3. GĐCS đã có kết quả duyệt trước đó
    const canGdcsApprove = Boolean(gdcsRaw || isBghDirectToB10 || isTrialPassed);

    let pendingReason = "";
    if (!canGdcsApprove) {
      if (!bghRaw) {
        pendingReason = "Chờ BGH MN duyệt";
      } else if (isBghPsy) {
        pendingReason = "Chờ PV tâm lý (B7A)";
      } else if (isBghTrial) {
        if (!hasTrialAssignment) pendingReason = "Chờ phân công HTN";
        else if (!probRes) pendingReason = "Đang học trải nghiệm";
        else if (!probBgh) pendingReason = "Chờ duyệt KQ HTN";
        else pendingReason = "KQ học trải nghiệm chưa đạt";
      } else {
        pendingReason = "Cần xử lý / trao đổi";
      }
    }

    return {
      bghRaw,
      gdcsRaw,
      probRes,
      probBgh,
      isBghDirectPass,
      isBghTrial,
      isExemptTrial,
      hasTrialAssignment,
      hasTrialData,
      isTrialPassed,
      canGdcsApprove,
      pendingReason,
    };
  };

  const renderApprovalCell = (s: any, isBGH: boolean) => {
    const status = isBGH ? s.bghApprovalStatus : s.gdcsApprovalStatus;
    const comment = isBGH ? s.bghApprovalComment : s.gdcsApprovalComment;
    const user = isBGH ? s.bghApprovalUser : s.gdcsApprovalUser;
    const onOpen = () => openEvaluation(s);
    const onNotify = () => sendApprovalNotification(s.id, isBGH ? "BGH_MN" : "GDCS");
    const label = isBGH ? "BGH MN" : "GĐCS";

    if (status) {
      const initials = user ? user.split(" ").map((w: string) => w[0]).join("").substring(0, 2).toUpperCase() : (isBGH ? "BGH" : "GD");
      return (
        <div
          onClick={onOpen}
          className="cursor-pointer hover:bg-[#F0FDFA]/60 p-2 rounded-xl border border-slate-200 hover:border-[#008B85]/50 transition-all w-full flex flex-col gap-1.5 bg-white shadow-2xs"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[10px] font-semibold text-slate-500">{label}</span>
            {getStatusBadge(status)}
          </div>
          {comment && (
            <div className="text-[10px] text-slate-500 leading-tight italic truncate max-w-[136px]" title={comment}>
              "{comment}"
            </div>
          )}
          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100">
            <div className="w-5 h-5 rounded-full bg-[#003B3A]/10 flex items-center justify-center text-[9px] font-bold text-[#003B3A] shrink-0">
              {initials}
            </div>
            <span className="text-[10px] text-slate-600 font-medium truncate max-w-[104px]" title={user || ""}>{user || "—"}</span>
          </div>
        </div>
      );
    }

    // Cột 3. GĐCS duyệt: nếu chưa đạt điều kiện chuyển GĐCS thì hiển thị trạng thái Đang xử lý
    if (!isBGH) {
      const wf = getPreschoolRowWorkflowState(s);
      if (!wf.canGdcsApprove) {
        return (
          <div className="flex flex-col items-start gap-1 p-2 rounded-xl border border-amber-200/80 bg-amber-50/60 w-full">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800">
              <Clock className="w-3 h-3 text-amber-600 shrink-0" />
              Đang xử lý
            </span>
            <span className="text-[10px] text-amber-700/90 leading-snug">
              {wf.pendingReason}
            </span>
          </div>
        );
      }
    }

    return (
      <div className="flex items-center gap-1.5 w-full justify-between">
        <button
          onClick={onOpen}
          className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#008B85] hover:bg-[#00736E] active:scale-[0.98] rounded-lg transition-all shadow-2xs cursor-pointer"
        >
          Xét duyệt
        </button>
        <button
          disabled={sendingNotifyId === s.id}
          onClick={onNotify}
          className="p-1.5 text-slate-500 hover:text-[#003B3A] hover:bg-[#F0FDFA] active:scale-[0.98] rounded-lg transition-all border border-slate-200 cursor-pointer"
          title={isBGH ? "Gửi email yêu cầu BGH Mầm non duyệt" : "Gửi email yêu cầu GĐCS duyệt"}
        >
          {sendingNotifyId === s.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
        </button>
      </div>
    );
  };

  const getGdcsRoleCode = (campusName: string | undefined) => {
    if (!campusName) return "GĐCS";
    if (campusName.startsWith("CS")) {
      const num = campusName.substring(2);
      return `GĐCS${num}`;
    }
    return `GĐCS (${campusName})`;
  };

  const getGdcsLabel = (campusName: string | undefined) => {
    if (!campusName) return "GIÁM ĐỐC CƠ SỞ";
    if (campusName.startsWith("CS")) {
      const num = campusName.substring(2);
      return `GIÁM ĐỐC CƠ SỞ ${num} (GĐCS${num})`;
    }
    return `GIÁM ĐỐC CƠ SỞ (${campusName})`;
  };

  const [tab, setTab] = useState("devAssess");
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isInvitation, setIsInvitation] = useState(true);
  const [isCommitment, setIsCommitment] = useState(false);
  const [selectedReportStudent, setSelectedReportStudent] = useState<any>(null);

  // States for B6/B9A Routing & standalone B7A Psychology Screening inside Evaluation Modal
  const [evalNeedPsyB7A, setEvalNeedPsyB7A] = useState(false);
  const [evalPsyDeptId, setEvalPsyDeptId] = useState("");
  const [evalPsyTeacherId, setEvalPsyTeacherId] = useState("");
  const [evalTrialGrade, setEvalTrialGrade] = useState("");
  const [evalTrialTeacher, setEvalTrialTeacher] = useState("");
  const [evalTrialClass, setEvalTrialClass] = useState("");
  const [evalTrialPeriod, setEvalTrialPeriod] = useState(() => addBusinessDays(new Date(), 2).toISOString().slice(0, 16));
  const [evalTrialParentNote, setEvalTrialParentNote] = useState("");

  // States for "Yêu cầu bổ sung phiếu trước khi Duyệt" inside Evaluation Modal
  const [supplementPanelOpen, setSupplementPanelOpen] = useState(false);
  const [supplementMissingCriteria, setSupplementMissingCriteria] = useState(true);
  const [supplementMissingComment, setSupplementMissingComment] = useState(true);
  const [supplementMissingMedical, setSupplementMissingMedical] = useState(false);
  const [supplementResetBgh, setSupplementResetBgh] = useState(true);
  const [supplementNote, setSupplementNote] = useState("");
  const [supplementExtraEmails, setSupplementExtraEmails] = useState("");
  const [sendingSupplementReq, setSendingSupplementReq] = useState(false);

  // States for 'PCGV ĐG Học trải nghiệm' Modal (kèm mẫu phiếu đánh giá, KQ học trải nghiệm & Sàng lọc tâm lý)
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignStudent, setAssignStudent] = useState<any>(null);
  const [assignCampusId, setAssignCampusId] = useState("");
  const [assignGrade, setAssignGrade] = useState("");
  const [assignClassId, setAssignClassId] = useState("");
  const [assignTeacherId, setAssignTeacherId] = useState("");
  const [assignPeriod, setAssignPeriod] = useState("");
  const [assignLoadingForm, setAssignLoadingForm] = useState(false);
  const [assignDevAreas, setAssignDevAreas] = useState<DevArea[]>([]);
  const [assignInitialScores, setAssignInitialScores] = useState<Record<string, { result: string; note: string }>>({});
  const [assignTrialScores, setAssignTrialScores] = useState<Record<string, { result: string; note: string }>>({});
  const [assignTrialResult, setAssignTrialResult] = useState("");
  const [assignTrialComment, setAssignTrialComment] = useState("");
  const [assignTrialBghStatus, setAssignTrialBghStatus] = useState("");
  const [assignTrialBghComment, setAssignTrialBghComment] = useState("");
  const [assignPsyScreening, setAssignPsyScreening] = useState(false);
  const [assignPsychologistId, setAssignPsychologistId] = useState("");
  const [assignPsyCriteriaMap, setAssignPsyCriteriaMap] = useState<Record<string, boolean>>({});
  const [assignSendPsyEmail, setAssignSendPsyEmail] = useState(true);
  const [assignPsyMeta, setAssignPsyMeta] = useState<{
    emailSentAt?: string | null;
    status?: string;
    confirmedAt?: string | null;
    feedback?: string;
    conclusion?: string;
    psychologistEmail?: string;
    psychologistName?: string;
  }>({});
  const [savingAssignment, setSavingAssignment] = useState(false);

  // States for Email Congrats Checklist modal
  const [isEmailCongratsModalOpen, setIsEmailCongratsModalOpen] = useState(false);
  const [emailCongratsStudent, setEmailCongratsStudent] = useState<any>(null);
  const [emailCongratsRecipients, setEmailCongratsRecipients] = useState<any[]>([]);
  const [emailCongratsLoading, setEmailCongratsLoading] = useState(false);
  const [emailCongratsSending, setEmailCongratsSending] = useState(false);
  const [emailCongratsAdditionalNote, setEmailCongratsAdditionalNote] = useState("");

  // States for Batch Email Congrats modal
  const [isBatchEmailCongratsModalOpen, setIsBatchEmailCongratsModalOpen] = useState(false);
  const [batchEmailCongratsStudents, setBatchEmailCongratsStudents] = useState<any[]>([]);
  const [batchEmailCongratsRoles, setBatchEmailCongratsRoles] = useState<string[]>(["Tư vấn", "Giáo vụ", "Tổ/Môn", "GĐCS", "BGH"]);
  const [batchEmailCongratsAdditionalNote, setBatchEmailCongratsAdditionalNote] = useState("");
  const [batchEmailCongratsSending, setBatchEmailCongratsSending] = useState(false);

  const openEmailCongratsModal = async (student: any) => {
    setEmailCongratsStudent(student);
    setIsEmailCongratsModalOpen(true);
    setEmailCongratsLoading(true);
    setEmailCongratsAdditionalNote("");
    setEmailCongratsRecipients([]);
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "GET_CAMPUS_RECIPIENTS", studentId: student.id })
      });
      const data = await res.json();
      if (data.success) {
        setEmailCongratsRecipients(data.recipients || []);
      } else {
        alert("Không thể tải danh sách người nhận: " + (data.error || "Lỗi không xác định"));
      }
    } catch (err: any) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setEmailCongratsLoading(false);
    }
  };

  const handleSendCongratsEmail = async () => {
    const selectedEmails = emailCongratsRecipients
      .filter((r: any) => r.checked)
      .map((r: any) => r.email);

    if (selectedEmails.length === 0) {
      alert("Vui lòng chọn ít nhất một người nhận email.");
      return;
    }

    setEmailCongratsSending(true);
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_CONGRATS_EMAIL",
          studentId: emailCongratsStudent.id,
          recipients: selectedEmails,
          additionalNote: emailCongratsAdditionalNote
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(`Gửi email chúc mừng thành công tới ${data.sentCount} người nhận!`);
        setIsEmailCongratsModalOpen(false);
      } else {
        alert("Gửi email thất bại: " + (data.error || "Lỗi không xác định"));
      }
    } catch (err: any) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setEmailCongratsSending(false);
    }
  };

  const handleRecipientCheckChange = (index: number, checked: boolean) => {
    const updated = [...emailCongratsRecipients];
    updated[index].checked = checked;
    setEmailCongratsRecipients(updated);
  };

  const openBatchEmailCongratsModal = () => {
    const eligible = studentSummaries.filter((s: any) => {
      const result = (s.admissionResult || "").toUpperCase();
      return result.includes("MIỄN HỌC TRẢI NGHIỆM") || result.includes("MIỄN HỌC THỬ") || result.includes("MIEN_HOC_THU") || s.probationaryResult === "DAT";
    }).map((s: any) => {
      const isPassed = (s.probationaryResult === "DAT" || (s.admissionResult || "").toUpperCase().includes("MIỄN") || (s.admissionResult || "").toUpperCase().includes("MIEN"));
      return {
        ...s,
        admissionResult: s.probationaryResult === "DAT" ? "Đạt - Sau học trải nghiệm" : isPassed ? "Đạt - Miễn học trải nghiệm" : "Chưa duyệt"
      };
    });

    if (eligible.length === 0) {
      alert("Không có học sinh nào đạt yêu cầu nhập học để gửi thư chúc mừng trong danh sách hiện tại.");
      return;
    }

    const activeBatchName = cBatchId ? (periods.flatMap((p: any) => p.batches || []).find((b: any) => b.id === cBatchId)?.name || "Đợt khảo sát") : "Tất cả các đợt";
    const activePeriodName = periods.find((p: any) => p.id === cPeriodId)?.name || "Kỳ khảo sát";

    setRecipientEmail([campusEmails.giaovu, campusEmails.gdcs, campusEmails.bghmn, campusEmails.tuyensinh].filter(Boolean).join(", "));
    setCcEmail("");
    setEmailSubject("[Thư chúc mừng] Kết quả Khảo sát đầu vào Mầm non - Kỳ: " + activePeriodName + " - Đợt: " + activeBatchName);
    setEmailStudents(eligible);
    setEmailResult(null);
    setAttachLetters(true);
    setIsEmailModalOpen(true);
  };

  const handleSendBatchCongratsEmail = async () => {
    const selectedStudentIds = batchEmailCongratsStudents
      .filter((s: any) => s.checked)
      .map((s: any) => s.id);

    if (selectedStudentIds.length === 0) {
      alert("Vui lòng chọn ít nhất một học sinh để gửi email.");
      return;
    }

    if (batchEmailCongratsRoles.length === 0) {
      alert("Vui lòng chọn ít nhất một vai trò nhận thư chúc mừng.");
      return;
    }

    setBatchEmailCongratsSending(true);
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_BATCH_CONGRATS_EMAIL",
          studentIds: selectedStudentIds,
          roles: batchEmailCongratsRoles,
          additionalNote: batchEmailCongratsAdditionalNote
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(`Gửi email chúc mừng hàng loạt thành công! Đã gửi ${data.sentCount} email.`);
        setIsBatchEmailCongratsModalOpen(false);
      } else {
        alert("Gửi email hàng loạt thất bại: " + (data.error || "Lỗi không xác định"));
      }
    } catch (err: any) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setBatchEmailCongratsSending(false);
    }
  };

  const handleCheckboxChange = (group: 'tuvan' | 'giaovu' | 'gdcs' | 'bghmn' | 'cc', cs?: string) => {
    setCheckedEmails(prev => {
      const nextChecked = { ...prev };
      if (group === 'cc') {
        nextChecked.cc = !prev.cc;
      } else if (cs) {
        if (prev[group].includes(cs)) {
          nextChecked[group] = prev[group].filter(item => item !== cs);
        } else {
          nextChecked[group] = [...prev[group], cs];
        }
      }
      
      const selectedEmails: string[] = [];
      nextChecked.tuvan.forEach(c => selectedEmails.push(EMAIL_MAP.tuvan[c as keyof typeof EMAIL_MAP.tuvan]));
      nextChecked.giaovu.forEach(c => selectedEmails.push(EMAIL_MAP.giaovu[c as keyof typeof EMAIL_MAP.giaovu]));
      nextChecked.gdcs.forEach(c => selectedEmails.push(EMAIL_MAP.gdcs[c as keyof typeof EMAIL_MAP.gdcs]));
      nextChecked.bghmn.forEach(c => selectedEmails.push(EMAIL_MAP.bghmn[c as keyof typeof EMAIL_MAP.bghmn]));
      if (nextChecked.cc) {
        selectedEmails.push(EMAIL_MAP.cc);
      }
      
      const currentEmails = recipientEmail.split(',').map(e => e.trim()).filter(Boolean);
      const manualEmails = currentEmails.filter(e => !allMapEmails.includes(e));
      
      const finalEmails = [...manualEmails, ...selectedEmails];
      
      setRecipientEmail(finalEmails.join(', '));
      return nextChecked;
    });
  };

  const handleRecipientEmailChange = (val: string) => {
    setRecipientEmail(val);
    const emailsList = val.split(',').map(e => e.trim()).filter(Boolean);
    const parsedChecked = {
      tuvan: [] as string[],
      giaovu: [] as string[],
      gdcs: [] as string[],
      bghmn: [] as string[],
      cc: false
    };
    
    emailsList.forEach(email => {
      Object.entries(EMAIL_MAP.tuvan).forEach(([cs, addr]) => {
        if (addr === email) parsedChecked.tuvan.push(cs);
      });
      Object.entries(EMAIL_MAP.giaovu).forEach(([cs, addr]) => {
        if (addr === email) parsedChecked.giaovu.push(cs);
      });
      Object.entries(EMAIL_MAP.gdcs).forEach(([cs, addr]) => {
        if (addr === email) parsedChecked.gdcs.push(cs);
      });
      Object.entries(EMAIL_MAP.bghmn).forEach(([cs, addr]) => {
        if (addr === email) parsedChecked.bghmn.push(cs);
      });
      if (email === EMAIL_MAP.cc) parsedChecked.cc = true;
    });
    
    setCheckedEmails(parsedChecked);
  };

  const handleSendBatchApprovalEmail = async () => {
    const activeBatch = periods.flatMap(p => p.batches || []).find(b => b.id === rptBatchId);
    if (!activeBatch) return;

    // Resolve GDCS email using campus lookup logic
    const periodCampusId = periods.find(p => p.id === rptPeriodId)?.campusId;
    const batchCampusId = activeBatch?.campusId;
    let targetCampusId = batchCampusId || periodCampusId;
    
    if (!targetCampusId) {
      const fullNameStr = `${activeBatch?.name || ""} ${periods.find(p => p.id === rptPeriodId)?.name || ""}`;
      const matchedCampus = campuses.find(c => 
        fullNameStr.includes(c.campusCode || "") || 
        fullNameStr.includes(c.campusName || "") ||
        (c.campusCode === "CS3" && fullNameStr.includes("CS3")) ||
        (c.campusCode === "CS1" && fullNameStr.includes("CS1")) ||
        (c.campusCode === "CS2" && fullNameStr.includes("CS2"))
      );
      if (matchedCampus) {
        targetCampusId = matchedCampus.id;
      }
    }

    const campusObj = campuses.find(c => c.id === targetCampusId);
    const campusName = campusObj?.campusName || activeBatch?.name?.split("|")[1]?.trim() || "Cơ sở";
    const gdcsEmail = (campusObj?.campusCode && EMAIL_MAP.gdcs[campusObj.campusCode as keyof typeof EMAIL_MAP.gdcs]) 
      || EMAIL_MAP.gdcs.CS1;

    const activePeriodObj = periods.find(p => p.id === rptPeriodId);
    const isOpenDay = activePeriodObj?.name?.toLowerCase().includes("open day");
    let confirmMsg = "";
    if (isOpenDay) {
      confirmMsg = `Kỳ khảo sát Open Day sẽ tự động gửi email thông báo xét duyệt đến Giám đốc của từng Cơ sở đăng ký của học sinh trong Đợt khảo sát mầm non "${activeBatch.name}". Bạn có chắc chắn muốn gửi?`;
    } else {
      confirmMsg = `Gửi email thông báo cho GĐCS cơ sở ${campusName} để xét duyệt Đợt khảo sát mầm non "${activeBatch.name}"?\nEmail nhận: ${gdcsEmail}`;
    }

    const confirmSend = window.confirm(confirmMsg);
    if (!confirmSend) return;

    setSendingBatchEmail(true);
    try {
      const res = await fetch("/api/admin/send-batch-approval-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          periodId: rptPeriodId,
          batchId: rptBatchId,
          gdcsEmail: gdcsEmail,
          isPreschool: true
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.groupedSent) {
          const sentDetails = Object.entries(data.groupedSent).map(([email, count]) => `${email} (${count} học sinh)`).join("\n");
          alert(`Đã gửi email thông báo xét duyệt Đợt khảo sát mầm non thành công đến các GĐCS:\n${sentDetails}`);
        } else {
          alert(`Đã gửi email thông báo xét duyệt Đợt khảo sát mầm non thành công đến GĐCS: ${gdcsEmail}!`);
        }
      } else {
        alert("Có lỗi xảy ra: " + (data.error || "Không rõ nguyên nhân"));
      }
    } catch (err) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setSendingBatchEmail(false);
    }
  };

  const handleOpenEmailModal = () => {
    const targetStudents = studentSummaries.filter(s => {
      const result = (s.admissionResult || "").toUpperCase();
      return result.includes("MIỄN HỌC TRẢI NGHIỆM") || result.includes("MIỄN HỌC THỬ") || result.includes("MIEN_HOC_THU") || s.probationaryResult === "DAT";
    }).map(s => {
      // normalize fields for route quick report list
      const isPassed = (s.probationaryResult === "DAT" || (s.admissionResult || "").toUpperCase().includes("MIỄN") || (s.admissionResult || "").toUpperCase().includes("MIEN"));
      return {
        ...s,
        admissionResult: s.probationaryResult === "DAT" ? "Đạt - Sau học trải nghiệm" : isPassed ? "Đạt - Miễn học trải nghiệm" : "Chưa duyệt"
      };
    });
    
    const activeBatchName = cBatchId ? (periods.flatMap(p => p.batches || []).find(b => b.id === cBatchId)?.name || "Đợt khảo sát") : "Tất cả các đợt";
    const activePeriodName = periods.find(p => p.id === cPeriodId)?.name || "Kỳ khảo sát";
    
    const targetCampuses = ['CS1', 'CS2', 'CS3', 'CS4', 'CS5'];
    const defaultChecked = {
      tuvan: [...targetCampuses],
      giaovu: [...targetCampuses],
      gdcs: [...targetCampuses],
      bghmn: [...targetCampuses],
      cc: true
    };
    
    const initialEmailsSet = new Set();
    const userEmail = currentUser?.email || "ktdbcl@skylineschool.edu.vn";
    userEmail.split(',').map(e => e.trim()).filter(Boolean).forEach(e => initialEmailsSet.add(e));
    
    targetCampuses.forEach(cs => {
      if (EMAIL_MAP.tuvan[cs]) initialEmailsSet.add(EMAIL_MAP.tuvan[cs]);
      if (EMAIL_MAP.giaovu[cs]) initialEmailsSet.add(EMAIL_MAP.giaovu[cs]);
      if (EMAIL_MAP.gdcs[cs]) initialEmailsSet.add(EMAIL_MAP.gdcs[cs]);
      if (EMAIL_MAP.bghmn[cs]) initialEmailsSet.add(EMAIL_MAP.bghmn[cs]);
    });
    initialEmailsSet.add(EMAIL_MAP.cc);
    
    const finalInitialEmails = Array.from(initialEmailsSet).join(', ');
    
    setRecipientEmail(finalInitialEmails);
    setEmailSubject(`[Báo cáo nhanh] Kết quả Khảo sát đầu vào Mầm non - Kỳ: ${activePeriodName} - Đợt: ${activeBatchName}`);
    setEmailStudents(targetStudents);
    setEmailResult(null);
    setAttachLetters(true);
    setCheckedEmails(defaultChecked);
    setIsEmailModalOpen(true);
  };

  const getHtml2Pdf = async () => {
    if (typeof window !== "undefined" && (window as any).html2pdf) {
      return (window as any).html2pdf;
    }
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = "https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js";
      script.onload = () => {
        if ((window as any).html2pdf) resolve((window as any).html2pdf);
        else reject(new Error("html2pdf failed to load"));
      };
      script.onerror = () => reject(new Error("Failed to load html2pdf script"));
      document.head.appendChild(script);
    });
  };

  const generatePdfBase64 = async (html2pdf: any, docHtml: string, opt: any) => {
    const styleElements = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'));
    const detachedElements: any[] = [];
    styleElements.forEach((el: any) => {
      const parent = el.parentNode;
      if (parent) {
        try {
          parent.removeChild(el);
          detachedElements.push({ element: el, parent });
        } catch (err) {
          console.error("Failed to detach style el:", err);
        }
      }
    });

    try {
      const pdfBase64 = await html2pdf().from(docHtml).set(opt).outputPdf('datauristring');
      return pdfBase64;
    } finally {
      detachedElements.forEach(({ element, parent }) => {
        if (parent) {
          try {
            parent.appendChild(element);
          } catch (e) {
            console.error("Failed to re-attach style el:", e);
          }
        }
      });
    }
  };

  const buildPreschoolLetterHtml = (student: any, config: any, isCommitmentFlag: boolean = false, isInvitationFlag: boolean = false) => {
    const rawGrade = student?.grade || "Nát";
    const renderedContent = (config.content || (isInvitationFlag ? defaultPreschoolInvitation : isCommitmentFlag ? defaultPreschoolCommitment : defaultPreschoolCongratulations))
      .replace(/\{\{fullName\}\}/g, student?.fullName || "")
      .replace(/\{\{grade\}\}/g, rawGrade)
      .replace(/\{\{admissionCampus\}\}/g, student?.admissionCampus || "")
      .replace(/\{\{signatureName\}\}/g, student?.signatureName || config.directorName || "Trần Thị Thanh");

    const paragraphs = renderedContent.split("\n").filter(Boolean);
    const bodyHtml = paragraphs.map((para) => {
      const isList = /^\s*[\d•\-*]+/.test(para);
      return isList 
        ? '<p style="padding-left: 24px; font-weight: bold; color: #374151; margin: 4px 0;">' + para + '</p>' 
        : '<p style="text-indent: 10mm; margin: 0 0 14px 0; text-align: justify; text-justify: inter-word; line-height: 1.6; font-size: 13.5pt;">' + para + '</p>';
    }).join("");

    const greetingHtml = isInvitationFlag 
      ? 'Kính gửi Quý Phụ huynh và em <strong style="font-weight: bold; color: #0f172a;">' + student.fullName + '</strong>,'
      : 'Thân gửi con <strong style="font-weight: bold; color: #0f172a;">' + student.fullName + '</strong>,';

    const getImgTag = (src: string, className: string, style: string = "", alt: string = "") => {
      if (!src) return "";
      const cors = src.startsWith("data:") ? "" : ' crossorigin="anonymous"';
      const styleAttr = style ? ' style="' + style + '"' : "";
      const altAttr = alt ? ' alt="' + alt + '"' : "";
      return '<img class="' + className + '"' + cors + ' src="' + src + '"' + styleAttr + altAttr + ' />';
    };

    const logoHtml = config.logo 
      ? getImgTag(config.logo, "logo-img", "max-height: 48px; object-fit: contain;", "Logo") 
      : '<svg class="logo-svg" style="height: 48px; fill: #48BFE3;" viewBox="0 0 260 50"><text x="0" y="38" font-family="Arial, sans-serif" font-weight="900" font-size="34" letter-spacing="-1">SKY-LINE</text><circle cx="178" cy="26" r="6" /></svg>';

    const signatureHtml = config.signature 
      ? getImgTag(config.signature, "signature-img", "max-height: 60px; object-fit: contain; margin: 8px 0;", "Signature") 
      : '<svg style="height: 60px; max-height: 60px;" viewBox="0 0 100 40" width="120"><path d="M10,25 Q30,5 50,20 T90,15 M30,12 Q45,28 60,8" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/></svg>';
    
    const effCampus = student.admissionCampus;
    const campusObj = campuses.find((c: any) => c.id === effCampus || c.campusName === effCampus || c.campusCode === effCampus);
    const campusCodeStr = (campusObj ? campusObj.campusCode || campusObj.campusName : effCampus || "").toUpperCase();
    const studentSchoolNameLocal = campusCodeStr.includes("HILL") ? "TRƯỜNG MẦM NON SKY-LINE HILL" : "TRƯỜNG MẦM NON SKY-LINE";
    
    const d = new Date();
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    const formattedLetterDateStr = `Đà Nẵng, ngày ${day} tháng ${month} năm ${year}`;

    const campusTitleSuffixStr = (campusCodeStr.includes("CS1") || campusCodeStr.includes("RIVERSIDE")) ? "RIVERSIDE"
      : (campusCodeStr.includes("CS2") || campusCodeStr.includes("CENTRAL")) ? "CENTRAL"
      : (campusCodeStr.includes("CS3") || campusCodeStr.includes("GLOBAL")) ? "GLOBAL"
      : (campusCodeStr.includes("CS4") || campusCodeStr.includes("HILL")) ? "HILL"
      : (campusCodeStr.includes("CS5") || campusCodeStr.includes("BEACH")) ? "BEACH"
      : campusCodeStr || "GLOBAL";

    const directorName = config.directorName || "Trần Thị Thanh";
    const subTitleTextStr = `GIÁM ĐỐC ĐIỀU HÀNH SKY-LINE ${campusTitleSuffixStr}`;

    const customFooterHtml = config.footer ? getImgTag(config.footer, "footer-img", "width: 100%; max-height: 100px; object-fit: contain;", "Footer") :
      '<div style="width: 100%; font-family: Arial, sans-serif; box-sizing: border-box; text-align: left;">' +
        '<div style="display: flex; align-items: center; gap: 8px; margin-bottom: 8px; width: 100%;">' +
          '<span style="font-weight: bold; color: #48BFE3; white-space: nowrap; text-transform: uppercase; font-size: 9.5pt; letter-spacing: 0.5px;">HỆ THỐNG GIÁO DỤC SKY-LINE</span>' +
          '<div style="flex-grow: 1; border-top: 1px solid rgba(0, 166, 169, 0.7); height: 0; margin-top: 2px;"></div>' +
          '<span style="font-weight: 600; color: #48BFE3; white-space: nowrap; text-transform: lowercase; font-size: 9pt;">www.skylineschool.edu.vn</span>' +
        '</div>' +
        '<div style="display: flex; justify-content: space-between; font-size: 7.5pt; color: #555555; position: relative; width: 100%;">' +
          '<div style="width: 32%; display: flex; flex-direction: column; gap: 4px;">' +
            '<div>' +
              '<p style="font-weight: bold; color: #48BFE3; margin: 0; font-size: 8pt; line-height: 1.25;">SKY-LINE Riverside</p>' +
              '<p style="color: #555555; margin: 2px 0 0 0; line-height: 1.25;">Lô A2.4 Trần Đăng Ninh, Q. Hải Châu, TP. Đà Nẵng</p>' +
            '</div>' +
            '<div>' +
              '<p style="font-weight: bold; color: #48BFE3; margin: 0; font-size: 8pt; line-height: 1.25;">SKY-LINE Central</p>' +
              '<p style="color: #555555; margin: 2px 0 0 0; line-height: 1.25;">Số 48 Nguyễn Du, Q. Hải Châu, TP. Đà Nẵng</p>' +
            '</div>' +
          '</div>' +
          '<div style="width: 32%; display: flex; flex-direction: column; gap: 4px;">' +
            '<div>' +
              '<p style="font-weight: bold; color: #48BFE3; margin: 0; font-size: 8pt; line-height: 1.25;">SKY-LINE Global</p>' +
              '<p style="color: #555555; margin: 2px 0 0 0; line-height: 1.25;">Lô A2 Trần Đăng Ninh, Q. Hải Châu, TP. Đà Nẵng</p>' +
            '</div>' +
            '<div>' +
              '<p style="font-weight: bold; color: #48BFE3; margin: 0; font-size: 8pt; line-height: 1.25;">SKY-LINE Beach</p>' +
              '<p style="color: #555555; margin: 2px 0 0 0; line-height: 1.25;">Số 199 Trần Anh Tông, Q. Thanh Khê, TP. Đà Nẵng</p>' +
            '</div>' +
          '</div>' +
          '<div style="width: 32%; display: flex; flex-direction: column; gap: 4px;">' +
            '<div>' +
              '<p style="font-weight: bold; color: #48BFE3; margin: 0; font-size: 8pt; line-height: 1.25;">SKY-LINE Hill</p>' +
              '<p style="color: #555555; margin: 2px 0 0 0; line-height: 1.25;">Khối Hà My Đông A, Điện Bàn, Quảng Nam</p>' +
            '</div>' +
            '<div style="display: flex; flex-direction: column; line-height: 1.35; font-weight: 600; color: #1e293b;">' +
              '<p style="margin: 0;">(+84.236) 378 7777</p>' +
              '<p style="margin: 0;">(+84.236) 356 8777</p>' +
            '</div>' +
          '</div>' +
          '<div style="position: absolute; right: -4px; top: -4px; width: 50px; height: 38px; pointer-events: none; display: flex; align-items: center; justify-content: center; color: #48BFE3;">' +
            '<svg viewBox="0 0 120 60" style="width: 100%; height: 100%; fill: currentColor;">' +
              '<path d="M 8 26 C 24 32, 50 52, 62 60 C 78 36, 102 16, 118 3 C 95 16, 76 44, 62 62 C 48 46, 25 32, 8 26 Z" />' +
            '</svg>' +
          '</div>' +
        '</div>' +
      '</div>';

    const bgHtml = config.background 
      ? getImgTag(config.background, "print-watermark", "", "Watermark") 
      : '<svg class="print-watermark" style="display: block; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 110mm; height: auto; opacity: 0.04; z-index: 1; pointer-events: none;" viewBox="0 0 100 100"><path fill="#48BFE3" d="M10,80 Q50,40 90,20 Q60,50 10,80 Z" /><path fill="#48BFE3" d="M30,80 Q60,55 90,35 Q65,60 30,80 Z" /></svg>';

    return '<!DOCTYPE html>' +
      '<html>' +
      '<head>' +
        '<meta charset="utf-8">' +
        '<title>' + (config.title || "Tài liệu") + '</title>' +
        '<style>' +
          '@page {' +
            'size: A4 portrait;' +
            'margin: 0mm !important;' +
          '}' +
          'body {' +
            'margin: 0;' +
            'padding: 0;' +
            'background-color: #ffffff;' +
            '-webkit-print-color-adjust: exact !important;' +
            'print-color-adjust: exact !important;' +
            'color-adjust: exact !important;' +
          '}' +
          '.a4-page {' +
            'font-family: "Times New Roman", Times, serif;' +
            'width: 210mm;' +
            'height: 297mm;' +
            'padding: 20mm 20mm 35mm 20mm;' +
            'box-sizing: border-box;' +
            'position: relative;' +
            'display: flex;' +
            'flex-direction: column;' +
            'justify-content: flex-start;' +
            'background-color: #ffffff;' +
            'overflow: hidden;' +
          '}' +
          '.a4-page + .a4-page {' +
            'page-break-before: always !important;' +
            'break-before: page !important;' +
          '}' +
          '.a4-page > div:first-of-type {' +
            'flex: 1 1 auto !important;' +
            'display: flex !important;' +
            'flex-direction: column !important;' +
            'height: auto !important;' +
          '}' +
          'p {' +
            'font-size: 13.5pt;' +
            'line-height: 1.45;' +
            'color: #333333;' +
            'margin: 0 0 14px 0;' +
            'text-align: justify;' +
          '}' +
          'h2 {' +
            'text-align: center;' +
            'font-size: 22pt;' +
            'font-weight: bold;' +
            'color: #0f172a;' +
            'text-transform: uppercase;' +
            'letter-spacing: 2px;' +
            'margin: 16px 0 24px 0;' +
          '}' +
          '.footer-container {' +
            'position: absolute !important;' +
            'bottom: 8mm !important;' +
            'left: 20mm !important;' +
            'right: 20mm !important;' +
            'width: auto !important;' +
            'margin: 0 !important;' +
            'padding: 0 !important;' +
            'z-index: 10;' +
          '}' +
        '</style>' +
      '</head>' +
      '<body>' +
        '<div class="a4-page">' +
          bgHtml +
          '<div style="position: relative; z-index: 10; display: flex; flex-direction: column; flex-grow: 1;">' +
            '<div class="header-container" style="display: flex; flex-direction: column; border-bottom: 1.5px solid #48BFE3; padding-bottom: 8px; margin-bottom: 24px;">' +
              '<div style="display: flex; align-items: center; justify-content: space-between;">' +
                logoHtml +
              '</div>' +
              '<div style="text-align: left; margin-top: 4px;">' +
                '<h4 style="font-family: Arial, sans-serif; font-size: 11pt; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1e293b; margin: 0;">' + (studentSchoolNameLocal || "TRƯỜNG MẦM NON SKY-LINE") + '</h4>' +
              '</div>' +
            '</div>' +
            
            '<h2>' + (config.title || "THƯ CHÚC MỪNG") + '</h2>' +
            
            '<p style="font-size: 14pt; font-style: italic; margin-bottom: 12px; color: #1e293b; text-indent: 0;">' + greetingHtml + '</p>' +
            
            '<div style="flex-grow: 1; font-family: \'Times New Roman\', Times, serif;">' +
              bodyHtml +
            '</div>' +
            
            (isCommitmentFlag ? 
              '<div style="width: 100%; display: flex; justify-content: space-between; margin-top: auto; padding-top: 20px; page-break-inside: avoid; break-inside: avoid;">' +
                '<div style="display: flex; flex-direction: column; align-items: center; text-align: center; width: 45%;">' +
                  '<p style="font-size: 11pt; font-weight: bold; text-transform: uppercase; margin: 0; text-align: center; text-indent: 0; color: #475569;">ĐẠI DIỆN GIA ĐÌNH</p>' +
                  '<p style="font-size: 9pt; font-style: italic; color: #64748b; margin-top: 4px; text-indent: 0;">(Ký và ghi rõ họ tên)</p>' +
                  '<div style="height: 60px; display: flex; align-items: flex-end; justify-content: center; margin: 8px 0;">' +
                    '<span style="font-size: 10pt; color: #cbd5e1; font-style: italic;">Ký tên</span>' +
                  '</div>' +
                '</div>' +
                '<div style="display: flex; flex-direction: column; align-items: center; text-align: center; width: 45%;">' +
                  '<p style="font-size: 12pt; font-style: italic; color: #555555; margin-bottom: 4px; text-align: center; text-indent: 0;">' + formattedLetterDateStr + '</p>' +
                  '<p style="font-size: 11pt; font-weight: bold; text-transform: uppercase; margin: 0; text-align: center; text-indent: 0; color: #0f172a;">TM. HỘI ĐỒNG TUYỂN SINH</p>' +
                  '<p style="font-size: 9pt; font-weight: bold; text-transform: uppercase; color: #475569; margin: 2px 0 0 0; text-align: center; text-indent: 0;">' + subTitleTextStr + '</p>' +
                  '<div style="height: 60px; display: flex; align-items: center; justify-content: center; margin: 8px 0;">' +
                    signatureHtml +
                  '</div>' +
                  '<p style="font-size: 12pt; font-weight: bold; margin: 0; text-align: center; text-indent: 0; color: #1e293b;">' + directorName + '</p>' +
                '</div>' +
              '</div>'
            :
              '<div style="align-self: flex-end; display: flex; flex-direction: column; align-items: center; text-align: center; min-width: 70mm; margin-top: auto; padding-top: 20px; page-break-inside: avoid; break-inside: avoid;">' +
                '<p style="font-size: 12pt; font-style: italic; color: #555555; margin-bottom: 4px; text-align: center; text-indent: 0;">' + formattedLetterDateStr + '</p>' +
                '<p style="font-size: 12pt; font-weight: bold; text-transform: uppercase; margin: 0; text-align: center; text-indent: 0; color: #0f172a;">TM. HỘI ĐỒNG TUYỂN SINH</p>' +
                '<p style="font-size: 10pt; font-weight: bold; text-transform: uppercase; color: #475569; margin: 2px 0 0 0; text-align: center; text-indent: 0;">' + subTitleTextStr + '</p>' +
                '<div style="height: 60px; display: flex; align-items: center; justify-content: center; margin: 8px 0;">' +
                  signatureHtml +
                '</div>' +
                '<p style="font-size: 13pt; font-weight: bold; margin: 0; text-align: center; text-indent: 0; color: #1e293b;">' + directorName + '</p>' +
              '</div>'
            ) +
          '</div>' +
          
          '<div class="footer-container">' +
            customFooterHtml +
          '</div>' +
        '</div>' +
      '</body>' +
      '</html>';
  };


  const getStudentCampusConfig = (student: any, isInvitationFlag: boolean, isCommitmentFlag: boolean) => {
    if (typeof window === "undefined" || !student) return null;
    const effCampus = student.admissionCampus;
    let targetCampus = campuses.find(c => isPreschoolCampusMatch(effCampus, c.campusCode, c.campusName));
    if (!targetCampus && campuses.length > 0) {
      targetCampus = campuses[0];
    }
    if (!targetCampus) return null;
    const typeKey = (isInvitationFlag ? "thu_moi" : isCommitmentFlag ? "cam_ket_hoc_tap" : "thu_chuc_mung") + "_preschool";
    const savedCampus = localStorage.getItem("report_config_" + targetCampus.id + "_" + typeKey);
    const savedGlobal = localStorage.getItem("report_config_global_" + typeKey);
    let campusData: any = {};
    let globalData: any = {};
    if (savedCampus) { try { campusData = JSON.parse(savedCampus); } catch {} }
    if (savedGlobal) { try { globalData = JSON.parse(savedGlobal); } catch {} }
    const mLogo = localStorage.getItem("report_config_master_logo");
    const mBg = localStorage.getItem("report_config_master_background");
    const mFooter = localStorage.getItem("report_config_master_footer");
    const mSig = localStorage.getItem("report_config_master_signature");
    return {
      title: globalData.title || campusData.title || (isInvitationFlag ? "THƯ MỜI" : isCommitmentFlag ? "BẢN CAM KẾT HỌC TẬP" : "THƯ CHÚC MỪNG"),
      logo: mLogo ? mLogo : (globalData.logo || campusData.logo || ""),
      background: mBg ? mBg : (globalData.background || campusData.background || ""),
      content: globalData.content || campusData.content || "",
      footer: mFooter ? mFooter : (globalData.footer || campusData.footer || ""),
      signature: localStorage.getItem("report_config_signature_" + targetCampus.id) || campusData.signature || mSig || "",
      directorName: localStorage.getItem("report_config_director_" + targetCampus.id) || campusData.directorName || targetCampus.manager?.fullName || getCampusDefaultManager(targetCampus.campusName || targetCampus.campusCode || ""),
    };
  };

  const handleSendQuickEmailSubmit = async () => {
    if (!recipientEmail.trim()) {
      alert("Vui lòng nhập email người nhận!");
      return;
    }
    setEmailSending(true);
    setEmailSendingStatus("Đang khởi tạo...");
    setEmailResult(null);
    try {
      const activeBatchName = cBatchId ? (periods.flatMap(p => p.batches || []).find(b => b.id === cBatchId)?.name || "Đợt khảo sát") : "Tất cả các đợt";
      const activePeriodName = periods.find(p => p.id === cPeriodId)?.name || "Kỳ khảo sát";

      const pdfAttachmentsList = [];
      if (attachLetters) {
        const html2pdf = await getHtml2Pdf();
        const eligibleStudents = emailStudents.filter(s => s.admissionResult.includes("Đạt"));
        let currentPdfCount = 0;
        const totalPdfs = eligibleStudents.length;

        for (const s of emailStudents) {
          if (s.admissionResult.includes("Đạt")) {
            const config = getStudentCampusConfig(s, false, false);
            if (config) {
              currentPdfCount++;
              setEmailSendingStatus(`Đang tạo PDF (${currentPdfCount}/${totalPdfs}): Thư chúc mừng - ${s.fullName}`);
              const docHtml = buildPreschoolLetterHtml(s, config, false, false);
              const filename = `Thu_Chuc_Mung_${s.fullName.replace(/\s+/g, '_')}.pdf`;

              const opt = {
                margin: 0,
                filename: filename,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: { scale: 1.8, useCORS: true, logging: false, letterRendering: true },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['avoid-all', 'css'] }
              };

              try {
                const pdfBase64 = await generatePdfBase64(html2pdf, docHtml, opt);
                const base64Data = pdfBase64.split(',')[1];
                
                pdfAttachmentsList.push({
                  filename: filename,
                  base64: base64Data
                });
              } catch (pdfErr) {
                console.error("Client PDF generation failed, falling back to server:", pdfErr);
                pdfAttachmentsList.push({
                  filename: filename,
                  html: docHtml
                });
              }
            }
          }
        }
      }

      setEmailSendingStatus("Đang truyền tải & gửi Email...");

      const res = await fetch("/api/admin/preschool-send-quick-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: recipientEmail,
          cc: ccEmail,
          subject: emailSubject,
          periodName: activePeriodName,
          batchName: activeBatchName,
          students: emailStudents,
          attachLetters: attachLetters,
          pdfAttachments: pdfAttachmentsList
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setEmailResult({ sent: data.sent, error: data.error, html: data.html });
        if (data.sent) {
          alert("Đã gửi email báo cáo nhanh thành công!");
        }
      } else {
        alert("Có lỗi xảy ra: " + (data.error || "Không rõ nguyên nhân"));
      }
    } catch (err) {
      alert("Lỗi kết nối: " + err.message);
    } finally {
      setEmailSending(false);
      setEmailSendingStatus("");
    }
  };

  const handleExportDirectPDFs = async () => {
    const eligibleStudents = emailStudents.filter(s => s.admissionResult.includes("Đạt"));
    if (eligibleStudents.length === 0) {
      alert("Không có bé nào đạt để xuất PDF!");
      return;
    }
    
    setEmailSending(true);
    setEmailSendingStatus("Đang khởi tạo...");
    
    try {
      const html2pdf = await getHtml2Pdf();
      let count = 0;
      const totalPdfs = eligibleStudents.length;

      for (const s of emailStudents) {
        if (s.admissionResult.includes("Đạt")) {
          const config = getStudentCampusConfig(s, false, false);
          if (config) {
            count++;
            setEmailSendingStatus(`Đang tải (${count}/${totalPdfs}): Thư chúc mừng - ${s.fullName.split(' ').pop()}`);
            const docHtml = buildPreschoolLetterHtml(s, config, false, false);
            const filename = `Thu_Chuc_Mung_${s.fullName.replace(/\s+/g, '_')}.pdf`;
            const opt = {
              margin: 0,
              filename: filename,
              image: { type: 'jpeg', quality: 0.98 },
              html2canvas: { scale: 1.8, useCORS: true, logging: false, letterRendering: true },
              jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
              pagebreak: { mode: ['avoid-all', 'css'] }
            };

            const pdfBase64 = await generatePdfBase64(html2pdf, docHtml, opt);
            const base64Data = pdfBase64.split(',')[1];
            const byteCharacters = atob(base64Data);
            const byteNumbers = new Array(byteCharacters.length);
            for (let i = 0; i < byteCharacters.length; i++) {
              byteNumbers[i] = byteCharacters.charCodeAt(i);
            }
            const byteArray = new Uint8Array(byteNumbers);
            const blob = new Blob([byteArray], { type: 'application/pdf' });
            const blobUrl = URL.createObjectURL(blob);

            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(blobUrl);
            
            await new Promise(r => setTimeout(r, 600));
          }
        }
      }
      alert("Đã tải xuống toàn bộ tệp PDF thành công!");
    } catch (err) {
      alert("Lỗi xuất PDF: " + err.message);
    } finally {
      setEmailSending(false);
      setEmailSendingStatus("");
    }
  };

  const toggleBatchCongratsRole = (role: string) => {
    if (batchEmailCongratsRoles.includes(role)) {
      setBatchEmailCongratsRoles(batchEmailCongratsRoles.filter(r => r !== role));
    } else {
      setBatchEmailCongratsRoles([...batchEmailCongratsRoles, role]);
    }
  };

  const [mockPreviewStudent, setMockPreviewStudent] = useState<any>(null);
  const [emailStudents, setEmailStudents] = useState<any[]>([]);
  const [emailSending, setEmailSending] = useState(false);
  const [emailSendingStatus, setEmailSendingStatus] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [emailSubject, setEmailSubject] = useState("");
  const [emailResult, setEmailResult] = useState<any>(null);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [checkedEmails, setCheckedEmails] = useState({ tuvan: [] as string[], giaovu: [] as string[], gdcs: [] as string[], bghmn: [] as string[], cc: false });
  const [attachLetters, setAttachLetters] = useState(true);
  const [ccEmail, setCcEmail] = useState("");

  // useMemos depending on cBatchId moved below
// Đánh giá phát triển
  const [devTab, setDevTab] = useState<"stats" | "assess" | "xetDuyet" | "manage" | "dgkqHocThu" | "xuatThuChucMung">("xetDuyet");
  const [ageGroupFilter, setAgeGroupFilter] = useState("12 đến 18 tháng");
  const [chartCampusId, setChartCampusId] = useState("all");

  const [cSearch, setCSearch] = useState("");
  const [approvalFilter, setApprovalFilter] = useState("");
  const [cPeriodId, setCPeriodId] = useState("all");
  const [cBatchId, setCBatchId] = useState("");
  const [cCampusFilter, setCCampusFilter] = useState("");
  const [cAgeGroupFilter, setCAgeGroupFilter] = useState("");
  const [cMonthFilter, setCMonthFilter] = useState("all");

  // Tự động chọn cơ sở phụ trách của GĐCS khi vào trang Mầm non
  useEffect(() => {
    const userRole = (currentUser?.role || "").toUpperCase();
    const isGdcs = ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAO_VU_CS"].includes(userRole);
    if (isGdcs && currentUser?.campusIds && currentUser.campusIds.length > 0) {
      if (!cCampusFilter) {
        const match = filteredCampuses.find((c: any) => currentUser.campusIds.includes(c.id));
        if (match) {
          setCCampusFilter(match.campusCode || match.campusName);
        }
      }
    }
  }, [currentUser, filteredCampuses, cCampusFilter]);
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  useEffect(() => {
    setCurrentPage(1);
  }, [cPeriodId, cBatchId, approvalFilter, cSearch, cCampusFilter, cAgeGroupFilter, devTab]);

  useEffect(() => {
    if (devTab === "stats") {
      setCPeriodId("all");
      setCBatchId("");
    }
  }, [devTab]);



  // Periods (Moved here to avoid TDZ ReferenceError in filteredStudents useMemo below)
  const [rawPeriods, setRawPeriods] = useState<Period[]>([]);
  const periods = useMemo(() => {
    if (tab === "periods") return rawPeriods;
    return rawPeriods.map(p => {
      let filteredBatches = (p.batches || []).filter(b => b.status === "ACTIVE");
      if (isGDCSUser && currentUser) {
        const userCampusIds = currentUser.campusIds || [];
        filteredBatches = filteredBatches.filter(b => 
          !b.campusId || 
          userCampusIds.includes(b.campusId) || 
          b.assignedUserId === currentUser.id
        );
      }
      return {
        ...p,
        batches: filteredBatches
      };
    });
  }, [rawPeriods, tab, isGDCSUser, currentUser]);

  // Summary scores for students list (Moved here to avoid TDZ ReferenceError in useMemo hooks below)
  const [studentSummaries, setStudentSummaries] = useState<any[]>([]);
  const [sumLoading, setSumLoading] = useState(false);

  const filteredStudents = useMemo(() => {
    if (!Array.isArray(studentSummaries)) return [];
    const cleanSummaries = studentSummaries.filter(Boolean);
    
    let baseFiltered = cleanSummaries;
    if (isGDCSUser && currentUser) {
      const userCampusIds = currentUser.campusIds || [];
      const userCampuses = campuses.filter(c => userCampusIds.includes(c.id));
      baseFiltered = cleanSummaries.filter(s =>
        userCampuses.some(c => isPreschoolCampusMatch(s.admissionCampus, c.campusCode, c.campusName) || s.admissionCampus === c.id)
      );
    }

    const allBatchesPool = periods.flatMap((p: any) => p.batches || []);
    const campusFiltered = baseFiltered.filter(s => {
      if (cMonthFilter && cMonthFilter !== "all" && !cBatchId) {
        if (getStudentSurveyMonthKey(s, allBatchesPool) !== cMonthFilter) return false;
      }
      if (!cCampusFilter) return true;
      return isPreschoolCampusMatch(s.admissionCampus, cCampusFilter, cCampusFilter);
    });
    const ageGroupFiltered = campusFiltered.filter(s => {
      if (!cAgeGroupFilter) return true;
      return s.resolvedAgeGroup === cAgeGroupFilter;
    });
    if (devTab === "assess") {
      return ageGroupFiltered.filter(s => !cSearch || (s.studentCode || "").toLowerCase().includes(cSearch.toLowerCase()) || (s.fullName || "").toLowerCase().includes(cSearch.toLowerCase()));
    }
    if (devTab === "xetDuyet") {
      return ageGroupFiltered
        .filter(s => !cSearch || (s.studentCode || "").toLowerCase().includes(cSearch.toLowerCase()) || (s.fullName || "").toLowerCase().includes(cSearch.toLowerCase()))
        .filter(s => {
          if (!approvalFilter) return true;
          const wf = getPreschoolRowWorkflowState(s);
          const res = s.generalResult || "";
          if (approvalFilter === "CHUA_DUYET") {
            return !wf.bghRaw && (!res || res === "" || res === "CHUA_DUYET" || res === "Chưa duyệt");
          }
          if (approvalFilter === "DANG_XU_LY") {
            return !wf.canGdcsApprove && (Boolean(wf.bghRaw) || wf.hasTrialData);
          }
          if (approvalFilter === "CHO_GDCS") {
            return wf.canGdcsApprove && !wf.gdcsRaw;
          }
          if (approvalFilter === "DAT_MIEN_HOC_THU") {
            return res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử");
          }
          if (approvalFilter === "DAT_HOC_THU") {
            return res === "DAT_HOC_THU" || (res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU" || wf.isBghTrial;
          }
          if (approvalFilter === "DAT") {
            return res === "DAT" || res === "Đạt";
          }
          if (approvalFilter === "KHONG_DAT") {
            return res === "KHONG_DAT" || res === "Không đạt";
          }
          if (approvalFilter === "Y_KIEN_KHAC") {
            return res === "Y_KIEN_KHAC" || res === "Ý kiến khác";
          }
          return res === approvalFilter;
        });
    }
    if (devTab === "dgkqHocThu") {
      return ageGroupFiltered
        .filter(s => {
          const result = (s.admissionResult || "").toUpperCase();
          const isMien = result.includes("MIỄN") || result.includes("MIEN");
          return (result.includes("HỌC TRẢI NGHIỆM") || result.includes("HỌC THỬ") || result.includes("HOC_THU") || s.probationaryResult || s.probationaryClass) && !isMien;
        })
        .filter(s => !cSearch || (s.studentCode || "").toLowerCase().includes(cSearch.toLowerCase()) || (s.fullName || "").toLowerCase().includes(cSearch.toLowerCase()));
    }
    if (devTab === "xuatThuChucMung") {
      return ageGroupFiltered
        .filter(s => {
          const result = (s.admissionResult || "").toUpperCase();
          return result.includes("MIỄN HỌC TRẢI NGHIỆM") || result.includes("MIỄN HỌC THỬ") || result.includes("MIEN_HOC_THU") || s.probationaryResult === "DAT";
        })
        .filter(s => !cSearch || (s.studentCode || "").toLowerCase().includes(cSearch.toLowerCase()) || (s.fullName || "").toLowerCase().includes(cSearch.toLowerCase()));
    }
    return [];
  }, [studentSummaries, devTab, cSearch, approvalFilter, cCampusFilter, cAgeGroupFilter, cMonthFilter, cBatchId, periods]);

  const totalPages = Math.ceil(filteredStudents.length / pageSize);
  const paginatedStudents = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return filteredStudents.slice(startIndex, startIndex + pageSize);
  }, [filteredStudents, currentPage, pageSize]);

  const renderPaginationControl = () => {
    if (filteredStudents.length === 0) return null;
    return (
      <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50/50 text-xs font-bold text-slate-505">
        <div>
          Hiển thị <span className="text-slate-800 font-extrabold">{Math.min(filteredStudents.length, (currentPage - 1) * pageSize + 1)}-{Math.min(filteredStudents.length, currentPage * pageSize)}</span> trong số <span className="text-slate-800 font-extrabold">{filteredStudents.length}</span> học sinh
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={currentPage === 1}
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#48BFE3] hover:bg-white text-slate-655 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent transition-all cursor-pointer font-black bg-transparent border-none"
          >
            Trước
          </button>
          <div className="flex items-center gap-1">
            {Array.from({ length: totalPages }).map((_, i) => {
              const pageNum = i + 1;
              if (totalPages > 6 && pageNum !== 1 && pageNum !== totalPages && Math.abs(pageNum - currentPage) > 1) {
                if (pageNum === 2 || pageNum === totalPages - 1) {
                  return <span key={pageNum} className="px-1 text-slate-400 font-bold select-none">...</span>;
                }
                return null;
              }
              return (
                <button
                  key={pageNum}
                  onClick={() => setCurrentPage(pageNum)}
                  className={"h-8 w-8 rounded-xl flex items-center justify-center transition-all cursor-pointer border-none font-black " + (
                    currentPage === pageNum
                      ? "bg-[#48BFE3] text-white shadow-sm shadow-[#48BFE3]/20"
                      : "text-slate-655 hover:bg-slate-100"
                  )}
                >
                  {pageNum}
                </button>
              );
            })}
          </div>
          <button
            disabled={currentPage === totalPages || totalPages === 0}
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            className="px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#48BFE3] hover:bg-white text-slate-655 disabled:opacity-40 disabled:hover:border-slate-200 disabled:hover:bg-transparent transition-all cursor-pointer font-black bg-transparent border-none"
          >
            Sau
          </button>
        </div>
      </div>
    );
  };

  // 1. overallKPIs
  const overallKPIs = useMemo(() => {
    const total = studentSummaries.length;
    const surveyed = studentSummaries.filter(s => Array.isArray(s.scores) && s.scores.length > 0).length;
    const surveyedRate = total > 0 ? Math.round((surveyed / total) * 100) : 0;

    let passed = 0;
    let trial = 0;
    let failed = 0;
    let pending = 0;

    studentSummaries.forEach(s => {
      const res = s.admissionResult || "";
      if (res === "Đạt" || res === "DAT" || res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử")) {
        passed++;
      } else if ((res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || res === "DAT_HOC_THU" || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU") {
        trial++;
      } else if (res === "Không đạt" || res === "KHONG_DAT") {
        failed++;
      } else {
        pending++;
      }
    });

    const bghApproved = studentSummaries.filter(s => !!s.bghApprovalStatus).length;
    const gdcsApproved = studentSummaries.filter(s => !!s.gdcsApprovalStatus).length;
    const bothApproved = studentSummaries.filter(s => !!s.bghApprovalStatus && !!s.gdcsApprovalStatus).length;
    const approvedRate = total > 0 ? Math.round((bothApproved / total) * 100) : 0;

    let enrolled = 0;
    studentSummaries.forEach(s => {
      const res = s.admissionResult || "";
      const isPassed = res === "Đạt" || res === "DAT" || res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử") || (res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || res === "DAT_HOC_THU" || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU";
      const isEnrolled = s.enrollmentStatus === "COMPLETED";
      if (isPassed && isEnrolled) {
        enrolled++;
      }
    });
    const totalPassedForEnrollment = passed + trial;
    const enrolledRate = totalPassedForEnrollment > 0 ? Math.round((enrolled / totalPassedForEnrollment) * 100) : 0;

    return { total, surveyed, surveyedRate, passed, trial, failed, pending, bghApproved, gdcsApproved, bothApproved, approvedRate, enrolled, totalPassedForEnrollment, enrolledRate };
  }, [studentSummaries]);

  // 2. campusStats
  const campusStats = useMemo(() => {
    if (!Array.isArray(studentSummaries)) return [];

    const map = new Map();

    campuses.forEach(c => {
      map.set(c.id, {
        campusName: c.campusName,
        total: 0,
        surveyed: 0,
        passed: 0,
        trial: 0,
        failed: 0,
        pending: 0,
        bghApproved: 0,
        gdcsApproved: 0,
        bothApproved: 0,
        enrolled: 0
      });
    });

    const fallbackId = "unassigned";
    map.set(fallbackId, {
      campusName: "Khác / Chưa phân",
      total: 0,
      surveyed: 0,
      passed: 0,
      trial: 0,
      failed: 0,
      pending: 0,
      bghApproved: 0,
      gdcsApproved: 0,
      bothApproved: 0,
      enrolled: 0
    });

    studentSummaries.forEach(s => {
      let matchedCampusId = fallbackId;
      for (const c of campuses) {
        if (isPreschoolCampusMatch(s.admissionCampus, c.campusCode, c.campusName) || s.admissionCampus === c.id) {
          matchedCampusId = c.id;
          break;
        }
      }

      const stat = map.get(matchedCampusId) || map.get(fallbackId);
      stat.total++;

      const isTested = Array.isArray(s.scores) && s.scores.length > 0;
      if (isTested) stat.surveyed++;

      const res = s.admissionResult || "";
      if (res === "Đạt" || res === "DAT" || res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử")) {
        stat.passed++;
      } else if ((res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || res === "DAT_HOC_THU" || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU") {
        stat.trial++;
      } else if (res === "Không đạt" || res === "KHONG_DAT") {
        stat.failed++;
      } else {
        stat.pending++;
      }

      if (s.bghApprovalStatus) stat.bghApproved++;
      if (s.gdcsApprovalStatus) stat.gdcsApproved++;
      if (s.bghApprovalStatus && s.gdcsApprovalStatus) stat.bothApproved++;
      
      const isPassed = res === "Đạt" || res === "DAT" || res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử") || (res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || res === "DAT_HOC_THU" || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU";
      const isEnrolled = s.enrollmentStatus === "COMPLETED";
      if (isPassed && isEnrolled) {
        stat.enrolled++;
      }
    });

    return Array.from(map.entries())
      .map(([id, val]) => ({ id, ...val }))
      .filter(item => item.total > 0 || item.id !== "unassigned");
  }, [studentSummaries, campuses]);

  // 3. campusOverallTotal
  const campusOverallTotal = useMemo(() => {
    const total = studentSummaries.length;
    let CS1 = 0; let CS2 = 0; let CS3 = 0; let CS4 = 0; let CS5 = 0;
    
    studentSummaries.forEach(s => {
      let campusCode = "";
      for (const c of campuses) {
        if (isPreschoolCampusMatch(s.admissionCampus, c.campusCode, c.campusName) || s.admissionCampus === c.id) {
          campusCode = c.campusCode || "";
          break;
        }
      }
      const csKey = campusCode.toUpperCase();
      if (csKey === "CS1") CS1++;
      else if (csKey === "CS2") CS2++;
      else if (csKey === "CS3") CS3++;
      else if (csKey === "CS4") CS4++;
      else if (csKey === "CS5") CS5++;
    });

    return { total, CS1, CS2, CS3, CS4, CS5 };
  }, [studentSummaries, campuses]);

  // 4. gradeStats (Age groups)
  const gradeStats = useMemo(() => {
    const ageGroupsList = [
      "12 đến 18 tháng",
      "18 đến 24 tháng",
      "24 đến 36 tháng",
      "3 đến 4 tuổi",
      "4 đến 5 tuổi",
      "5 đến 6 tuổi"
    ];

    const map = new Map();

    ageGroupsList.forEach(g => {
      map.set(g, {
        grade: g,
        total: 0,
        surveyed: 0,
        CS1: 0, CS2: 0, CS3: 0, CS4: 0, CS5: 0,
        CS1_total: 0, CS2_total: 0, CS3_total: 0, CS4_total: 0, CS5_total: 0
      });
    });

    studentSummaries.forEach(s => {
      const g = s.grade || "";
      if (!map.has(g)) return;

      const stat = map.get(g);
      stat.total++;

      const isTested = Array.isArray(s.scores) && s.scores.length > 0;
      if (isTested) stat.surveyed++;

      let campusCode = "";
      for (const c of campuses) {
        if (isPreschoolCampusMatch(s.admissionCampus, c.campusCode, c.campusName) || s.admissionCampus === c.id) {
          campusCode = c.campusCode || "";
          break;
        }
      }

      const csKey = campusCode.toUpperCase();
      if (csKey === "CS1") { stat.CS1_total++; if (isTested) stat.CS1++; }
      else if (csKey === "CS2") { stat.CS2_total++; if (isTested) stat.CS2++; }
      else if (csKey === "CS3") { stat.CS3_total++; if (isTested) stat.CS3++; }
      else if (csKey === "CS4") { stat.CS4_total++; if (isTested) stat.CS4++; }
      else if (csKey === "CS5") { stat.CS5_total++; if (isTested) stat.CS5++; }
    });

    return Array.from(map.values()).map(item => {
      return {
        ...item,
        "Chung": item.total > 0 ? Math.round((item.surveyed / item.total) * 100) : 0,
        "CS1_rate": item.CS1_total > 0 ? Math.round((item.CS1 / item.CS1_total) * 100) : 0,
        "CS2_rate": item.CS2_total > 0 ? Math.round((item.CS2 / item.CS2_total) * 100) : 0,
        "CS3_rate": item.CS3_total > 0 ? Math.round((item.CS3 / item.CS3_total) * 100) : 0,
        "CS4_rate": item.CS4_total > 0 ? Math.round((item.CS4 / item.CS4_total) * 100) : 0,
        "CS5_rate": item.CS5_total > 0 ? Math.round((item.CS5 / item.CS5_total) * 100) : 0,
      };
    });
  }, [studentSummaries, campuses]);


  
  // Đánh giá học sinh
  const [evalStudent, setEvalStudent] = useState<PreschoolChild | null>(null);

  const [evalModal, setEvalModal] = useState(false);
  const [devAreas, setDevAreas] = useState<DevArea[]>([]);
  const [devType, setDevType] = useState<"INPUT"|"PROBATION">("INPUT");
  const isApprovedStatus = (s?: string) => s === "DAT" || s === "DAT_MIEN_HOC_THU" || s === "DAT_HOC_THU";
  const isAssessmentLocked = !!(isApprovedStatus(evalStudent?.bghApprovalStatus) && isApprovedStatus(evalStudent?.gdcsApprovalStatus));
  const [devLoading, setDevLoading] = useState(false);
  const [studentScores, setStudentScores] = useState<Record<string, { result: string; note: string }>>({});
  const [savingEval, setSavingEval] = useState(false);
  const [devProfComment, setDevProfComment] = useState("");
  const [devPsyComment, setDevPsyComment] = useState("");
  const [devNote, setDevNote] = useState("");
  const [devResult, setDevResult] = useState("");
  const [bghApprovalStatus, setBghApprovalStatus] = useState("");
  const [bghApprovalComment, setBghApprovalComment] = useState("");
  const [gdcsApprovalStatus, setGdcsApprovalStatus] = useState("");
  const [gdcsApprovalComment, setGdcsApprovalComment] = useState("");
  const [bghApprovalUser, setBghApprovalUser] = useState("");
  const [bghApprovalDate, setBghApprovalDate] = useState("");
  const [gdcsApprovalUser, setGdcsApprovalUser] = useState("");
  const [gdcsApprovalDate, setGdcsApprovalDate] = useState("");

  const [historyList, setHistoryList] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const calculateBMI = () => {
    let height = 0;
    let weight = 0;
    for (const area of devAreas) {
      for (const crit of area.criteria) {
        const critWithArea = { ...crit, areaCode: area.code, areaName: area.name };
        if (isPreschoolHeightCriterion(critWithArea)) {
          const { numericValue } = parsePreschoolPhysicalNote(studentScores[crit.id]?.note);
          if (numericValue != null) height = numericValue;
        }
        if (isPreschoolWeightCriterion(critWithArea)) {
          const { numericValue } = parsePreschoolPhysicalNote(studentScores[crit.id]?.note);
          if (numericValue != null) weight = numericValue;
        }
      }
    }
    if (height > 0 && weight > 0) {
      const heightInMeters = height / 100;
      return weight / (heightInMeters * heightInMeters);
    }
    return null;
  };

  const getBMIClassification = (bmi: number) => {
    if (bmi < 13.5) return { label: "Gầy (Thiếu cân)", color: "text-amber-600 bg-amber-50 border-amber-100", dot: "bg-amber-400" };
    if (bmi <= 17.0) return { label: "Bình thường", color: "text-emerald-600 bg-emerald-50 border-emerald-100", dot: "bg-emerald-400" };
    if (bmi <= 18.5) return { label: "Thừa cân", color: "text-amber-700 bg-amber-50 border-amber-200", dot: "bg-amber-500" };
    return { label: "Béo phì", color: "text-rose-600 bg-rose-50 border-rose-100", dot: "bg-rose-400" };
  };

  // Summary scores for students list (Moved to top of component hooks to prevent TDZ ReferenceError)

  // Quản lý tiêu chí / lĩnh vực
  const [criteriaModal, setCriteriaModal] = useState(false);
  const [editCriteria, setEditCriteria] = useState<DevCriteria | null>(null);
  const [criteriaForm, setCriteriaForm] = useState({ areaId: "", code: "", name: "", ageGroup: "12 đến 18 tháng" });
  const [savingCriteria, setSavingCriteria] = useState(false);
  const [expAreaId, setExpAreaId] = useState<string | null>(null);
  const [yearId, setYearId] = useState(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("selectedAcademicYear");
      if (stored) return stored;
    }
    return getDefaultAcademicYearClient(academicYears)?.id || "";
  });

  useEffect(() => {
    const handleYearChange = () => {
      const stored = localStorage.getItem("selectedAcademicYear");
      if (stored && stored !== yearId) {
        setYearId(stored);
        setCPeriodId("all"); setCBatchId("");
        setChildren([]);
      }
    };
    window.addEventListener("academicYearChanged", handleYearChange);
    return () => window.removeEventListener("academicYearChanged", handleYearChange);
  }, [yearId]);
  const [toast, setToast] = useState<{ msg: string; type: string } | null>(null);
  const [confirm, setConfirm] = useState<{ msg: string; fn: () => void } | null>(null);
  const [sendingEmailBatchId, setSendingEmailBatchId] = useState<string | null>(null);
  const [enrollingStudentId, setEnrollingStudentId] = useState<string | null>(null);
  const notify = (msg: string, type = "ok") => { setToast({ msg, type }); setTimeout(() => setToast(null), 3200); };

  const handleConfirmPreschoolEnrollment = async (student: any) => {
    const isAssigned =
      student.enrollmentStatus === "COMPLETED" ||
      student.enrollmentStatus === "ENROLLED" ||
      !!student.enrollmentClass ||
      !!student.enrollmentClassId;
    if (isAssigned) {
      notify("Trẻ này đã được sắp lớp, không thể thực hiện xác nhận nhập học!", "err");
      return;
    }
    const ok = window.confirm(
      `Xác nhận nhập học cho trẻ ${student.fullName} (Mã KS: ${student.studentCode})?\nHành động này sẽ gửi một phiếu yêu cầu đến Tổ Giáo vụ để tiến hành xếp lớp.`
    );
    if (!ok) return;

    setEnrollingStudentId(student.id);
    try {
      const res = await confirmEnrollmentAction(student.id, true);
      if (res.success) {
        setStudentSummaries((prev: any[]) =>
          prev.map((item) =>
            item.id === student.id ? { ...item, enrollmentStatus: "PENDING" } : item
          )
        );
        notify("Đã gửi yêu cầu nhập học Mầm non đến Tổ Giáo vụ!");
        fetchStudentSummaries();
      } else {
        notify("Lỗi: " + (res.error || "Không thể xác nhận nhập học"), "err");
      }
    } catch (e: any) {
      notify("Lỗi kết nối: " + (e?.message || "Không thể thực hiện"), "err");
    } finally {
      setEnrollingStudentId(null);
    }
  };

  const handleRevertPreschoolEnrollment = async (student: any) => {
    const isAssigned =
      student.enrollmentStatus === "COMPLETED" ||
      student.enrollmentStatus === "ENROLLED" ||
      !!student.enrollmentClass ||
      !!student.enrollmentClassId;
    if (isAssigned) {
      notify("Trẻ này đã được sắp lớp, không thể hoàn trả!", "err");
      return;
    }
    const ok = window.confirm(
      `Xác nhận HOÀN TRẢ (Hủy yêu cầu nhập học) cho trẻ ${student.fullName} (Mã KS: ${student.studentCode})?\nHành động này sẽ rút lại yêu cầu nhập học hiện tại.`
    );
    if (!ok) return;

    setEnrollingStudentId(student.id);
    try {
      const res = await revertEnrollmentAction(student.id, true);
      if (res.success) {
        setStudentSummaries((prev: any[]) =>
          prev.map((item) =>
            item.id === student.id ? { ...item, enrollmentStatus: null } : item
          )
        );
        notify("Đã hoàn trả yêu cầu nhập học!");
        fetchStudentSummaries();
      } else {
        notify("Lỗi: " + (res.error || "Không thể hoàn trả"), "err");
      }
    } catch (e: any) {
      notify("Lỗi kết nối: " + (e?.message || "Không thể thực hiện"), "err");
    } finally {
      setEnrollingStudentId(null);
    }
  };

  const [latestBatchInfo, setLatestBatchInfo] = useState<any>(null);

  useEffect(() => {
    if (Array.isArray(periods) && periods.length > 0 && cPeriodId === "all") {
      const allBatches = periods.flatMap(p => 
        (p.batches || []).map(b => ({
          ...b,
          periodId: p.id,
          periodName: p.name,
          periodCode: p.code
        }))
      );
      
      if (allBatches.length > 0) {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        
        let activeBatch = allBatches.find(b => {
          if (!b.startDate || !b.endDate) return false;
          const start = new Date(b.startDate);
          const end = new Date(b.endDate);
          start.setHours(0, 0, 0, 0);
          end.setHours(23, 59, 59, 999);
          return today >= start && today <= end;
        });
        
        if (!activeBatch) {
          const todayTime = today.getTime();
                    const sorted = [...allBatches].sort((a, b) => {
                        const dateA = new Date(a.endDate || a.startDate || 0).getTime();
                        const dateB = new Date(b.endDate || b.startDate || 0).getTime();
                        return Math.abs(dateA - todayTime) - Math.abs(dateB - todayTime);
                    });
          activeBatch = sorted[0];
        }
        
        if (activeBatch) {
          setLatestBatchInfo(activeBatch);
        }
      }
    }
  }, [periods, cPeriodId]);
  const [pLoading, setPLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [pModal, setPModal] = useState(false);
  const [editP, setEditP] = useState<Period | null>(null);
  const [pForm, setPForm] = useState({ code: "", name: "", assignedUserId: "", startDate: "", endDate: "", description: "", status: "ACTIVE", surveyType: "KHAO_SAT_LE" });

  // Batches
  const [bModal, setBModal] = useState(false);
  const [editB, setEditB] = useState<Batch | null>(null);
  const [bForm, setBForm] = useState({ batchNumber: "1", name: "", startDate: "", endDate: "", status: "ACTIVE", campusId: "", assignedUserId: "" });
  const [targetPeriodId, setTargetPeriodId] = useState("");

  // Children/Students
  const [children, setChildren] = useState<PreschoolChild[]>([]);
  const [cLoading, setCLoading] = useState(false);


  // useMemos that depend on cBatchId - must be AFTER declaration to avoid TDZ crash in production

  const selectedCampusObj = useMemo(() => {
    if (!cBatchId) return null;
    const allBatches = periods.flatMap((p: any) => p.batches || []);
    const batch = allBatches.find((b: any) => b.id === cBatchId);
    if (!batch) return null;

    const name = (batch.name || "").toUpperCase();
    let code = "";
    if (name.includes("CS1") || name.includes("RIVERSIDE")) code = "CS1";
    else if (name.includes("CS2") || name.includes("CENTRAL")) code = "CS2";
    else if (name.includes("CS3") || name.includes("GLOBAL")) code = "CS3";
    else if (name.includes("CS4") || name.includes("HILL")) code = "CS4";
    else if (name.includes("CS5") || name.includes("BEACH")) code = "CS5";

    if (code) {
      return campuses.find((c: any) => (c.campusCode || "").toUpperCase().includes(code) || (c.campusName || "").toUpperCase().includes(code));
    }
    return null;
  }, [cBatchId, periods, campuses]);

  const campusLabel = useMemo(() => {
    if (!selectedCampusObj) return "Toàn bộ";
    const name = (selectedCampusObj.campusName || "").toUpperCase();
    if (name.includes("CS1") || name.includes("RIVERSIDE")) return "CS1 - Riverside";
    if (name.includes("CS2") || name.includes("CENTRAL")) return "CS2 - Central";
    if (name.includes("CS3") || name.includes("GLOBAL")) return "CS3 - Global";
    if (name.includes("CS4") || name.includes("HILL")) return "CS4 - Hill";
    if (name.includes("CS5") || name.includes("BEACH")) return "CS5 - Beach";
    return selectedCampusObj.campusName;
  }, [selectedCampusObj]);

  const campusEmails = useMemo(() => {
    if (!selectedCampusObj) {
      return {
        tuyensinh: "ktdbcl@skylineschool.edu.vn",
        giaovu: "giaovu.cs3@skylineschool.edu.vn",
        gdcs: "gdcs.cs3@skylineschool.edu.vn",
        bghmn: "bghmn.cs3@skylineschool.edu.vn"
      };
    }

    const name = (selectedCampusObj.campusName || "").toUpperCase();
    let suffix = "cs3";
    if (name.includes("CS1") || name.includes("RIVERSIDE")) suffix = "cs1";
    if (name.includes("CS2") || name.includes("CENTRAL")) suffix = "cs2";
    if (name.includes("CS3") || name.includes("GLOBAL")) suffix = "cs3";
    if (name.includes("CS4") || name.includes("HILL")) suffix = "cs4";
    if (name.includes("CS5") || name.includes("BEACH")) suffix = "cs5";

    let gdcsEmail = "";
    if (selectedCampusObj.manager?.email && selectedCampusObj.manager.email.includes("@")) {
      gdcsEmail = selectedCampusObj.manager.email;
    }
    if (!gdcsEmail && teachers && teachers.length > 0) {
      if (selectedCampusObj.manager?.fullName) {
        const mgrTeacher = teachers.find((t: any) => t.teacherName === selectedCampusObj.manager?.fullName || t.user?.fullName === selectedCampusObj.manager?.fullName);
        if (mgrTeacher?.email) {
          gdcsEmail = mgrTeacher.email;
        }
      }
      if (!gdcsEmail) {
        const gdcsTeacher = teachers.find((t: any) => 
          t.campusId === selectedCampusObj.id && 
          (t.user?.role === "GDCS" || t.user?.role === "GD_CS" || 
           t.departmentRel?.name?.toUpperCase()?.includes("GIÁM ĐỐC") ||
           t.departmentRel?.name?.toUpperCase()?.includes("GĐCS"))
        );
        if (gdcsTeacher?.email) {
          gdcsEmail = gdcsTeacher.email;
        }
      }
    }
    if (!gdcsEmail) {
      gdcsEmail = "gdcs." + suffix + "@skylineschool.edu.vn";
    }

    let giaovuEmail = "giaovu." + suffix + "@skylineschool.edu.vn";
    if (teachers && teachers.length > 0) {
      const foundGiaovu = teachers.find((t: any) => 
        t.campusId === selectedCampusObj.id && 
        (t.departmentRel?.name?.toUpperCase()?.includes("GIÁO VỤ") || 
         t.user?.role?.includes("GIAO_VU") || 
         t.user?.role?.includes("GD_CS"))
      );
      if (foundGiaovu?.email) {
        giaovuEmail = foundGiaovu.email;
      } else if (foundGiaovu?.user?.email) {
        giaovuEmail = foundGiaovu.user.email;
      }
    }

    let tuyensinhEmail = "tuyensinh." + suffix + "@skylineschool.edu.vn";
    if (teachers && teachers.length > 0) {
      const foundTuvan = teachers.find((t: any) => 
        t.campusId === selectedCampusObj.id && 
        (t.departmentRel?.name?.toUpperCase()?.includes("TƯ VẤN") || 
         t.departmentRel?.name?.toUpperCase()?.includes("TUYỂN SINH"))
      );
      if (foundTuvan?.email) {
        tuyensinhEmail = foundTuvan.email;
      } else if (foundTuvan?.user?.email) {
        tuyensinhEmail = foundTuvan.user.email;
      }
    }

    let bghmnEmail = "bghmn." + suffix + "@skylineschool.edu.vn";
    if (teachers && teachers.length > 0) {
      const foundBgh = teachers.find((t: any) => 
        t.campusId === selectedCampusObj.id && 
        (t.user?.role === "BGH MN" || t.user?.role === "BGH_MN" || t.user?.role === "BGH" ||
         t.departmentRel?.name?.toUpperCase()?.includes("BAN GIÁM HIỆU") || 
         t.departmentRel?.name?.toUpperCase()?.includes("BGH"))
      );
      if (foundBgh?.email) {
        bghmnEmail = foundBgh.email;
      } else if (foundBgh?.user?.email) {
        bghmnEmail = foundBgh.user.email;
      }
    }

    return {
      tuyensinh: tuyensinhEmail,
      giaovu: giaovuEmail,
      gdcs: gdcsEmail,
      bghmn: bghmnEmail
    };
  }, [selectedCampusObj, teachers]);

  const EMAIL_MAP = useMemo(() => {
    const map: {
      tuvan: Record<string, string>;
      giaovu: Record<string, string>;
      gdcs: Record<string, string>;
      bghmn: Record<string, string>;
      cc: string;
    } = {
      tuvan: {
        CS1: "thuongttn@skylineschool.edu.vn",
        CS2: "hoaipt@skylineschool.edu.vn, dinhnth@skylineschool.edu.vn, doanhtt@skylineschool.edu.vn, huyennt@skylineschool.edu.vn",
        CS3: "thungatt@skylineschool.edu.vn, hapvy@skylineschool.edu.vn",
        CS4: "senttt@skylineschool.edu.vn, anhntm@skylineschool.edu.vn",
        CS5: "linhnmh@skylineschool.edu.vn, quyenttx@skylineschool.edu.vn",
      },
      giaovu: {
        CS1: "phuongvt@skylineschool.edu.vn, thuda@skylineschool.edu.vn",
        CS2: "thuda@skylineschool.edu.vn, dunglp@skylineschool.edu.vn",
        CS3: "thuda@skylineschool.edu.vn",
        CS4: "bichtramtt@skylineschool.edu.vn",
        CS5: "dunglp@skylineschool.edu.vn",
      },
      gdcs: {
        CS1: "longtt@skylineschool.edu.vn",
        CS2: "khanhpt@skylineschool.edu.vn",
        CS3: "thanhtt@skylineschool.edu.vn",
        CS4: "trungct@skylineschool.edu.vn",
        CS5: "trungdq1@skylineschool.edu.vn, oanhntk@skylineschool.edu.vn",
      },
      bghmn: {
        CS1: "yenlth@skylineschool.edu.vn, yendhb@skylineschool.edu.vn",
        CS2: "yenlth@skylineschool.edu.vn, thanhmaitt@skylineschool.edu.vn",
        CS3: "yenlth@skylineschool.edu.vn, yendhb@skylineschool.edu.vn",
        CS4: "quyenlth@skylineschool.edu.vn, chault@skylineschool.edu.vn",
        CS5: "monghatn@skylineschool.edu.vn, ngocltb@skylineschool.edu.vn",
      },
      cc: ""
    };

    (campuses || []).forEach((c) => {
      const csCode = c.campusCode;
      if (csCode && csCode in map.gdcs) {
        const managerEmail = c.manager?.teacher?.email;
        if (managerEmail && managerEmail.includes('@')) {
          map.gdcs[csCode] = managerEmail;
        } else {
          const matchedTeacher = (teachers || []).find((t) => t.teacherCode === c.manager?.email);
          if (matchedTeacher?.email && matchedTeacher.email.includes('@')) {
            map.gdcs[csCode] = matchedTeacher.email;
          }
        }
      }
    });

    (teachers || []).forEach((t) => {
      const csCode = t.campus?.campusCode;
      if (csCode && csCode in map.giaovu) {
        const deptName = t.departmentRel?.name?.toLowerCase() || '';
        const deptCode = t.departmentRel?.code?.toLowerCase() || '';
        const hasEmail = t.email && t.email.includes('@');
        
        if (hasEmail) {
          if (deptName.includes('giáo vụ') || deptCode.includes('gvu') || deptCode.includes('giaovu')) {
            map.giaovu[csCode] = t.email;
          }
          if (deptName.includes('tư vấn') || deptName.includes('tuyển sinh') || deptCode.includes('tuvan') || deptCode.includes('tuyensinh')) {
            map.tuvan[csCode] = t.email;
          }
          if (deptName.includes('ban giám hiệu') || deptName.includes('bgh') || t.user?.role === "BGH MN" || t.user?.role === "BGH_MN") {
            map.bghmn[csCode] = t.email;
          }
        }
      }
    });

    return map;
  }, [campuses, teachers]);

  const allMapEmails = useMemo(() => [
    ...Object.values(EMAIL_MAP.tuvan),
    ...Object.values(EMAIL_MAP.giaovu),
    ...Object.values(EMAIL_MAP.gdcs),
    ...Object.values(EMAIL_MAP.bghmn),
    EMAIL_MAP.cc
  ], [EMAIL_MAP]);


  const [cSelected, setCSelected] = useState<string[]>([]);
  const [cModal, setCModal] = useState(false);
  const [editC, setEditC] = useState<PreschoolChild | null>(null);
  const [cForm, setCForm] = useState({ studentCode: "", fullName: "", dateOfBirth: "", gender: "", grade: "", admissionCampus: "", surveyFormType: "", batchId: "", admissionResult: "" });
  const [activeAgeGroup, setActiveAgeGroup] = useState("");
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Configs
  const [configs, setConfigs] = useState<AssessmentConfig[]>([]);
  const [cfgLoading, setCfgLoading] = useState(false);
  const [cfgSelected, setCfgSelected] = useState<string[]>([]);
  const [cfgModal, setCfgModal] = useState(false);
  const [editCfg, setEditCfg] = useState<AssessmentConfig | null>(null);
  const [cfgForm, setCfgForm] = useState({ categoryType: "", code: "", name: "" });

  // Reports
  const [rptPeriodId, setRptPeriodId] = useState("");
  const [rptBatchId, setRptBatchId] = useState("all");
  const [sendingBatchEmail, setSendingBatchEmail] = useState(false);

  // Report Config (Cấu hình báo cáo theo cơ sở)
  const [rcCampusId, setRcCampusId] = useState("");
  const [rcReportType, setRcReportType] = useState("thu_moi");
  const [rcTitle, setRcTitle] = useState("THƯ MỜI");
  const [rcLogo, setRcLogo] = useState("");
  const [rcSignature, setRcSignature] = useState("");
  const [rcBackground, setRcBackground] = useState("");
  const [rcDirectorName, setRcDirectorName] = useState("");
  const [rcContent, setRcContent] = useState("");
  const [rcFooter, setRcFooter] = useState("");

  // Assignments States
  const [aPeriodId, setAPeriodId] = useState(cPeriodId || "");
  const [aBatchId, setABatchId] = useState(cBatchId || "all");
  const [aGrades, setAGrades] = useState<string[]>(["12 đến 18 tháng"]);
  const [aDeptId, setADeptId] = useState("");
  const [aSelectedTeachers, setASelectedTeachers] = useState([]);
  const [aSearchTeacher, setASearchTeacher] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [assignLoading, setAssignLoading] = useState(false);
  const [aSaving, setASaving] = useState(false);
  const [aNotifyingId, setANotifyingId] = useState(null);
  const [aNotifyingAll, setANotifyingAll] = useState(false);
  const [evalAssignments, setEvalAssignments] = useState<any[]>([]);

  const aActiveBatch = useMemo(() => {
    if (!aPeriodId || !aBatchId || aBatchId === "all") return null;
    return periods.find(p => p.id === aPeriodId)?.batches?.find(b => b.id === aBatchId);
  }, [periods, aPeriodId, aBatchId]);

  // Probationary Assessment States
  const [probModal, setProbModal] = useState(false);
  const [probStudent, setProbStudent] = useState<any | null>(null);
  const [probScores, setProbScores] = useState<Record<string, { result: string; note: string }>>({});
  const [probPeriod, setProbPeriod] = useState("");
  const [probClass, setProbClass] = useState("");
  const [probTeacher, setProbTeacher] = useState("");
  const [probResult, setProbResult] = useState("");
  const [probComment, setProbComment] = useState("");
  const [savingProb, setSavingProb] = useState(false);
  const [probBghStatus, setProbBghStatus] = useState("");
  const [probBghComment, setProbBghComment] = useState("");
  const [probBghUser, setProbBghUser] = useState("");
  const [probBghDate, setProbBghDate] = useState("");
  const [probBghLog, setProbBghLog] = useState("");
  const [probTeacherLog, setProbTeacherLog] = useState("");

    const defaultPreschoolCongratulations = `Chúc mừng con đã vượt qua kỳ khảo sát đầu vào lớp {{grade}} hệ {{surveyFormType}} năm học {{academicYear}}. Con đã chính thức đặt bước chân đầu tiên trên con đường trở thành học sinh của Trường Mầm non Sky-Line (Cơ sở {{admissionCampus}}) – một cột mốc quan trọng trong hành trình phát triển của con.

Thầy cô tại Sky-Line vui mừng chào đón con đến với ngôi trường hạnh phúc, nơi không chỉ cung cấp kiến thức mà còn giúp con phát triển toàn diện cả về năng lực và nhân cách. Chúng tôi tin rằng, con sẽ có những trải nghiệm thật tuyệt vời và đáng nhớ trong những năm học sắp tới.

Nhà trường hy vọng rằng, với sự nhanh nhẹn và đáng yêu của mình, con sẽ là một mảnh ghép sắc màu góp phần làm phong phú thêm bức tranh học đường tại Sky-Line. Nơi đây, con sẽ được học hỏi những điều mới lạ, được chơi đùa cùng các bạn và được các cô giáo yêu thương chăm sóc.

Chúc con có những năm tháng học tập đầy ý nghĩa và trải nghiệm thú vị tại Sky-Line. Hãy luôn giữ vững niềm đam mê học hỏi và khát khao khám phá thế giới xung quanh con nhé!`;

    const defaultPreschoolInvitation = `Hội đồng Tuyển sinh Hệ thống Giáo dục Sky-Line trân trọng gửi lời chào và lời chúc sức khỏe, an khang đến Quý phụ huynh cùng gia đình.

Nhằm tạo điều kiện tốt nhất để nhà trường hiểu rõ hơn về năng lực tư duy, ngôn ngữ cũng như thiên hướng phát triển tự nhiên của học sinh, qua đó xây dựng lộ trình rèn luyện tối ưu nhất, chúng tôi trân trọng kính mời Quý phụ huynh cùng học sinh tham gia buổi Khảo sát Năng lực Đầu vào hệ {{surveyFormType}} năm học {{academicYear}}.

• Thời gian khảo sát: Theo lịch hẹn cụ thể được sắp xếp từ Ban Tuyển sinh.
• Nội dung khảo sát: Đánh giá tư duy ngôn ngữ, tư duy logic tự nhiên và khả năng tương tác xã hội phù hợp theo độ tuổi.

Sự hiện diện và đồng hành của Quý phụ huynh cùng học sinh là niềm hân hạnh lớn cho Sky-Line, giúp nhà trường có sự chuẩn bị chu đáo nhất đón chào các em gia nhập mái trường hạnh phúc của chúng ta.

Trân trọng kính mời Quý phụ huynh và các em học sinh!`;

    const defaultPreschoolCommitment = `Hệ thống Giáo dục Sky-Line chúc mừng con đã vượt qua kỳ khảo sát đầu vào lớp {{grade}} hệ {{surveyFormType}} năm học {{academicYear}}. Để tạo điều kiện tốt nhất cho hành trình phát triển toàn diện của học sinh tại trường, Nhà trường và Gia đình cùng thống nhất ký kết Bản Cam kết rèn luyện này.\n\nGia đình cam kết thực hiện đầy đủ các nội dung sau:\n1. Đồng hành cùng con trong các hoạt động rèn luyện thói quen tự lập, nề nếp sinh hoạt và kỹ năng tự phục vụ cơ bản phù hợp với độ tuổi mầm non.\n2. Phối hợp chặt chẽ với giáo viên chủ nhiệm trong việc theo dõi sức khỏe, tâm lý của con và tích cực trao đổi thông tin thường xuyên.\n3. Tham gia đầy đủ các chương trình hội thảo, hoạt động trải nghiệm dành cho Phụ huynh và học sinh do nhà trường tổ chức.\n\nBản cam kết được thực hiện dưới sự đồng thuận của cả hai bên và có giá trị kể từ ngày ký.`;

  const currentAcademicYearName = useMemo(() => {
    const ay = academicYears.find(a => a.id === yearId);
    return ay ? ay.name : "2025-2026";
  }, [academicYears, yearId]);

      const renderPreschoolTemplate = (template: string, student: any) => {
    if (!template) return "";
    const rawGrade = student?.grade || "";
    const cleanCampus = (student?.admissionCampus || "").replace("Cơ sở ", "");
    return template
      .replace(/\{\{fullName\}\}/g, student?.fullName || "")
      .replace(/\{\{grade\}\}/g, rawGrade)
      .replace(/\{\{surveyFormType\}\}/g, student?.surveyFormType || "Chất lượng cao")
      .replace(/\{\{admissionCampus\}\}/g, cleanCampus)
      .replace(/\{\{academicYear\}\}/g, currentAcademicYearName)
      .replace(/\{\{hocKy\}\}/g, student?.hocKy || "1")
      .replace(/\{\{signatureName\}\}/g, student?.signatureName || "")
      .replace(/\{\{devProfessionalComment\}\}/g, student?.devProfessionalComment || "")
      .replace(/\{\{devPsychologyComment\}\}/g, student?.devPsychologyComment || "")
      .replace(/\{\{devImportantNote\}\}/g, student?.devImportantNote || "")
      .replace(/\{\{devAssessmentResult\}\}/g, student?.devAssessmentResult || "");
  };

  const studentCampusConfig = useMemo(() => {
    if (typeof window === "undefined" || !selectedReportStudent) return null;

    const effCampus = selectedReportStudent.admissionCampus;
    let targetCampus = campuses.find(c => isPreschoolCampusMatch(effCampus, c.campusCode, c.campusName));
    
    if (!targetCampus && campuses.length > 0) {
      targetCampus = campuses[0];
    }
    
    if (targetCampus) {
      const typeKey = (isInvitation ? 'thu_moi' : isCommitment ? 'cam_ket_hoc_tap' : 'thu_chuc_mung') + '_preschool';
      const savedCampus = localStorage.getItem('report_config_' + targetCampus.id + '_' + typeKey);
      const savedGlobal = localStorage.getItem('report_config_global_' + typeKey);
      
      let campusData: any = {};
      let globalData: any = {};
      
      if (savedCampus) {
        try { campusData = JSON.parse(savedCampus); } catch (e) {}
      }
      if (savedGlobal) {
        try { globalData = JSON.parse(savedGlobal); } catch (e) {}
      }
      
      const mergedTitle = globalData.title || campusData.title || (isInvitation ? "THƯ MỜI" : isCommitment ? "BẢN CAM KẾT HỌC TẬP" : "THƯ CHÚC MỪNG");
      
      const mLogo = localStorage.getItem('report_config_master_logo');
      const mBg = localStorage.getItem('report_config_master_background');
      const mFooter = localStorage.getItem('report_config_master_footer');
      const mSig = localStorage.getItem('report_config_master_signature');

      const mergedLogo = mLogo ? mLogo : (globalData.logo || campusData.logo || "");
      const mergedBackground = mBg ? mBg : (globalData.background || campusData.background || "");
      const mergedContent = globalData.content || campusData.content || "";
      const mergedFooter = mFooter ? mFooter : (globalData.footer || campusData.footer || "");
      
      const campusSig = localStorage.getItem('report_config_signature_' + targetCampus.id) || campusData.signature || mSig || "";
      const campusDir = localStorage.getItem('report_config_director_' + targetCampus.id) || campusData.directorName || targetCampus.manager?.fullName || (targetCampus ? getCampusDefaultManager(targetCampus.campusName || targetCampus.campusCode || "") : "Trần Thị Thanh");
      return {
        title: mergedTitle,
        logo: mergedLogo,
        background: mergedBackground,
        content: mergedContent,
        footer: mergedFooter,
        signature: campusSig,
        directorName: campusDir
      };
    }
    return null;
  }, [selectedReportStudent, campuses, isInvitation, isCommitment]);

    const campusTitleSuffix = useMemo(() => {
    if (!selectedReportStudent) return "GLOBAL";
    const effCampus = selectedReportStudent.admissionCampus || "";
    const clean = effCampus.toUpperCase();
    if (clean.includes("CS1") || clean.includes("RIVERSIDE")) return "RIVERSIDE";
    if (clean.includes("CS2") || clean.includes("CENTRAL")) return "CENTRAL";
    if (clean.includes("CS3") || clean.includes("GLOBAL")) return "GLOBAL";
    if (clean.includes("CS4") || clean.includes("HILL")) return "HILL";
    if (clean.includes("CS5") || clean.includes("BEACH")) return "BEACH";
    return "GLOBAL";
  }, [selectedReportStudent]);

  // Suffix tên cơ sở từ dropdown "Chọn cơ sở áp dụng" trong config panel
  const rcCampusTitleSuffix = useMemo(() => {
    if (!rcCampusId) return "";
    const campus = campuses?.find(c => c.id === rcCampusId);
    const name = (campus?.campusName || campus?.campusCode || "").toUpperCase();
    if (name.includes("CS1") || name.includes("RIVERSIDE")) return "RIVERSIDE";
    if (name.includes("CS2") || name.includes("CENTRAL")) return "CENTRAL";
    if (name.includes("CS3") || name.includes("GLOBAL")) return "GLOBAL";
    if (name.includes("CS4") || name.includes("HILL")) return "HILL";
    if (name.includes("CS5") || name.includes("BEACH")) return "BEACH";
    return name.replace("SKY-LINE", "").replace("SKYLINE", "").trim() || "";
  }, [rcCampusId, campuses]);

  const studentSchoolName = useMemo(() => {
    if (!selectedReportStudent) return "TRƯỜNG MẦM NON SKY-LINE";
    const effCampus = selectedReportStudent.admissionCampus || "";
    const clean = effCampus.toUpperCase();
    if (clean.includes("HILL")) {
      return "TRƯỜNG MẦM NON SKY-LINE HILL";
    }
    return "TRƯỜNG MẦM NON SKY-LINE";
  }, [selectedReportStudent]);

  const formattedLetterDate = useMemo(() => {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `Đà Nẵng, ngày ${day} tháng ${month} năm ${year}`;
  }, []);

  // Age & Grade auto-verifier helper
  const getMonthsAndSuggestGrade = useCallback((dobStr: string, batchId: string) => {
    if (!dobStr) return { months: null, suggest: "", surveyDateStr: "" };
    
    // 1. Find the survey date
    let surveyDate = new Date();
    let source = "Ngày hôm nay";
    
    if (batchId) {
      const selectedBatch = periods.flatMap(p => p.batches || []).find(b => b.id === batchId);
      if (selectedBatch?.startDate) {
        surveyDate = new Date(selectedBatch.startDate);
        source = `Ngày bắt đầu đợt: ${surveyDate.toLocaleDateString("vi-VN")}`;
      }
    } else if (periods.find(p => p.id === cPeriodId)?.startDate) {
      const pStart = periods.find(p => p.id === cPeriodId)?.startDate;
      if (pStart) {
        surveyDate = new Date(pStart);
        source = `Ngày bắt đầu kỳ: ${surveyDate.toLocaleDateString("vi-VN")}`;
      }
    } else {
      source = `Ngày hôm nay: ${surveyDate.toLocaleDateString("vi-VN")}`;
    }

    const birth = new Date(dobStr);
    if (isNaN(birth.getTime())) return { months: null, suggest: "", surveyDateStr: "" };

    // 2. Calculate months difference precisely
    let months = (surveyDate.getFullYear() - birth.getFullYear()) * 12 + (surveyDate.getMonth() - birth.getMonth());
    if (surveyDate.getDate() < birth.getDate()) {
      months--;
    }

    // 3. Suggest grade
    let suggest = "";
    if (months >= 12 && months < 18) suggest = "12 đến 18 tháng";
    else if (months >= 18 && months <= 24) suggest = "18 đến 24 tháng";
    else if (months > 24 && months <= 36) suggest = "24 đến 36 tháng";
    else if (months > 36 && months <= 48) suggest = "Mẫu giáo bé";
    else if (months > 48 && months <= 60) suggest = "Mẫu giáo nhỡ";
    else if (months > 60) suggest = "Mẫu giáo lớn";

    return { months, suggest, surveyDateStr: source };
  }, [periods, cPeriodId]);

  const ageInfo = useMemo(() => {
    return getMonthsAndSuggestGrade(cForm.dateOfBirth, cForm.batchId);
  }, [cForm.dateOfBirth, cForm.batchId, getMonthsAndSuggestGrade]);

  const fetchPeriods = useCallback(async () => {
    if (!yearId) return;
    setPLoading(true);
    try {
      const r = await fetch(`/api/preschool-input-assessments?academicYearId=${yearId}`);
      if (r.ok) { const d: Period[] = await r.json(); setRawPeriods(d); if (!cPeriodId) { setCPeriodId("all"); setCBatchId(""); } }
    } catch (e) {
      console.error("fetchPeriods error:", e);
    } finally { setPLoading(false); }
  }, [yearId, cPeriodId]);

  useEffect(() => { fetchPeriods(); }, [fetchPeriods]);

  const fetchChildren = useCallback(async () => {
    if (!cPeriodId) return;
    setCLoading(true);
    try {
      let url = `/api/preschool-input-assessment-students?periodId=${cPeriodId}`;
      if (cBatchId === "none") url += `&batchId=null`; else if (cBatchId === "none") url += `&batchId=null`; else if (cBatchId) url += `&batchId=${cBatchId}`;
      const r = await fetch(url);
      if (r.ok) setChildren(await r.json());
    } catch (e) {
      console.error("fetchChildren error:", e);
    } finally { setCLoading(false); }
  }, [cPeriodId, cBatchId]);

  useEffect(() => { if (tab === "children") fetchChildren(); }, [tab, fetchChildren]);

  const fetchConfigs = useCallback(async () => {
    setCfgLoading(true);
    setCfgSelected([]);
    try { const r = await fetch("/api/preschool-assessment-configs"); if (r.ok) setConfigs(await r.json()); } catch (e) { console.error("fetchConfigs error:", e); } finally { setCfgLoading(false); }
  }, []);

  useEffect(() => { fetchConfigs(); }, [fetchConfigs]);

  // Dev Assess fetches & actions
  const fetchDevAreas = useCallback(async (ageGroup?: string, t?: string) => {
    setDevLoading(true);
    try {
      const currentType = t || devType || "INPUT";
      let url = `/api/preschool-dev-areas?type=${currentType}`;
      if (ageGroup) url += `&ageGroup=${encodeURIComponent(ageGroup)}`;
      const r = await fetch(url);
      if (r.ok) setDevAreas(await r.json());
    } catch (e) {
      console.error("fetchDevAreas error:", e);
    } finally { setDevLoading(false); }
  }, []);

  useEffect(() => {
    if (tab === "devCriteria") {
      fetchDevAreas(ageGroupFilter, devType);
    }
  }, [tab, ageGroupFilter, fetchDevAreas, devType]);

  const fetchStudentSummaries = useCallback(async () => {
    if (!cPeriodId) return;
    setSumLoading(true);
    try {
      let url = `/api/preschool-dev-scores?periodId=${cPeriodId}`;
      if (cBatchId) url += `&batchId=${cBatchId}`;
      const r = await fetch(url);
      if (r.ok) setStudentSummaries(await r.json());
    } catch (e) {
      console.error("fetchStudentSummaries error:", e);
    } finally { setSumLoading(false); }
  }, [cPeriodId, cBatchId]);

  useEffect(() => {
    if (tab === "devAssess" && (devTab === "assess" || devTab === "xetDuyet" || devTab === "dgkqHocThu" || devTab === "xuatThuChucMung" || devTab === "stats")) {
      fetchStudentSummaries();
    }
  }, [tab, devTab, fetchStudentSummaries]);

  const aGradesStr = aGrades.join(",");
  // Assignments Callbacks & Effects
  const fetchAssignments = useCallback(async () => {
    if (!aPeriodId) return;
    setAssignLoading(true);
    try {
      let url = `/api/preschool-input-assessment-assignments?periodId=${aPeriodId}`;
      if (aBatchId && aBatchId !== "all") {
        url += `&batchId=${aBatchId}`;
      } else if (aBatchId === "all") {
        url += `&batchId=all`;
      }
      if (aGradesStr) {
        url += `&grade=${encodeURIComponent(aGradesStr)}`;
      }
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setAssignments(data);
        const assignedUserIds = data.map((a) => a.userId);
        setASelectedTeachers(assignedUserIds);
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi khi tải danh sách phân công", "err");
    } finally {
      setAssignLoading(false);
    }
  }, [aPeriodId, aBatchId, aGradesStr]);

  useEffect(() => {
    if (tab === "assignments") {
      fetchAssignments();
    }
  }, [tab, fetchAssignments]);

  useEffect(() => {
    if (cPeriodId) {
      setAPeriodId(cPeriodId);
    }
  }, [cPeriodId]);

  useEffect(() => {
    if (cBatchId) {
      setABatchId(cBatchId);
    }
  }, [cBatchId]);

  const saveAssignments = async () => {
    if (!aPeriodId || aGrades.length === 0) return notify("Vui lòng chọn đầy đủ Kỳ khảo sát và ít nhất một Nhóm tuổi", "err");
    setASaving(true);
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN",
          periodId: aPeriodId,
          batchId: aBatchId,
          grade: aGrades,
          userIds: aSelectedTeachers
        })
      });
      if (res.ok) {
        notify("Lưu phân công giáo viên thành công!");
        fetchAssignments();
      } else {
        notify("Lỗi khi lưu phân công", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Có lỗi xảy ra", "err");
    } finally {
      setASaving(false);
    }
  };

  const sendTeacherNotification = async (assignmentId, teacherName) => {
    setANotifyingId(assignmentId);
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NOTIFY_SINGLE",
          assignmentId
        })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.success && result.sentCount > 0) {
          notify(`Đã gửi email thông báo cho GV ${teacherName}!`);
        } else {
          notify(`Lỗi gửi email: ${result.errors?.[0] || "Không gửi được email"}`, "err");
        }
      } else {
        notify("Lỗi kết nối gửi thông báo", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi gửi thông báo", "err");
    } finally {
      setANotifyingId(null);
    }
  };

  const sendAllNotifications = async () => {
    if (assignments.length === 0) return notify("Không có giáo viên nào để gửi thông báo", "err");
    setANotifyingAll(true);
    try {
      const res = await fetch("/api/preschool-input-assessment-assignments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "NOTIFY_ALL",
          periodId: aPeriodId,
          batchId: aBatchId,
          grade: aGrades
        })
      });
      if (res.ok) {
        const result = await res.json();
        if (result.success) {
          notify(`Đã gửi thông báo thành công cho ${result.sentCount} giáo viên!`);
          if (result.failedCount > 0) {
            notify(`Gửi thất bại cho ${result.failedCount} giáo viên`, "err");
          }
        } else {
          notify("Gửi thông báo hàng loạt thất bại", "err");
        }
      } else {
        notify("Lỗi kết nối", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi gửi thông báo", "err");
    } finally {
      setANotifyingAll(false);
    }
  };

  const deleteAssignment = async (id, teacherName) => {
    try {
      const res = await fetch(`/api/preschool-input-assessment-assignments?id=${id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        notify(`Đã hủy phân công cho GV ${teacherName}`);
        fetchAssignments();
      } else {
        notify("Lỗi khi hủy phân công", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi", "err");
    }
  };

  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [sendingNotifyId, setSendingNotifyId] = useState<string | null>(null);
  const [workflowDrawerStudentId, setWorkflowDrawerStudentId] = useState<string | null>(null);
  const [workflowDrawerTab, setWorkflowDrawerTab] = useState<"intake" | "health" | "evaluation" | "trial" | "psychology" | "review" | "letters" | "history">("intake");
  const [workflowDrawerSingleTab, setWorkflowDrawerSingleTab] = useState(false);
  const openDossierTab = (
    studentId: string,
    tab: "intake" | "health" | "evaluation" | "trial" | "psychology" | "review" | "letters" | "history" = "intake",
    singleTab = false
  ) => {
    setWorkflowDrawerTab(tab);
    setWorkflowDrawerSingleTab(singleTab);
    setWorkflowDrawerStudentId(studentId);
  };
  const [approvalPreviewModal, setApprovalPreviewModal] = useState<{
    open: boolean;
    loading: boolean;
    sending: boolean;
    studentId: string;
    studentIds?: string[];
    batchName?: string;
    targetRole?: "BGH_MN" | "BGH_RESULT_NOTIFY" | "GDCS" | "RESULT_NOTIFY";
    previewOnlyMode?: boolean;
    viewport?: "desktop" | "mobile";
    resultOutcome?: "DAT" | "CHUA_DAT";
    bghDecision?: "DE_XUAT_DAT" | "DE_XUAT_CHUA_DAT" | "HEN_TRAI_NGHIEM_BO_SUNG";
    studentName: string;
    studentCode: string;
    campus: string;
    subject: string;
    recipients: Array<{ fullName: string; email: string; role: string; isArchiveCopy: boolean }>;
    selectedEmails: string[];
    extraEmails: string;
    html: string;
  }>({
    open: false,
    loading: false,
    sending: false,
    studentId: "",
    studentIds: undefined,
    batchName: undefined,
    targetRole: "GDCS",
    previewOnlyMode: false,
    viewport: "desktop",
    resultOutcome: "DAT",
    studentName: "",
    studentCode: "",
    campus: "",
    subject: "",
    recipients: [],
    selectedEmails: [],
    extraEmails: "",
    html: "",
  });

  const [isPreschoolEmailConfigOpen, setIsPreschoolEmailConfigOpen] = useState(false);
  const [preschoolEmailConfig, setPreschoolEmailConfig] = useState<PreschoolApprovalEmailConfigData>(
    () => JSON.parse(JSON.stringify(DEFAULT_PRESCHOOL_APPROVAL_EMAIL_CONFIG))
  );

  useEffect(() => {
    fetch("/api/assessment-configs?categoryType=APPROVAL_EMAIL_CONFIG")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : data?.configs || data?.data || [];
        if (Array.isArray(list) && list.length > 0) {
          setPreschoolEmailConfig(parseSavedPreschoolApprovalEmailConfig(list));
        }
      })
      .catch(() => {});
  }, []);

  const sendApprovalNotification = async (studentId: string, targetRole: "BGH_MN" | "GDCS" = "GDCS") => {
    setSendingNotifyId(studentId);
    setApprovalPreviewModal((prev) => ({
      ...prev,
      open: true,
      loading: true,
      sending: false,
      studentId,
      studentIds: undefined,
      batchName: undefined,
      targetRole,
      previewOnlyMode: false,
      html: "",
      recipients: [],
      selectedEmails: [],
      extraEmails: "",
    }));
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_APPROVAL_NOTIFICATION",
          studentId,
          targetRole,
          previewOnly: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.preview) {
        const recipients = Array.isArray(data.recipients) ? data.recipients : [];
        setApprovalPreviewModal({
          open: true,
          loading: false,
          sending: false,
          studentId,
          targetRole,
          studentName: data.studentName || "",
          studentCode: data.studentCode || "",
          campus: data.campus || "",
          subject: data.subject || "",
          recipients,
          selectedEmails: recipients.map((r: any) => r.email),
          extraEmails: "",
          html: data.html || "",
        });
      } else {
        setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
        notify(data.error || "Không thể tải bản xem trước email", "err");
      }
    } catch (e) {
      console.error(e);
      setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
      notify("Có lỗi xảy ra khi tải bản xem trước email", "err");
    } finally {
      setSendingNotifyId(null);
    }
  };

  const sendBatchApprovalNotification = async (studentIds: string[], targetRole: "BGH_MN" | "GDCS") => {
    if (!studentIds.length) return;
    const currentBatchObj = availableBatches.find((b: any) => b.id === cBatchId);
    const batchLabel = currentBatchObj?.name || selPeriod?.name || "Đợt khảo sát Mầm non";
    setSendingNotifyId("BATCH_" + targetRole);
    setApprovalPreviewModal((prev) => ({
      ...prev,
      open: true,
      loading: true,
      sending: false,
      studentId: "",
      studentIds,
      batchName: batchLabel,
      targetRole,
      previewOnlyMode: false,
      html: "",
      recipients: [],
      selectedEmails: [],
      extraEmails: "",
    }));
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_BATCH_APPROVAL_NOTIFICATION",
          studentIds,
          targetRole,
          batchName: batchLabel,
          previewOnly: true,
        }),
      });
      const data = await res.json();
      if (res.ok && data.preview) {
        const recipients = Array.isArray(data.recipients) ? data.recipients : [];
        setApprovalPreviewModal({
          open: true,
          loading: false,
          sending: false,
          studentId: "",
          studentIds,
          batchName: batchLabel,
          targetRole,
          studentName: data.studentName || `${studentIds.length} học sinh`,
          studentCode: data.studentCode || `${studentIds.length} HS`,
          campus: data.campus || "",
          subject: data.subject || "",
          recipients,
          selectedEmails: recipients.map((r: any) => r.email),
          extraEmails: "",
          html: data.html || "",
        });
      } else {
        setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
        notify(data.error || "Không thể tạo bản xem trước email theo đợt", "err");
      }
    } catch (e) {
      console.error(e);
      setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
      notify("Có lỗi xảy ra khi tải bản xem trước email theo đợt", "err");
    } finally {
      setSendingNotifyId(null);
    }
  };

  const openBatchEmailPreviewMode = async (
    role: "BGH_MN" | "BGH_RESULT_NOTIFY" | "GDCS" | "RESULT_NOTIFY" = "BGH_MN",
    outcome: "DAT" | "CHUA_DAT" = "DAT",
    isReadOnlyPreview = true,
    bghDecision: "DE_XUAT_DAT" | "DE_XUAT_CHUA_DAT" | "HEN_TRAI_NGHIEM_BO_SUNG" = "DE_XUAT_DAT"
  ) => {
    const sourceStudents = filteredStudents.length > 0 ? filteredStudents : studentSummaries;
    if (!sourceStudents.length) {
      notify("Chưa có hồ sơ học sinh nào trong danh sách để xem trước email.", "err");
      return;
    }
    const ids = sourceStudents.map((st: any) => st.id);
    const currentBatchObj = availableBatches.find((b: any) => b.id === cBatchId);
    const batchLabel = currentBatchObj?.name || selPeriod?.name || "Đợt khảo sát Mầm non";
    const isAutoNotifyTab = role === "RESULT_NOTIFY" || role === "BGH_RESULT_NOTIFY";

    setApprovalPreviewModal((prev) => ({
      ...prev,
      open: true,
      loading: true,
      sending: false,
      studentId: isAutoNotifyTab ? ids[0] : "",
      studentIds: ids,
      batchName: batchLabel,
      targetRole: role,
      previewOnlyMode: isAutoNotifyTab ? true : isReadOnlyPreview,
      resultOutcome: outcome,
      bghDecision,
      viewport: prev.viewport || "desktop",
      html: "",
      recipients: [],
      selectedEmails: [],
      extraEmails: "",
    }));

    try {
      const payload =
        role === "RESULT_NOTIFY"
          ? {
              action: "PREVIEW_GDCS_RESULT_NOTIFICATION",
              studentId: ids[0],
              outcome,
            }
          : role === "BGH_RESULT_NOTIFY"
            ? {
                action: "PREVIEW_BGH_REVIEW_NOTIFICATION",
                studentId: ids[0],
                decision: bghDecision,
              }
            : {
                action: "SEND_BATCH_APPROVAL_NOTIFICATION",
                studentIds: ids,
                targetRole: role,
                batchName: batchLabel,
                previewOnly: true,
              };
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.preview) {
        const recipients = Array.isArray(data.recipients) ? data.recipients : [];
        setApprovalPreviewModal((prev) => ({
          ...prev,
          open: true,
          loading: false,
          sending: false,
          studentId: isAutoNotifyTab ? ids[0] : "",
          studentIds: ids,
          batchName: batchLabel,
          targetRole: role,
          previewOnlyMode: isAutoNotifyTab ? true : isReadOnlyPreview,
          resultOutcome: outcome,
          bghDecision,
          studentName: data.studentName || `${ids.length} học sinh`,
          studentCode: data.studentCode || `${ids.length} HS`,
          campus: data.campus || "",
          subject: data.subject || "",
          recipients,
          selectedEmails: recipients.map((r: any) => r.email),
          extraEmails: "",
          html: data.html || "",
        }));
      } else {
        setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
        notify(data.error || "Không thể tạo bản xem trước email", "err");
      }
    } catch (e) {
      console.error(e);
      setApprovalPreviewModal((prev) => ({ ...prev, open: false, loading: false }));
      notify("Có lỗi xảy ra khi tải bản xem trước email", "err");
    }
  };

  const confirmSendApprovalNotification = async () => {
    const isBatch = Array.isArray(approvalPreviewModal.studentIds) && approvalPreviewModal.studentIds.length > 0;
    if (!isBatch && !approvalPreviewModal.studentId) return;
    if (approvalPreviewModal.selectedEmails.length === 0 && !approvalPreviewModal.extraEmails.trim()) {
      notify("Vui lòng chọn ít nhất 1 người nhận email.", "err");
      return;
    }
    setApprovalPreviewModal((prev) => ({ ...prev, sending: true }));
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          isBatch
            ? {
                action: "SEND_BATCH_APPROVAL_NOTIFICATION",
                studentIds: approvalPreviewModal.studentIds,
                batchName: approvalPreviewModal.batchName,
                targetRole: approvalPreviewModal.targetRole || "GDCS",
                customSubject: approvalPreviewModal.subject,
                selectedEmails: approvalPreviewModal.selectedEmails,
                extraEmails: approvalPreviewModal.extraEmails,
              }
            : {
                action: "SEND_APPROVAL_NOTIFICATION",
                studentId: approvalPreviewModal.studentId,
                targetRole: approvalPreviewModal.targetRole || "GDCS",
                customSubject: approvalPreviewModal.subject,
                selectedEmails: approvalPreviewModal.selectedEmails,
                extraEmails: approvalPreviewModal.extraEmails,
              }
        ),
      });
      const data = await res.json();
      if (res.ok) {
        setApprovalPreviewModal((prev) => ({ ...prev, open: false, sending: false }));
        notify(
          isBatch
            ? `Đã gửi ${data.emailsSent || 1} email theo đợt (${data.studentCount || approvalPreviewModal.studentIds?.length} HS) thành công!`
            : `Đã gửi ${data.emailsSent || 1} email yêu cầu duyệt tới cơ sở ${data.campus || "học sinh"} thành công!`
        );
      } else {
        setApprovalPreviewModal((prev) => ({ ...prev, sending: false }));
        notify(data.error || "Gửi yêu cầu thất bại", "err");
      }
    } catch (e) {
      console.error(e);
      setApprovalPreviewModal((prev) => ({ ...prev, sending: false }));
      notify("Có lỗi xảy ra khi gửi email", "err");
    }
  };

  const sendTuVanEmail = async (studentId: string) => {
    setSendingEmailId(studentId);
    try {
      const res = await fetch("/api/preschool-input-assessment-students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND_REPORT_EMAIL",
          studentId
        })
      });
      if (res.ok) {
        const data = await res.json();
        notify(`Đã gửi báo cáo thành công tới ${data.email || "Tư vấn tuyển sinh cơ sở"}!`);
      } else {
        const errorData = await res.json();
        notify(errorData.error || "Gửi email thất bại", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Có lỗi xảy ra khi gửi email", "err");
    } finally {
      setSendingEmailId(null);
    }
  };

  const openEvaluation = async (student: any) => {
    setEvalStudent(student);
    setStudentScores({});
    setEvalAssignments([]);
    setDevProfComment(student.devProfessionalComment || "");
    setDevPsyComment(student.devPsychologyComment || "");
    setDevNote(student.devImportantNote || "");
    setDevResult(student.devAssessmentResult || "");
    setBghApprovalStatus(student.bghApprovalStatus || "");
    setBghApprovalComment(student.bghApprovalComment || "");
    setGdcsApprovalStatus(student.gdcsApprovalStatus || "");
    setGdcsApprovalComment(student.gdcsApprovalComment || "");
    setBghApprovalUser(student.bghApprovalUser || "");
    setBghApprovalDate(student.bghApprovalDate || "");
    setGdcsApprovalUser(student.gdcsApprovalUser || "");
    setGdcsApprovalDate(student.gdcsApprovalDate || "");
    const defaultPsyDept = (departments || []).find((d: any) => {
      const n = String(d.name || "").toLowerCase().normalize("NFC");
      return n.includes("tâm lý") || n.includes("tam ly") || n.includes("tlhn") || n.includes("tham vấn");
    });
    setEvalNeedPsyB7A(Boolean(student.trialPsychologyScreening) || student.bghApprovalStatus === "CAN_PV_TAM_LY");
    setEvalPsyDeptId(defaultPsyDept?.id || "");
    setEvalPsyTeacherId(student.trialPsychologistId || "");
    const matchedTrialCls = (classes || []).find((c: any) => c.className === student.probationaryClass);
    setEvalTrialGrade(matchedTrialCls?.grade || "");
    setEvalTrialTeacher(student.probationaryTeacher || "");
    setEvalTrialClass(student.probationaryClass || "");
    const defaultMinFollowUp = addBusinessDays(new Date(), 2).toISOString().slice(0, 16);
    setEvalTrialPeriod(
      student.probationaryPeriod && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(student.probationaryPeriod)
        ? student.probationaryPeriod.slice(0, 16)
        : defaultMinFollowUp
    );
    setEvalTrialParentNote(student.probationaryComment || "");
    setSupplementPanelOpen(false);
    setSupplementNote("");
    setSupplementExtraEmails("");
    setSupplementResetBgh(Boolean(student.bghApprovalStatus) && !student.gdcsApprovalStatus);
    setHistoryList([]);
    setExpandedHistoryId(null);
    if (student.studentCode) {
      setLoadingHistory(true);
      fetch(`/api/teacher-assessments?action=getPreschoolRetestHistory&studentCode=${encodeURIComponent(student.studentCode)}`)
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            setHistoryList(data);
          }
          setLoadingHistory(false);
        })
        .catch(err => {
          console.error("Error fetching history:", err);
          setLoadingHistory(false);
        });
    }
    setEvalModal(true);
    setDevLoading(true);
        try {
      const scoresRes = await fetch(`/api/preschool-dev-scores?studentId=${student.id}`);
      let scoredList = [];
      let ageGroup = "";
      if (scoresRes.ok) {
        scoredList = await scoresRes.json();
        const scoreMap: Record<string, { result: string; note: string }> = {};
        for (const sc of scoredList) {
          scoreMap[sc.criteriaId] = { result: sc.result, note: sc.note || "" };
        }
        setStudentScores(scoreMap);
        if (scoredList.length > 0 && scoredList[0].criteria?.ageGroup) {
          ageGroup = scoredList[0].criteria.ageGroup;
        }
      }

      if (!ageGroup) {
        const surveyDate = new Date();
        ageGroup = getSurveyFormAgeGroup(student.grade, surveyDate);
      }
      setActiveAgeGroup(ageGroup);

      const areasRes = await fetch(`/api/preschool-dev-areas?type=INPUT&ageGroup=${encodeURIComponent(ageGroup)}`);
      if (areasRes.ok) {
        setDevAreas(await areasRes.json());
      }
      const targetPeriodId = student.periodId || cPeriodId;
      const targetBatchId = student.batchId || cBatchId;
      let assignUrl = `/api/preschool-input-assessment-assignments?periodId=${targetPeriodId}`;
      if (targetBatchId && targetBatchId !== "all") {
        assignUrl += `&batchId=${targetBatchId}`;
      }
      if (ageGroup) {
        assignUrl += `&grade=${encodeURIComponent(ageGroup)}`;
      }
      const assignRes = await fetch(assignUrl);
      if (assignRes.ok) {
        setEvalAssignments(await assignRes.json());
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi khi tải thông tin đánh giá", "err");
    } finally {
      setDevLoading(false);
    }
  };

  const printCongratulatoryLetter = (student: any) => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      notify("Vui lòng cho phép mở cửa sổ bật lên (popup) để in thư chúc mừng", "err");
      return;
    }

    const dob = student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString("vi-VN") : "—";
    const isProbationPass = student.probationaryResult === "DAT";
    const resultLabel = isProbationPass ? "ĐẠT - SAU HỌC TRẢI NGHIỆM" : "ĐẠT - MIỄN HỌC TRẢI NGHIỆM";
    const descText = isProbationPass 
      ? `Bé đã hoàn thành xuất sắc thời gian học trải nghiệm thực nghiệm và chính thức đủ điều kiện nhập học tại nhà trường. Đây là một kết quả tuyệt vời, ghi nhận sự phát triển và thích nghi xuất sắc toàn diện về thể chất, nhận thức, ngôn ngữ và kỹ năng xã hội của bé.`
      : `Bé đã chính thức đủ điều kiện nhập học trực tiếp và được <span class="highlight">Miễn thời gian Học trải nghiệm thực nghiệm</span> tại nhà trường. Đây là một kết quả tuyệt vời, ghi nhận sự phát triển xuất sắc toàn diện về thể chất, nhận thức, ngôn ngữ và kỹ năng xã hội của bé.`;
    
    printWindow.document.write(`
      <html>
      <head>
        <title>Thư Chúc Mừng - ${student.fullName}</title>
        <style>
          @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800;900&display=swap');
          body {
            font-family: 'Inter', sans-serif;
            background-color: #ffffff;
            color: #1e293b;
            margin: 0;
            padding: 40px;
            display: flex;
            justify-content: center;
          }
          .container {
            width: 100%;
            max-width: 800px;
            border: 4px double #00736E;
            padding: 40px;
            border-radius: 16px;
            box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);
            background: radial-gradient(circle at top left, #F0FDFA 0%, #ffffff 100%);
            position: relative;
          }
          .header {
            text-align: center;
            border-bottom: 2px solid #e2e8f0;
            padding-bottom: 20px;
            margin-bottom: 30px;
          }
          .logo {
            font-size: 24px;
            font-weight: 900;
            color: #1e1b4b;
            letter-spacing: -1px;
            margin-bottom: 5px;
          }
          .subtitle {
            font-size: 10px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 2px;
          }
          .title {
            text-align: center;
            font-size: 28px;
            font-weight: 900;
            color: #00736E;
            margin: 20px 0;
            letter-spacing: -0.5px;
            text-transform: uppercase;
          }
          .content {
            font-size: 15px;
            line-height: 1.8;
            color: #334155;
            margin-bottom: 40px;
          }
          .highlight {
            font-weight: 800;
            color: #1e293b;
          }
          .success-badge {
            display: inline-block;
            background-color: #f0fdf4;
            color: #16a34a;
            border: 1px solid #bbf7d0;
            padding: 2px 10px;
            border-radius: 9999px;
            font-weight: 800;
            font-size: 13px;
          }
          .info-table {
            width: 100%;
            border-collapse: collapse;
            margin: 25px 0;
          }
          .info-table td {
            padding: 10px 15px;
            border: 1px solid #e2e8f0;
            font-size: 14px;
          }
          .info-table td.label {
            font-weight: 600;
            color: #64748b;
            width: 30%;
            background-color: #f8fafc;
          }
          .info-table td.val {
            font-weight: 700;
            color: #0f172a;
          }
          .signatures {
            margin-top: 60px;
            display: flex;
            justify-content: space-between;
          }
          .signature-box {
            text-align: center;
            width: 40%;
          }
          .signature-title {
            font-size: 12px;
            font-weight: 800;
            color: #64748b;
            text-transform: uppercase;
            letter-spacing: 1px;
            margin-bottom: 60px;
          }
          .signature-name {
            font-weight: 800;
            color: #1e293b;
            font-size: 14px;
          }
          @media print {
            body {
              padding: 0;
            }
            .container {
              box-shadow: none;
              border: 4px double #000000;
              background: none;
            }
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <div class="logo">SKY-LINE SYSTEM</div>
            <div class="subtitle">Hệ thống Giáo dục Sky-Line</div>
          </div>
          <div class="title">Thư Chúc Mừng Nhập Học</div>
          <div class="content">
            <p>Kính gửi Quý phụ huynh học sinh <span class="highlight">${student.fullName}</span>,</p>
            <p>Ban Giám Hiệu Hệ thống Giáo dục Mầm non Sky-Line trân trọng gửi lời chúc mừng nồng nhiệt nhất đến Gia đình và Bé. Dựa trên kết quả Khảo sát phát triển toàn diện của trẻ và kết quả phê duyệt chính thức từ Hội đồng Tuyển sinh, nhà trường trân trọng thông báo:</p>
            
            <table class="info-table" className="border border-slate-200 border-collapse">
              <tr>
                <td class="label" className="p-2 border border-slate-200">Họ và tên học sinh</td>
                <td class="val" className="p-2 border border-slate-200">${student.fullName}</td>
              </tr>
              <tr>
                <td class="label" className="p-2 border border-slate-200">Mã học sinh</td>
                <td class="val" className="p-2 border border-slate-200">${student.studentCode}</td>
              </tr>
              <tr>
                <td class="label" className="p-2 border border-slate-200">Ngày sinh</td>
                <td class="val" className="p-2 border border-slate-200">${dob}</td>
              </tr>
              <tr>
                <td class="label" className="p-2 border border-slate-200">Nhóm tuổi tuyển sinh</td>
                <td class="val" className="p-2 border border-slate-200">${student.grade || "—"}</td>
              </tr>
              <tr>
                <td class="label" className="p-2 border border-slate-200">Cơ sở đăng ký học</td>
                <td class="val" className="p-2 border border-slate-200">${student.admissionCampus || "—"}</td>
              </tr>
              <tr>
                <td class="label" className="p-2 border border-slate-200">Kết quả xét duyệt</td>
                <td class="val" className="p-2 border border-slate-200"><span class="success-badge">${resultLabel}</span></td>
              </tr>
            </table>

            <p>${descText}</p>
            <p>Nhà trường xin kính mời Quý phụ huynh liên hệ Bộ phận Tuyển sinh tại Cơ sở để hoàn tất thủ tục nhập học chính thức cho bé theo đúng thời gian quy định.</p>
            <p>Sky-Line rất vinh hạnh được đồng hành cùng Gia đình trên hành trình nâng bước và nuôi dưỡng những năm tháng đầu đời tươi đẹp nhất của bé!</p>
          </div>
          <div class="signatures">
            <div class="signature-box" style="visibility: hidden;">
              <div class="signature-title">Người lập phiếu</div>
            </div>
            <div class="signature-box">
              <div class="signature-title">HỘI ĐỒNG TUYỂN SINH</div>
              <div class="signature-name">Đại diện Hội đồng</div>
            </div>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
          }
        </script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };


    const printProbationaryAssessment = async (student: any) => {
    notify("Đang chuẩn bị phiếu in...", "info");
    try {
      const ageGroup = getProbationAgeGroup(student.grade);
      const areasRes = await fetch(`/api/preschool-dev-areas?type=PROBATION&ageGroup=${encodeURIComponent(ageGroup)}`);
      let loadedAreas: any[] = [];
      if (areasRes.ok) {
        loadedAreas = await areasRes.json();
      }
      
      let scores: Record<string, any> = {};
      if (student.probationaryScoreText) {
        try {
          scores = JSON.parse(student.probationaryScoreText);
        } catch (e) {
          console.error(e);
        }
      } else if (probStudent && probStudent.id === student.id) {
        scores = probScores;
      }
      
      const probPeriodVal = student.probationaryPeriod || (probStudent && probStudent.id === student.id ? probPeriod : "") || "";
      const probClassVal = student.probationaryClass || (probStudent && probStudent.id === student.id ? probClass : "") || "";
      const probTeacherVal = student.probationaryTeacher || (probStudent && probStudent.id === student.id ? probTeacher : "") || "";
      const probResultVal = student.probationaryResult || (probStudent && probStudent.id === student.id ? probResult : "") || "";
      const probCommentVal = student.probationaryComment || (probStudent && probStudent.id === student.id ? probComment : "") || "";

      const dob = student.dateOfBirth ? new Date(student.dateOfBirth).toLocaleDateString("vi-VN") : "—";
      
      const printWindow = window.open("", "_blank");
      if (!printWindow) {
        notify("Vui lòng cho phép mở cửa sổ bật lên (popup) để in phiếu", "err");
        return;
      }
      
      let tableRowsHtml = "";
      loadedAreas.forEach(area => {
        if (!area.criteria || area.criteria.length === 0) return;
        
        area.criteria.forEach((crit, critIdx) => {
          const score = scores[crit.id] || { result: "", note: "" };
          const check1 = score.result === "CHUA_THE_HIEN" ? "✓" : "";
          const check2 = score.result === "BAT_DAU_THE_HIEN" ? "✓" : "";
          const check3 = score.result === "THE_HIEN_TOT" ? "✓" : "";
          const noteText = score.note || "";
          
          tableRowsHtml += "<tr>";
          if (critIdx === 0) {
            tableRowsHtml += `<td class="area-cell" rowspan="${area.criteria.length}" className="p-2 border border-slate-200">${area.name}</td>`;
          }
          tableRowsHtml += `<td class="crit-cell" className="p-2 border border-slate-200">${crit.name}</td>`;
          tableRowsHtml += `<td class="check-cell" className="p-2 border border-slate-200">${check1}</td>`;
          tableRowsHtml += `<td class="check-cell" className="p-2 border border-slate-200">${check2}</td>`;
          tableRowsHtml += `<td class="check-cell" className="p-2 border border-slate-200">${check3}</td>`;
          tableRowsHtml += `<td class="note-cell" className="p-2 border border-slate-200">${noteText}</td>`;
          tableRowsHtml += "</tr>";
        });
      });

      if (!tableRowsHtml) {
        tableRowsHtml = `<tr><td colspan="6" style="text-align: center; color: #94a3b8; padding: 20px;" className="p-2 border border-slate-200">Chưa có dữ liệu tiêu chí đánh giá cho nhóm tuổi này.</td></tr>`;
      }

      const conclusionText = probResultVal === "DAT" ? "Đạt" : probResultVal === "CHUA_DAT" ? "Chưa đạt" : "";
      const dotLines = `................................................................................................................................................................................................<br/>................................................................................................................................................................................................<br/>................................................................................................................................................................................................`;

      printWindow.document.write(`
        <html>
        <head>
          <title>Phiếu Đánh Giá Học Trải Nghiệm - ${student.fullName}</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Times+New+Roman:wght@400;700&display=swap');
            body {
              font-family: 'Times New Roman', Times, serif;
              color: #000;
              margin: 0;
              padding: 40px;
              font-size: 14px;
              line-height: 1.5;
            }
            .print-container {
              max-width: 800px;
              margin: 0 auto;
              background: #ffffff;
            }
            .doc-title {
              text-align: center;
              font-size: 18px;
              font-weight: bold;
              margin-bottom: 5px;
            }
            .doc-subtitle {
              text-align: center;
              font-size: 14px;
              margin-bottom: 25px;
            }
            .student-info {
              margin-bottom: 20px;
              line-height: 2.2;
            }
            .assessment-table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 30px;
            }
            .assessment-table th, .assessment-table td {
              border: 1px solid #000;
              padding: 8px;
              vertical-align: middle;
            }
            .assessment-table th {
              background-color: #0da176;
              color: white;
              font-weight: bold;
              text-align: center;
              font-size: 14px;
            }
            .assessment-table td.area-cell {
              font-weight: bold;
              text-align: center;
              text-transform: uppercase;
              width: 15%;
            }
            .assessment-table td.crit-cell {
              width: 35%;
            }
            .assessment-table td.check-cell {
              text-align: center;
              font-weight: bold;
              width: 12%;
            }
            .assessment-table td.note-cell {
              width: 14%;
            }
            @media print {
              body { padding: 0; }
              .print-container { max-width: 100%; }
              .assessment-table th {
                background-color: #0da176 !important;
                -webkit-print-color-adjust: exact;
                color-adjust: exact;
                color: white !important;
              }
            }
          </style>
        </head>
        <body>
          <div class="print-container">
            <div class="doc-title">PHIẾU ĐÁNH GIÁ HỌC TRẢI NGHIỆM</div>
            <div class="doc-subtitle">(Dành cho ${student.grade || "nhà trẻ 18 đến 24 tháng"})</div>

            <div class="student-info">
              Họ và tên trẻ: <span style="display:inline-block; width: 220px; border-bottom: 1px dotted #000; padding-left: 5px;">${student.fullName}</span> 
              Thời gian học trải nghiệm: <span style="display:inline-block; width: 230px; border-bottom: 1px dotted #000; padding-left: 5px;">${probPeriodVal || ''}</span>
              <br/>
              Lớp học trải nghiệm : <span style="display:inline-block; width: 220px; border-bottom: 1px dotted #000; padding-left: 5px;">${probClassVal || ''}</span> 
              Giáo viên: <span style="display:inline-block; width: 230px; border-bottom: 1px dotted #000; padding-left: 5px;">${probTeacherVal || ''}</span>
            </div>

            <table class="assessment-table" className="border border-slate-200 border-collapse">
              <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                <tr className="text-[11px] font-semibold whitespace-nowrap">
                  <th colspan="2" className="p-2 border border-white/15 font-semibold">Nội dung đánh giá</th>
                  <th colspan="3" className="p-2 border border-white/15 font-semibold">Kết quả</th>
                  <th rowspan="2" className="p-2 border border-white/15 font-semibold">Ghi chú</th>
                </tr>
                <tr className="text-[11px] font-semibold whitespace-nowrap">
                  <th className="p-2 border border-white/15 font-semibold">Lĩnh vực</th>
                  <th className="p-2 border border-white/15 font-semibold">Tiêu chí</th>
                  <th className="p-2 border border-white/15 font-semibold">Chưa<br/>thể hiện</th>
                  <th className="p-2 border border-white/15 font-semibold">Bắt đầu<br/>thể hiện</th>
                  <th className="p-2 border border-white/15 font-semibold">Thể hiện<br/>tốt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                ${tableRowsHtml}
              </tbody>
            </table>

            <div style="font-weight: bold; margin-bottom: 5px;">
              KẾT LUẬN SAU THỜI GIAN HỌC TRẢI NGHIỆM: <span style="font-weight: normal;">(Đạt / Chưa đạt; Ghi chú thêm):</span>
              <span style="font-weight: normal; margin-left: 10px;">${conclusionText}</span>
            </div>
            <div style="line-height: 2; margin-bottom: 30px;">
              ${probCommentVal ? probCommentVal.replace(/\n/g, '<br/>') : dotLines}
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
            }
          </script>
        </body>
        </html>
      `);
      printWindow.document.close();
    } catch (e) {
      console.error(e);
      notify("Lỗi hệ thống khi tải phiếu in", "err");
    }
  };

  // Static list of standard preschool grades
  const uniquePreschoolClassGrades = [
    "Nhà trẻ 12-18 tháng",
    "Nhà trẻ 18-24 tháng",
    "Nhà trẻ 24-36 tháng",
    "Mẫu giáo bé",
    "Mẫu giáo nhỡ",
    "Mẫu giáo lớn"
  ];

  // Memoize filtered classes and teachers based on chosen Campus/Grade
  const filteredClassesForAssign = useMemo(() => {
    if (!assignCampusId) return [];
    return classes.filter((c: any) => {
      const matchCampus = c.campusId === assignCampusId;
      const matchGrade = !assignGrade || c.grade === assignGrade;
      return matchCampus && matchGrade;
    });
  }, [classes, assignCampusId, assignGrade]);

  const psychologistTeachers = useMemo(() => {
    const isPsy = (t: any) => {
      const hay = `${t.departmentRel?.name || ""} ${t.department || ""} ${t.position || ""} ${t.role || ""} ${t.specialization || ""} ${t.teacherName || ""}`.toLowerCase();
      return hay.includes("tâm lý") || hay.includes("tam ly") || hay.includes("tlhn") || hay.includes("psych") || hay.includes("tham vấn");
    };
    const primary = teachers.filter(isPsy);
    const others = teachers.filter(t => !isPsy(t));
    return { primary, others };
  }, [teachers]);

  const openAssignModal = async (student: any) => {
    setAssignStudent(student);
    const matchedCampus = campuses.find((c: any) =>
      isPreschoolCampusMatch(student.admissionCampus, c.campusCode, c.campusName) ||
      c.campusName === student.admissionCampus ||
      c.id === student.admissionCampus
    );
    const matchedClass = student.probationaryClass
      ? classes.find((c: any) => c.className === student.probationaryClass)
      : null;
    const matchedTeacher = student.probationaryTeacher
      ? teachers.find((t: any) => t.teacherName === student.probationaryTeacher)
      : null;

    setAssignCampusId(matchedClass?.campusId || (matchedCampus ? matchedCampus.id : (campuses[0]?.id || "")));
    setAssignGrade(matchedClass?.grade || "");
    setAssignClassId(matchedClass?.id || "");
    setAssignTeacherId(matchedTeacher?.id || "");
    setAssignPeriod(student.probationaryPeriod || "");
    setAssignTrialResult(student.probationaryResult || "");
    setAssignTrialComment(student.probationaryComment || "");
    setAssignTrialBghStatus(student.probationaryBghStatus || "");
    setAssignTrialBghComment(student.probationaryBghComment || "");
    setAssignPsyScreening(Boolean(student.trialPsychologyScreening));
    setAssignPsychologistId(student.trialPsychologistId || "");
    setAssignSendPsyEmail(!student.trialPsychologyEmailSentAt);
    setAssignPsyMeta({
      emailSentAt: student.trialPsychologyEmailSentAt || null,
      status: student.trialPsychologyStatus || "",
      confirmedAt: student.trialPsychologyConfirmedAt || null,
      feedback: student.trialPsychologyFeedback || "",
      conclusion: student.trialPsychologyConclusion || "",
      psychologistEmail: student.trialPsychologistEmail || "",
      psychologistName: student.trialPsychologistName || "",
    });
    setAssignInitialScores({});
    setAssignTrialScores({});
    setAssignPsyCriteriaMap({});
    setAssignDevAreas([]);
    setIsAssignModalOpen(true);
    setAssignLoadingForm(true);

    try {
      const inputAgeGroup = getSurveyFormAgeGroup(student.grade);
      const [areasRes, initScoresRes, probRes] = await Promise.all([
        fetch(`/api/preschool-dev-areas?type=INPUT&ageGroup=${encodeURIComponent(inputAgeGroup)}`),
        fetch(`/api/preschool-dev-scores?studentId=${encodeURIComponent(student.id)}`),
        fetch(`/api/preschool-probationary-assessment?studentId=${encodeURIComponent(student.id)}`)
      ]);

      if (areasRes.ok) {
        const areasData = await areasRes.json();
        setAssignDevAreas(Array.isArray(areasData) ? areasData : []);
      }

      if (initScoresRes.ok) {
        const scList = await initScoresRes.json();
        const map: Record<string, { result: string; note: string }> = {};
        if (Array.isArray(scList)) {
          scList.forEach((sc: any) => {
            map[sc.criteriaId] = { result: sc.result || "", note: sc.note || "" };
          });
        }
        setAssignInitialScores(map);
      }

      if (probRes.ok) {
        const pData = await probRes.json();
        if (pData.probationaryPeriod) setAssignPeriod(pData.probationaryPeriod);
        if (pData.probationaryResult !== undefined) setAssignTrialResult(pData.probationaryResult || "");
        if (pData.probationaryComment !== undefined) setAssignTrialComment(pData.probationaryComment || "");
        if (pData.probationaryBghStatus !== undefined) setAssignTrialBghStatus(pData.probationaryBghStatus || "");
        if (pData.probationaryBghComment !== undefined) setAssignTrialBghComment(pData.probationaryBghComment || "");
        if (pData.probationaryScoreText) {
          try {
            const parsed = JSON.parse(pData.probationaryScoreText);
            if (parsed && typeof parsed === "object") setAssignTrialScores(parsed);
          } catch {}
        }
        if (pData.trialPsychologyScreening !== undefined) {
          setAssignPsyScreening(Boolean(pData.trialPsychologyScreening));
        }
        if (pData.trialPsychologistId) {
          setAssignPsychologistId(pData.trialPsychologistId);
        }
        if (pData.trialPsychologyCriteriaJson) {
          try {
            const parsedPsy = JSON.parse(pData.trialPsychologyCriteriaJson);
            if (parsedPsy && typeof parsedPsy === "object") setAssignPsyCriteriaMap(parsedPsy);
          } catch {}
        }
        setAssignSendPsyEmail(!pData.trialPsychologyEmailSentAt);
        setAssignPsyMeta({
          emailSentAt: pData.trialPsychologyEmailSentAt || null,
          status: pData.trialPsychologyStatus || "",
          confirmedAt: pData.trialPsychologyConfirmedAt || null,
          feedback: pData.trialPsychologyFeedback || "",
          conclusion: pData.trialPsychologyConclusion || "",
          psychologistEmail: pData.trialPsychologistEmail || "",
          psychologistName: pData.trialPsychologistName || "",
        });
      }
    } catch (e) {
      console.error("openAssignModal load error:", e);
    } finally {
      setAssignLoadingForm(false);
    }
  };

  const handleAssignClassChange = (classId: string) => {
    setAssignClassId(classId);
    // Find class to auto-select its homeroom teacher
    const chosenClass = classes.find((c: any) => c.id === classId);
    if (chosenClass && chosenClass.homeroomTeacherId) {
      const firstTeacherId = chosenClass.homeroomTeacherId.split(",")[0].trim();
      setAssignTeacherId(firstTeacherId);
    } else {
      setAssignTeacherId("");
    }
  };

  const saveAssignment = async (forceResendPsyEmail = false) => {
    if (!assignStudent) return;
    const chosenClass = classes.find((c: any) => c.id === assignClassId);
    const chosenTeacher = teachers.find((t: any) => t.id === assignTeacherId);
    const effectiveClassName = chosenClass ? chosenClass.className : (assignStudent.probationaryClass || "");
    const effectiveTeacherName = chosenTeacher ? chosenTeacher.teacherName : (assignStudent.probationaryTeacher || "");

    if (!effectiveClassName) {
      notify("Vui lòng chọn Tên lớp học trải nghiệm", "err");
      return;
    }
    if (!effectiveTeacherName) {
      notify("Vui lòng chọn Giáo viên đánh giá học trải nghiệm", "err");
      return;
    }
    if (assignPsyScreening && !assignPsychologistId) {
      notify("Vui lòng chọn GV Tâm lý để đánh giá sàng lọc tâm lý", "err");
      return;
    }

    const chosenPsychologist = teachers.find((t: any) => t.id === assignPsychologistId);
    const flaggedCriteriaNames: string[] = [];
    assignDevAreas.forEach(area => {
      (area.criteria || []).forEach(crit => {
        if (assignPsyCriteriaMap[crit.id]) {
          flaggedCriteriaNames.push(`[${area.name}] ${crit.name}`);
        }
      });
    });

    setSavingAssignment(true);
    try {
      const r = await fetch("/api/preschool-probationary-assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: assignStudent.id,
          probationaryClass: effectiveClassName,
          probationaryTeacher: effectiveTeacherName,
          probationaryPeriod: assignPeriod,
          probationaryScoreText: JSON.stringify(assignTrialScores),
          probationaryResult: assignTrialResult,
          probationaryComment: assignTrialComment,
          probationaryBghStatus: assignTrialBghStatus,
          probationaryBghComment: assignTrialBghComment,
          trialPsychologyScreening: assignPsyScreening,
          trialPsychologistId: assignPsyScreening ? assignPsychologistId : "",
          trialPsychologistName: assignPsyScreening ? (chosenPsychologist?.teacherName || assignPsyMeta.psychologistName || "") : "",
          trialPsychologistEmail: assignPsyScreening ? (chosenPsychologist?.email || chosenPsychologist?.user?.email || assignPsyMeta.psychologistEmail || "") : "",
          trialPsychologyCriteriaJson: JSON.stringify(assignPsyCriteriaMap),
          flaggedCriteriaNames,
          sendPsychologyEmail: assignPsyScreening && (forceResendPsyEmail || assignSendPsyEmail),
          psychologyNote: assignTrialComment,
        })
      });

      const resData = await r.json().catch(() => ({}));
      if (r.ok) {
        setIsAssignModalOpen(false);
        fetchStudentSummaries();
        if (assignPsyScreening && resData.emailSent) {
          notify(`Đã lưu phiếu học trải nghiệm & gửi email xác nhận tới GV Tâm lý (${resData.psychologistEmail || ""})!`);
        } else if (assignPsyScreening && resData.emailError) {
          notify(`Đã lưu phiếu học trải nghiệm, nhưng gửi email GV Tâm lý lỗi: ${resData.emailError}`, "err");
        } else {
          notify("Đã lưu phân công & kết quả đánh giá học trải nghiệm thành công!");
        }
      } else {
        notify("Lỗi khi lưu phân công học trải nghiệm: " + (resData?.error || "Vui lòng thử lại"), "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi kết nối hệ thống", "err");
    } finally {
      setSavingAssignment(false);
    }
  };

  const openProbationary = async (student: any) => {
    setProbStudent(student);
    setProbScores({});
    setProbPeriod(student.probationaryPeriod || "");
    setProbClass(student.probationaryClass || "");
    setProbTeacher(student.probationaryTeacher || "");
    setProbResult(student.probationaryResult || "");
    setProbComment(student.probationaryComment || "");
    setProbBghStatus(student.probationaryBghStatus || "");
    setProbBghComment(student.probationaryBghComment || "");
    setProbBghUser(student.probationaryBghUser || "");
    setProbBghDate(student.probationaryBghDate || "");
    setProbBghLog(student.probationaryBghLog || "");
    setProbTeacherLog(student.probationaryTeacherLog || "");
    setProbModal(true);
    setDevLoading(true);
    try {
      const ageGroup = getProbationAgeGroup(student.grade);
      const areasRes = await fetch(`/api/preschool-dev-areas?type=PROBATION&ageGroup=${encodeURIComponent(ageGroup)}`);
      if (areasRes.ok) {
        setDevAreas(await areasRes.json());
      }
      if (student.probationaryScoreText) {
        try {
          const parsed = JSON.parse(student.probationaryScoreText);
          setProbScores(parsed);
        } catch (e) {
          console.error("Error parsing probationaryScoreText:", e);
        }
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi khi tải thông tin đánh giá học trải nghiệm", "err");
    } finally {
      setDevLoading(false);
    }
  };

  const saveProbationary = async () => {
    if (!probStudent) return;
    setSavingProb(true);
    try {
      const r = await fetch("/api/preschool-probationary-assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: probStudent.id,
          probationaryScoreText: JSON.stringify(probScores),
          probationaryResult: probResult,
          probationaryComment: probComment,
          probationaryPeriod: probPeriod,
          probationaryClass: probClass,
          probationaryTeacher: probTeacher,
          probationaryBghStatus: probBghStatus,
          probationaryBghComment: probBghComment
        })
      });
      if (r.ok) {
        setProbModal(false);
        fetchStudentSummaries();
        notify("Đã lưu kết quả đánh giá học trải nghiệm");
      } else {
        notify("Lỗi khi lưu kết quả đánh giá học trải nghiệm", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi hệ thống", "err");
    } finally {
      setSavingProb(false);
    }
  };

  const evalFormCompleteness = useMemo(() => {
    const nonPhysical: DevCriteria[] = [];
    let heightCrit: DevCriteria | null = null;
    let weightCrit: DevCriteria | null = null;
    for (const area of devAreas || []) {
      const isTheChat =
        area.code === "THE_CHAT" ||
        area.code?.includes("THE_CHAT") ||
        area.name?.toLowerCase().includes("thể chất");
      for (const crit of area.criteria || []) {
        const isH = isTheChat && (crit.code?.endsWith("_01") || crit.name?.toLowerCase().includes("chiều cao"));
        const isW = isTheChat && (crit.code?.endsWith("_02") || crit.name?.toLowerCase().includes("cân nặng"));
        if (isH) heightCrit = crit;
        else if (isW) weightCrit = crit;
        else nonPhysical.push(crit);
      }
    }
    const totalDev = nonPhysical.length;
    const scoredDev = nonPhysical.filter((c) => Boolean(studentScores[c.id]?.result)).length;
    const missingDev = Math.max(0, totalDev - scoredDev);
    const isDevIncomplete = !devLoading && totalDev > 0 && scoredDev < totalDev;

    const hasMeasure = (c: DevCriteria | null) => {
      if (!c) return true;
      const raw = studentScores[c.id]?.note || "";
      const part = raw.includes("|") ? raw.split("|")[0] : raw;
      const num = parseFloat(part.replace(/[^\d.]/g, ""));
      return !isNaN(num) && num > 0;
    };
    const missingMedical = !devLoading && (!hasMeasure(heightCrit) || !hasMeasure(weightCrit));
    const missingComment = !devLoading && !String(devProfComment || "").trim();

    const missingItems: string[] = [];
    if (isDevIncomplete) {
      missingItems.push(
        scoredDev === 0
          ? `Chưa chấm tiêu chí phát triển nào (0/${totalDev} tiêu chí B5/B4B)`
          : `Chưa chấm đủ tiêu chí phát triển (${scoredDev}/${totalDev}, còn thiếu ${missingDev} tiêu chí B5/B4B)`
      );
    }
    if (missingMedical) {
      missingItems.push("Chưa có đủ chỉ số đo Y tế Chiều cao / Cân nặng (B4A)");
    }
    if (missingComment) {
      missingItems.push("Chưa có nhận xét đánh giá chuyên môn của GV khảo sát");
    }

    return {
      totalDev,
      scoredDev,
      missingDev,
      isDevIncomplete,
      missingMedical,
      missingComment,
      missingItems,
    };
  }, [devAreas, studentScores, devProfComment, devLoading]);

  const openSupplementPanel = () => {
    setSupplementMissingCriteria(evalFormCompleteness.isDevIncomplete || evalFormCompleteness.totalDev > 0);
    setSupplementMissingComment(evalFormCompleteness.missingComment);
    setSupplementMissingMedical(evalFormCompleteness.missingMedical);
    setSupplementResetBgh(Boolean(bghApprovalStatus) && !gdcsApprovalStatus);
    setSupplementPanelOpen(true);
  };

  const handleRequestFormSupplement = async () => {
    if (!evalStudent?.id) return;
    const items: string[] = [];
    if (supplementMissingCriteria) {
      items.push(
        evalFormCompleteness.totalDev > 0
          ? `Hoàn thiện chấm đủ tiêu chí phát triển B5/B4B (hiện mới chấm ${evalFormCompleteness.scoredDev}/${evalFormCompleteness.totalDev} tiêu chí)`
          : "Hoàn thiện chấm đầy đủ tiêu chí phát triển B5/B4B"
      );
    }
    if (supplementMissingComment) {
      items.push("Bổ sung nhận xét đánh giá chuyên môn / tâm lý của GV khảo sát");
    }
    if (supplementMissingMedical) {
      items.push("Bổ sung đầy đủ chỉ số đo Y tế Chiều cao / Cân nặng (B4A)");
    }
    if (items.length === 0 && !supplementNote.trim()) {
      notify("Vui lòng chọn ít nhất một hạng mục cần bổ sung hoặc nhập nội dung yêu cầu.", "err");
      return;
    }

    setSendingSupplementReq(true);
    try {
      const res = await fetch(`/api/preschool-workflow/${evalStudent.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REQUEST_FORM_SUPPLEMENT",
          missingItems: items,
          note: supplementNote.trim(),
          includeMedical: supplementMissingMedical,
          resetBghApproval: supplementResetBgh && Boolean(bghApprovalStatus) && !gdcsApprovalStatus,
          extraEmails: supplementExtraEmails.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data?.error || "Không thể gửi yêu cầu bổ sung phiếu.", "err");
        return;
      }
      if (data.resetApplied) {
        setBghApprovalStatus("");
        setBghApprovalUser("");
        setBghApprovalDate("");
        setBghApprovalComment(
          `[Yêu cầu bổ sung phiếu] ${supplementNote.trim() || items.join("; ")}`
        );
      }
      setSupplementPanelOpen(false);
      setSupplementNote("");
      setSupplementExtraEmails("");
      fetchStudentSummaries();
      const recStr = Array.isArray(data.recipients) && data.recipients.length > 0 ? data.recipients.join(", ") : "";
      if (data.emailSent) {
        notify(
          `Đã gửi email Yêu cầu bổ sung phiếu tới ${recStr || "bộ phận phụ trách"}${data.resetApplied ? " và tạm hoàn trả trạng thái chờ bổ sung." : "."}`,
          "ok"
        );
      } else {
        notify(
          `Đã ghi nhận Yêu cầu bổ sung phiếu trên hệ thống${data.resetApplied ? " (đã hoàn trả trạng thái chờ bổ sung)" : ""}${data.emailError ? ` — Lưu ý gửi email: ${data.emailError}` : "."}`,
          "ok"
        );
      }
    } catch (e: any) {
      notify(e?.message || "Lỗi kết nối khi gửi yêu cầu bổ sung phiếu.", "err");
    } finally {
      setSendingSupplementReq(false);
    }
  };

  const saveEvaluation = async () => {
    if (!evalStudent) return;
    const approvalSet = new Set(["DE_XUAT_DAT", "DE_XUAT_CHUA_DAT", "DAT", "DAT_MIEN_HOC_THU", "KHONG_DAT", "CHUA_DAT"]);
    const tryingNewBghApproval =
      Boolean(bghApprovalStatus) &&
      approvalSet.has(bghApprovalStatus.toUpperCase()) &&
      bghApprovalStatus !== (evalStudent.bghApprovalStatus || "");
    const tryingGdcsApproval =
      Boolean(gdcsApprovalStatus) &&
      approvalSet.has(gdcsApprovalStatus.toUpperCase());

    if (evalFormCompleteness.isDevIncomplete && (tryingNewBghApproval || tryingGdcsApproval)) {
      notify(
        `Phiếu đánh giá mới chấm ${evalFormCompleteness.scoredDev}/${evalFormCompleteness.totalDev} tiêu chí B5/B4B. Vui lòng gửi "Yêu cầu bổ sung phiếu" trước khi duyệt!`,
        "err"
      );
      openSupplementPanel();
      return;
    }
    if (bghApprovalStatus === "HEN_TRAI_NGHIEM") {
      if (!evalTrialTeacher.trim() || !evalTrialClass.trim() || !evalTrialPeriod.trim()) {
        notify("Trường hợp B7B bắt buộc chọn đủ Khối, Lớp trải nghiệm, Tên GV và Thời gian hẹn mới.", "err");
        return;
      }
      const b7bCheck = validateFollowUpBusinessDays(new Date(), evalTrialPeriod);
      if (!b7bCheck.valid) {
        notify(b7bCheck.reason || "Thời gian hẹn trải nghiệm (B7B) phải tối thiểu sau 2 ngày làm việc.", "err");
        return;
      }
    }
    setSavingEval(true);
    try {
      const scoresPayload = Object.entries(studentScores).map(([criteriaId, val]) => ({
        criteriaId,
        result: val.result,
        note: val.note
      }));
      const r = await fetch("/api/preschool-dev-scores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          studentId: evalStudent.id, 
          scores: scoresPayload, 
          devProfessionalComment: devProfComment, 
          devPsychologyComment: devPsyComment, 
          devImportantNote: devNote, 
          devAssessmentResult: devResult,
          bghApprovalStatus,
          bghApprovalComment,
          gdcsApprovalStatus,
          gdcsApprovalComment
        })
      });
      if (r.ok) {
        const extraMsgs: string[] = [];
        // Đồng bộ B7A Cần PV tâm lý (tự động gửi email GV Tâm lý) và/hoặc B7B Hẹn trải nghiệm
        if (evalNeedPsyB7A || bghApprovalStatus === "HEN_TRAI_NGHIEM") {
          const psyTeacher = evalNeedPsyB7A
            ? (teachers || []).find((t: any) => (t.user?.id || t.id) === evalPsyTeacherId)
            : null;
          const psyName = psyTeacher?.teacherName || psyTeacher?.user?.fullName || "";
          const psyEmail = psyTeacher?.email || psyTeacher?.user?.email || "";
          try {
            const wfRes = await fetch(`/api/preschool-workflow/${evalStudent.id}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "SAVE_TRIAL_WORKFLOW",
                ...(bghApprovalStatus === "HEN_TRAI_NGHIEM"
                  ? {
                      probationaryTeacher: evalTrialTeacher.trim(),
                      probationaryClass: evalTrialClass.trim(),
                      probationaryPeriod: new Date(evalTrialPeriod).toLocaleString("vi-VN"),
                      probationaryComment: evalTrialParentNote.trim() || bghApprovalComment || "",
                    }
                  : {}),
                trialPsychologyScreening: evalNeedPsyB7A,
                trialPsychologistId: evalNeedPsyB7A ? (psyTeacher?.user?.id || evalPsyTeacherId || null) : null,
                trialPsychologistName: evalNeedPsyB7A ? (psyName || null) : null,
                trialPsychologistEmail: evalNeedPsyB7A ? (psyEmail || null) : null,
                psychologyNote: devPsyComment || bghApprovalComment || "Cần phỏng vấn / khảo sát tâm lý ngay lập tức (B7A)",
                sendPsychologyEmail: Boolean(evalNeedPsyB7A),
              }),
            });
            const wfData = await wfRes.json().catch(() => ({}));
            if (evalNeedPsyB7A) {
              const targetLabel = psyName ? `${psyName} & Tổ trưởng Tổ Tâm lý` : "Tổ trưởng Tổ Tâm lý";
              extraMsgs.push(
                wfData?.emailSent
                  ? `Đã gửi email khẩn PV tâm lý (B7A) tới ${targetLabel}.`
                  : `Đã ghi nhận yêu cầu PV tâm lý (B7A) cho ${targetLabel}.`
              );
            }
            if (bghApprovalStatus === "HEN_TRAI_NGHIEM") {
              // Tạo Lần khảo sát mới (B7B) trên cùng hồ sơ, giữ nguyên toàn bộ lịch sử & kết quả các lần trước
              await fetch(`/api/preschool-workflow/${evalStudent.id}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "SCHEDULE_FOLLOWUP",
                  scheduledAt: evalTrialPeriod,
                  note: evalTrialParentNote.trim() || `Lớp: ${evalTrialClass.trim()} · GV: ${evalTrialTeacher.trim()}`,
                }),
              }).catch(() => {});
              extraMsgs.push(`Đã tạo Lần khảo sát mới B7B (${evalTrialClass.trim()} · ${evalTrialTeacher.trim()} · ${new Date(evalTrialPeriod).toLocaleString("vi-VN")}).`);
            }
          } catch {}
        }

        setEvalModal(false);
        fetchStudentSummaries();
        notify(`Đã lưu kết quả đánh giá & định tuyến thành công!${extraMsgs.length ? " " + extraMsgs.join(" ") : ""}`, "ok");

        // Gửi email kết quả xét duyệt Mầm non tới GĐCS, Tư vấn Cơ sở & Ban KT&ĐBCL
        if (gdcsApprovalStatus) {
          try {
            const finalBatchId = cBatchId || evalStudent?.batchId;
            const finalBatchName = availableBatches.find((b: any) => b.id === finalBatchId)?.name || "Đợt khảo sát Mầm non";
            const finalPeriodName = selPeriod?.name || "Kỳ Khảo sát Tuyển sinh Mầm non";
            const admissionResultStr = gdcsApprovalStatus === "DAT" || gdcsApprovalStatus === "DAT_MIEN_HOC_THU" 
              ? "Đạt - Miễn học trải nghiệm" 
              : gdcsApprovalStatus === "DAT_HOC_THU" 
                ? "Đạt - Học trải nghiệm" 
                : gdcsApprovalStatus === "KHONG_DAT" 
                  ? "Không đạt" 
                  : gdcsApprovalStatus;

            fetch("/api/admin/send-approval-result-email", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                periodId: cPeriodId !== "all" ? cPeriodId : evalStudent?.periodId,
                periodName: finalPeriodName,
                batchId: finalBatchId,
                batchName: finalBatchName,
                campusId: evalStudent?.campusId || cCampusFilter,
                campusName: evalStudent?.admissionCampus || cCampusFilter,
                approverName: currentUser?.fullName || "Giám đốc Cơ sở",
                approverRole: isGDCSUser ? "Giám đốc Cơ sở" : "Hội đồng Tuyển sinh",
                isPreschool: true,
                students: [{
                  studentCode: evalStudent.studentCode,
                  fullName: evalStudent.fullName,
                  dateOfBirth: evalStudent.dateOfBirth,
                  gender: evalStudent.gender,
                  grade: evalStudent.grade,
                  surveyFormType: "Mầm non",
                  admissionResult: admissionResultStr,
                  directorNote: gdcsApprovalComment || devResult || devNote || ""
                }]
              })
            }).then(res => res.json()).then(mailRes => {
              if (mailRes.success) {
                notify("Đã gửi email thông báo kết quả đến GĐCS, Tư vấn Cơ sở, Giáo vụ Cơ sở và Ban KT&ĐBCL!", "ok");
              }
            }).catch(() => {});
          } catch(mailErr) {}
        }
      } else {
        const errData = await r.json().catch(() => null);
        notify(errData?.error || "Lỗi khi lưu đánh giá", "err");
      }
    } catch (e: any) {
      console.error(e);
      notify(e?.message || "Lỗi kết nối khi lưu đánh giá", "err");
    } finally {
      setSavingEval(false);
    }
  };

  const exportDevExcel = () => {
    if (filteredStudents.length === 0) return;
    try {
      const exportData = studentSummaries
        .filter(s => !cSearch || s.studentCode.toLowerCase().includes(cSearch.toLowerCase()) || s.fullName.toLowerCase().includes(cSearch.toLowerCase()))
        .filter(s => {
          if (!approvalFilter) return true;
          const res = s.generalResult;
          if (approvalFilter === "CHUA_DUYET") {
            return !res || res === "" || res === "CHUA_DUYET" || res === "Chưa duyệt";
          }
          if (approvalFilter === "DAT_MIEN_HOC_THU") {
            return res === "DAT_MIEN_HOC_THU" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử");
          }
          if (approvalFilter === "DAT_HOC_THU") {
            return res === "DAT_HOC_THU" || (res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU";
          }
          if (approvalFilter === "DAT") {
            return res === "DAT" || res === "Đạt";
          }
          if (approvalFilter === "KHONG_DAT") {
            return res === "KHONG_DAT" || res === "Không đạt";
          }
          if (approvalFilter === "Y_KIEN_KHAC") {
            return res === "Y_KIEN_KHAC" || res === "Ý kiến khác";
          }
          return res === approvalFilter;
        })
        .map((s, idx) => ({
          "STT": idx + 1,
          "Mã bé": s.studentCode,
          "Họ và tên": s.fullName,
          "Ngày sinh": s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : "—",
          "Giới tính": s.gender || "—",
          "Nhóm tuổi": s.grade || "—",
          "Cơ sở": s.admissionCampus || "—",
          "Thể chất": s.theChatSummary || "Chưa đánh giá",
          "Nhận thức": s.nhanThucSummary || "Chưa đánh giá",
          "Ngôn ngữ": s.ngonNguSummary || "Chưa đánh giá",
          "Tình cảm - Kỹ năng XH - TM": s.tinhCamXhTmSummary || "Chưa đánh giá",
          "Giáo viên đánh giá": s.teacherComment || "Chưa có nhận xét",
          "Duyệt BGH MN": s.bghApprovalStatus 
            ? `${s.bghApprovalStatus === "DAT_MIEN_HOC_THU" ? "Đạt - Miễn Học Trải Nghiệm" : s.bghApprovalStatus === "DAT_HOC_THU" ? "Đạt - Học Trải Nghiệm" : s.bghApprovalStatus === "DAT" ? "Đạt" : s.bghApprovalStatus === "KHONG_DAT" ? "Không đạt" : "Ý kiến khác"}${s.bghApprovalComment ? ` - Ý kiến: ${s.bghApprovalComment}` : ""}` 
            : "Chưa duyệt",
          "Duyệt GĐCS": s.gdcsApprovalStatus 
            ? `${s.gdcsApprovalStatus === "DAT_MIEN_HOC_THU" ? "Đạt - Miễn Học Trải Nghiệm" : s.gdcsApprovalStatus === "DAT_HOC_THU" ? "Đạt - Học Trải Nghiệm" : s.gdcsApprovalStatus === "DAT" ? "Đạt" : s.gdcsApprovalStatus === "KHONG_DAT" || s.gdcsApprovalStatus === "CHUA_DAT" ? "Không đạt" : "Ý kiến khác"}${s.gdcsApprovalComment ? ` - Ý kiến: ${s.gdcsApprovalComment}` : ""}` 
            : "Chưa duyệt",
          "Kết quả Duyệt": s.generalResult || "Chưa duyệt"
        }));

      const ws = XLSX.utils.json_to_sheet(exportData);
      
      const maxLens = Object.keys(exportData[0] || {}).map(key => {
        let maxLen = key.length;
        for (const row of exportData) {
          const val = String((row as any)[key] || "");
          if (val.length > maxLen) maxLen = val.length;
        }
        return { wch: Math.min(Math.max(maxLen + 3, 10), 50) };
      });
      ws['!cols'] = maxLens;

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Xet_Duyet_Hoc_Thu");
      XLSX.writeFile(wb, `Xet_Duyet_Hoc_Thu_Mam_Non_${new Date().toISOString().slice(0, 10)}.xlsx`);
      notify("Xuất Excel thành công!");
    } catch (e) {
      console.error(e);
      notify("Lỗi khi xuất Excel", "err");
    }
  };

  const openAddCriteria = (areaId: string) => {
    setEditCriteria(null);
    setCriteriaForm({ areaId, code: "", name: "", ageGroup: ageGroupFilter });
    setCriteriaModal(true);
  };

  const openEditCriteria = (crit: DevCriteria) => {
    setEditCriteria(crit);
    setCriteriaForm({ areaId: crit.areaId, code: crit.code, name: crit.name, ageGroup: crit.ageGroup });
    setCriteriaModal(true);
  };

  const saveCriteria = async () => {
    if (!criteriaForm.code.trim() || !criteriaForm.name.trim()) return notify("Cần nhập đầy đủ thông tin", "err");
    setSavingCriteria(true);
    try {
      const payload = editCriteria
        ? { action: "UPDATE_CRITERIA", id: editCriteria.id, name: criteriaForm.name, ageGroup: criteriaForm.ageGroup }
        : { action: "CREATE_CRITERIA", ...criteriaForm };
      const r = await fetch("/api/preschool-dev-areas", {
        method: editCriteria ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (r.ok) {
        setCriteriaModal(false);
        fetchDevAreas(ageGroupFilter);
        notify(editCriteria ? "Đã cập nhật tiêu chí" : "Đã thêm tiêu chí mới");
      } else {
        const data = await r.json();
        notify(data.error || "Có lỗi xảy ra", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi", "err");
    } finally {
      setSavingCriteria(false);
    }
  };

  const doDeleteCriteria = async (id: string) => {
    try {
      const r = await fetch(`/api/preschool-dev-areas?type=criteria&id=${id}`, { method: "DELETE" });
      if (r.ok) {
        fetchDevAreas(ageGroupFilter);
        notify("Đã xóa tiêu chí");
      } else {
        notify("Lỗi khi xóa", "err");
      }
    } catch (e) {
      console.error(e);
      notify("Lỗi", "err");
    }
  };

  // Report Config useEffects and helpers
  useEffect(() => {
    if (campuses && campuses.length > 0 && !rcCampusId) {
      setRcCampusId(campuses[0].id);
    }
  }, [campuses, rcCampusId]);

  useEffect(() => {
    if (typeof window !== "undefined" && rcCampusId && rcReportType) {
      const selectedCampus = campuses.find(c => c.id === rcCampusId);
      const defaultManagerName = selectedCampus?.manager?.fullName || (selectedCampus ? getCampusDefaultManager(selectedCampus.campusName || selectedCampus.campusCode || "") : "");
      const typeKey = rcReportType + "_preschool";
      const savedCampus = localStorage.getItem('report_config_' + rcCampusId + '_' + typeKey);
      const savedGlobal = localStorage.getItem('report_config_global_' + typeKey);
      let campusData: any = {};
      let globalData: any = {};
      if (savedCampus) { try { campusData = JSON.parse(savedCampus); } catch (e) {} }
      if (savedGlobal) { try { globalData = JSON.parse(savedGlobal); } catch (e) {} }
      
      const mLogo = localStorage.getItem('report_config_master_logo');
      const mBg = localStorage.getItem('report_config_master_background');
      const mFooter = localStorage.getItem('report_config_master_footer');
      
      if (mLogo !== null && mLogo !== undefined) setRcLogo(mLogo);
      else if (globalData.logo || campusData.logo) setRcLogo(globalData.logo || campusData.logo || "");
      
      if (mBg !== null && mBg !== undefined) setRcBackground(mBg);
      else if (globalData.background || campusData.background) setRcBackground(globalData.background || campusData.background || "");
      
      if (mFooter !== null && mFooter !== undefined) setRcFooter(mFooter);
      else if (globalData.footer || campusData.footer) setRcFooter(globalData.footer || campusData.footer || "");
      
      setRcTitle(globalData.title || campusData.title || (rcReportType === "thu_moi" ? "THƯ MỜI" : rcReportType === "cam_ket_hoc_tap" ? "BẢN CAM KẾT HỌC TẬP" : "THƯ CHÚC MỪNG"));
      const defaultText = rcReportType === "thu_moi" ? defaultPreschoolInvitation : rcReportType === "cam_ket_hoc_tap" ? defaultPreschoolCommitment : defaultPreschoolCongratulations;
      setRcContent(globalData.content || campusData.content || defaultText);
      const savedSignature = localStorage.getItem('report_config_signature_' + rcCampusId) || campusData.signature || localStorage.getItem('report_config_master_signature') || "";
      const savedDirector = localStorage.getItem('report_config_director_' + rcCampusId) || campusData.directorName || defaultManagerName;
      setRcSignature(savedSignature);
      setRcDirectorName(savedDirector);
    }
  }, [rcCampusId, rcReportType, campuses]);

  const handleRcLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { const reader = new FileReader(); reader.onloadend = () => { setRcLogo(reader.result as string); }; reader.readAsDataURL(file); }
  };
  const handleRcSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { const reader = new FileReader(); reader.onloadend = () => { setRcSignature(reader.result as string); }; reader.readAsDataURL(file); }
  };
  const handleRcBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { const reader = new FileReader(); reader.onloadend = () => { setRcBackground(reader.result as string); }; reader.readAsDataURL(file); }
  };
  const handleRcFooterUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { const reader = new FileReader(); reader.onloadend = () => { setRcFooter(reader.result as string); }; reader.readAsDataURL(file); }
  };

  const savePreschoolReportConfig = () => {
    if (!rcCampusId) return notify("Vui lòng chọn Cơ sở", "err");
    if (!rcReportType) return notify("Vui lòng chọn Loại báo cáo", "err");
    const typeKey = rcReportType + "_preschool";
    const globalData = { title: rcTitle, logo: rcLogo, background: rcBackground, content: rcContent, footer: rcFooter };
    localStorage.setItem('report_config_global_' + typeKey, JSON.stringify(globalData));
    localStorage.setItem('report_config_master_logo', rcLogo || "");
    localStorage.setItem('report_config_master_background', rcBackground || "");
    localStorage.setItem('report_config_master_footer', rcFooter || "");
    localStorage.setItem('report_config_master_signature', rcSignature || "");
    localStorage.setItem('report_config_signature_' + rcCampusId, rcSignature || "");
    localStorage.setItem('report_config_director_' + rcCampusId, rcDirectorName || "");
    const campusData = { signature: rcSignature, directorName: rcDirectorName, title: rcTitle, logo: rcLogo, background: rcBackground, content: rcContent, footer: rcFooter };
    localStorage.setItem('report_config_' + rcCampusId + '_' + typeKey, JSON.stringify(campusData));
    notify("Đã lưu cấu hình báo cáo Mầm non thành công!");
  };

  // Period actions
  const openAddPeriod = async () => {
    setEditP(null);
    setPForm({ code: "", name: "", assignedUserId: "", startDate: "", endDate: "", description: "", status: "ACTIVE", surveyType: "KHAO_SAT_LE" });
    setPModal(true);
    try {
      const r = await fetch("/api/preschool-input-assessments?get_next_code=true&surveyType=KHAO_SAT_LE");
      if (r.ok) {
        const res = await r.json();
        if (res.nextCode) {
          setPForm(prev => {
            const nextState = { ...prev, code: res.nextCode };
            nextState.name = `Khảo sát lẻ cơ sở - ${res.nextCode}`;
            return nextState;
          });
        }
      }
    } catch (e) {
      console.error("Error fetching next period code:", e);
    }
  };
  const openEditPeriod = (p: Period) => { setEditP(p); setPForm({ code: p.code, name: p.name, assignedUserId: p.assignedUserId || "", startDate: p.startDate?.slice(0,10) || "", endDate: p.endDate?.slice(0,10) || "", description: p.description || "", status: p.status, surveyType: p.surveyType || "KHAO_SAT_LE" }); setPModal(true); };
  const savePeriod = async () => {
    if (!pForm.code.trim() || !pForm.name.trim()) return notify("Cần nhập Mã và Tên", "err");
    const r = await fetch("/api/preschool-input-assessments", { method: editP ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: editP ? "UPDATE_PERIOD" : "CREATE_PERIOD", id: editP?.id, data: { ...pForm, academicYearId: yearId } }) });
    if (r.ok) { setPModal(false); fetchPeriods(); notify(editP ? "Đã cập nhật kỳ" : "Đã tạo kỳ mới"); } else notify("Lỗi", "err");
  };
  const doDeletePeriod = async (id: string) => { const r = await fetch(`/api/preschool-input-assessments?type=period&id=${id}`, { method: "DELETE" }); if (r.ok) { fetchPeriods(); notify("Đã xóa kỳ"); } };

  // Batch actions
  const openAddBatch = (pid: string) => {
    setTargetPeriodId(pid);
    setEditB(null);
    const period = periods.find(p => p.id === pid);
    const nextNum = period && period.batches && period.batches.length > 0 ? Math.max(...period.batches.map(b => b.batchNumber)) + 1 : 1;
    setBForm({
      batchNumber: String(nextNum),
      name: "KSĐV_Tất cả _ Đợt " + nextNum,
      startDate: "",
      endDate: "",
      status: "ACTIVE",
      campusId: "",
      assignedUserId: ""
    });
    setBModal(true);
  };
  const openEditBatch = (b: Batch) => {
    setTargetPeriodId(b.periodId);
    setEditB(b);
    let baseName = b.name;
    const parts = b.name.split(" _ ");
    if (parts.length >= 6 && parts[3] === "KSĐV") {
      baseName = parts[4];
    } else if (parts.length >= 6 && parts[4] === "") {
      baseName = parts[3];
    } else if (parts.length === 5) {
      baseName = parts[3];
    } else if (parts.length >= 5) {
      baseName = parts[4];
    } else {
      const m = b.name.match(/Đợt \d+ - (.*?) \|/);
      if (m) baseName = m[1];
      else {
        const m2 = b.name.match(/Đợt \d+ - (.*)/);
        if (m2) baseName = m2[1];
      }
    }
    setBForm({
      batchNumber: String(b.batchNumber),
      name: baseName,
      startDate: b.startDate?.slice(0,10) || "",
      endDate: b.endDate?.slice(0,10) || "",
      status: b.status,
      campusId: b.campusId || "",
      assignedUserId: b.assignedUserId || ""
    });
    setBModal(true);
  };
  const saveBatch = async () => {
    if (!bForm.name.trim() || !bForm.startDate || !bForm.endDate) return notify("Cần nhập Tên Đợt KS, Ngày bắt đầu và kết thúc", "err");
    const campus = campuses.find(c => c.id === bForm.campusId);
    const campusName = campus ? (campus.campusCode || campus.campusName) : "Tất cả";
    const startStr = bForm.startDate.split('-').reverse().join('/');
    const endStr = bForm.endDate.split('-').reverse().join('/');
    const period = periods.find(p => p.id === targetPeriodId);
    const periodName = period ? period.name : "Tên đợt";
    let periodCode = period ? (period.code || period.name) : "";
    if (periodName.toLowerCase().normalize("NFC").includes("khảo sát lẻ") || periodName.toLowerCase().normalize("NFC").includes("khảo sát le")) {
      periodCode = "KSL";
    }
    const fullName = `${campusName} _ ${periodCode} _ Đợt ${bForm.batchNumber || "1"} _ ${bForm.name || "Tên Đợt KS"} _ ${endStr}`;
    const r = await fetch("/api/preschool-input-assessments", { method: editB ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: editB ? "UPDATE_BATCH" : "CREATE_BATCH", id: editB?.id, data: { ...bForm, name: fullName, periodId: targetPeriodId, batchNumber: parseInt(bForm.batchNumber) || 1 } }) });
    if (r.ok) { setBModal(false); fetchPeriods(); notify(editB ? "Đã cập nhật đợt" : "Đã tạo đợt mới"); } else notify("Lỗi", "err");
  };
  const doDeleteBatch = async (id: string) => { const r = await fetch(`/api/preschool-input-assessments?type=batch&id=${id}`, { method: "DELETE" }); if (r.ok) { fetchPeriods(); notify("Đã xóa đợt"); } };

  // Child actions
  const openAddChild = async () => {
    setEditC(null);
    let genCode = "MN001";
    try { const r = await fetch("/api/preschool-input-assessment-students?get_max_code=true"); if (r.ok) { const res = await r.json(); if (res.nextCode) genCode = "MN" + res.nextCode.replace(/^\D+/, ""); } } catch {}
    const initBatch = cBatchId || (periods.find(p => p.id === cPeriodId)?.batches?.[0]?.id || "");
    const batch = periods.flatMap(p => p.batches || []).find(b => b.id === initBatch);
    const campus = campuses.find(c => c.id === batch?.campusId);
    const initCampus = campus ? campus.campusName : "";
    setCForm({ studentCode: genCode, fullName: "", dateOfBirth: "", gender: "", grade: "", admissionCampus: initCampus, surveyFormType: "", batchId: initBatch, admissionResult: "" });
    setCModal(true);
  };
  const openEditChild = (child: PreschoolChild) => { setEditC(child); setCForm({ studentCode: child.studentCode, fullName: child.fullName, dateOfBirth: child.dateOfBirth?.slice(0,10) || "", gender: child.gender || "", grade: child.grade || "", admissionCampus: child.admissionCampus || "", surveyFormType: child.surveyFormType || "", batchId: child.batchId || "", admissionResult: child.admissionResult || "" }); setCModal(true); };
  const saveChild = async () => {
    if (!cForm.studentCode.trim() || !cForm.fullName.trim()) return notify("Cần nhập Mã bé và Họ tên", "err");
    const r = editC
      ? await fetch("/api/preschool-input-assessment-students", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editC.id, data: cForm }) })
      : await fetch("/api/preschool-input-assessment-students", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "CREATE", data: { ...cForm, periodId: cPeriodId, batchId: cForm.batchId || cBatchId || null } }) });
    if (r.ok) { setCModal(false); fetchChildren(); notify(editC ? "Đã cập nhật bé" : "Đã thêm bé mới"); } else notify("Lỗi", "err");
  };
  const doDeleteChild = async (id: string) => { await fetch(`/api/preschool-input-assessment-students?id=${id}`, { method: "DELETE" }); fetchChildren(); notify("Đã xóa"); };
  const doDeleteSelected = async () => { await fetch(`/api/preschool-input-assessment-students?ids=${cSelected.join(",")}`, { method: "DELETE" }); setCSelected([]); fetchChildren(); notify(`Đã xóa ${cSelected.length} bé`); };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; if (!file || !cPeriodId || cPeriodId === "all") return;
    setImporting(true);
    try {
      const d = await file.arrayBuffer();
      const wb = XLSX.read(d);
      let ws: any = null; let headerRowIndex = -1;
      for (const sheetName of wb.SheetNames) {
        const currentWs = wb.Sheets[sheetName];
        const rawData = XLSX.utils.sheet_to_json(currentWs, { header: 1 }) as any[][];
        for (let i = 0; i < rawData.length; i++) {
          if (rawData[i].some((cell: any) => { const c = String(cell).toLowerCase(); return c.includes("mã") || c.includes("bé") || c.includes("tên") || c.includes("hs"); })) { headerRowIndex = i; ws = currentWs; break; }
        }
        if (ws) break;
      }
      if (!ws || headerRowIndex === -1) { notify("Không tìm thấy dữ liệu trong file", "err"); return; }
      const rows = XLSX.utils.sheet_to_json(ws, { range: headerRowIndex, defval: "" }) as any[];
      const findVal = (row: any, kws: string[]) => { for (const key of Object.keys(row)) { if (kws.some(kw => key.toLowerCase().includes(kw.toLowerCase()))) return row[key]; } return null; };
      const mapped = rows.map((row: any) => {
        const studentCode = String(findVal(row, ["mã", "ma be", "studentcode"]) || "").trim();
        const fullName = String(findVal(row, ["họ và tên", "họ tên", "fullname"]) || "").trim();
        const grade = String(findVal(row, ["lớp / nhóm tuổi", "nhóm tuổi", "lớp", "khối", "grade"]) || "").trim();
        const gender = String(findVal(row, ["giới tính", "gender"]) || "").trim();
        const admissionCampus = String(findVal(row, ["cơ sở", "co so", "admissioncampus", "cơ sở ks"]) || "").trim();
        const surveyFormType = String(findVal(row, ["hệ ks", "he ks", "surveyformtype", "hệ khảo sát"]) || "").trim();
        let parsedDate = null;
        const rawDate = findVal(row, ["ngày sinh", "ngay sinh"]);
        if (rawDate) {
          if (typeof rawDate === "number") { const date = new Date(Math.round((rawDate - 25569) * 86400 * 1000)); parsedDate = new Date(date.getTime() + date.getTimezoneOffset() * 60000).toISOString(); }
          else if (typeof rawDate === "string") { const parts = rawDate.split(/[\/\-]/); if (parts.length === 3 && parts[0].length <= 2) parsedDate = `${parts[2]}-${parts[1].padStart(2, "0")}-${parts[0].padStart(2, "0")}T00:00:00.000Z`; else { const date = new Date(rawDate); if (!isNaN(date.getTime())) parsedDate = date.toISOString(); } }
        }
        return {
          studentCode,
          fullName,
          dateOfBirth: parsedDate,
          gender: gender || null,
          grade: grade || null,
          admissionCampus: admissionCampus || (cBatchId ? (periods.flatMap(p => p.batches || []).find(b => b.id === cBatchId) ? campuses.find(c => c.id === periods.flatMap(p => p.batches || []).find(b => b.id === cBatchId)?.campusId)?.campusName || null : null) : null),
          surveyFormType: surveyFormType || null,
          periodId: cPeriodId,
          batchId: cBatchId || null
        };
      }).filter((r: any) => r.studentCode && r.fullName);
      const res = await fetch("/api/preschool-input-assessment-students", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "BULK_CREATE", data: mapped }) });
      if (res.ok) { const dr = await res.json(); notify(`Import ${dr.created || 0} bé thành công`); fetchChildren(); }
      else { const err = await res.json().catch(() => ({})); notify("Lỗi: " + (err.error || ""), "err"); }
    } finally { setImporting(false); if (fileRef.current) fileRef.current.value = ""; }
  };

  const downloadTemplate = () => {
    const ws = XLSX.utils.json_to_sheet([
      { "Mã bé": "MN001", "Họ và tên": "Nguyễn Bé An", "Ngày sinh": "15/08/2022", "Giới tính": "Nữ", "Nhóm tuổi": "18 đến 24 tháng", "Cơ sở": "Skyline Hill", "Hệ KS": "Chất lượng cao" },
      { "Mã bé": "MN002", "Họ và tên": "Trần Bé Minh", "Ngày sinh": "20/03/2021", "Giới tính": "Nam", "Nhóm tuổi": "24 đến 36 tháng", "Cơ sở": "Skyline Central", "Hệ KS": "Song ngữ" },
    ], { header: ["Mã bé", "Họ và tên", "Ngày sinh", "Giới tính", "Nhóm tuổi", "Cơ sở", "Hệ KS"] });
    ws['!cols'] = [{ wch: 12 }, { wch: 25 }, { wch: 14 }, { wch: 12 }, { wch: 18 }, { wch: 15 }, { wch: 15 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Danh_sach_be");
    XLSX.writeFile(wb, "Form_Mau_Them_Be_Mam_Non.xlsx");
  };

  // Config actions
  const openAddCfg = (type: string) => { setEditCfg(null); setCfgForm({ categoryType: type, code: "", name: "" }); setCfgModal(true); };
  const openEditCfg = (c: AssessmentConfig) => { setEditCfg(c); setCfgForm({ categoryType: c.categoryType, code: c.code, name: c.name }); setCfgModal(true); };
  const saveCfg = async () => {
    if (!cfgForm.code.trim() || !cfgForm.name.trim()) return notify("Cần nhập Mã và Tên", "err");
    const r = editCfg
      ? await fetch("/api/preschool-assessment-configs", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editCfg.id, name: cfgForm.name, code: cfgForm.code }) })
      : await fetch("/api/preschool-assessment-configs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cfgForm) });
    if (r.ok) { setCfgModal(false); fetchConfigs(); notify("Đã lưu"); }
  };
  const doDeleteCfg = async (id: string) => { await fetch(`/api/preschool-assessment-configs?id=${id}`, { method: "DELETE" }); fetchConfigs(); notify("Đã xóa"); };
  const doBulkDeleteCfg = async () => {
    if (cfgSelected.length === 0) return;
    await fetch(`/api/preschool-assessment-configs?ids=${cfgSelected.join(",")}`, { method: "DELETE" });
    setCfgSelected([]);
    fetchConfigs();
    notify("Đã xóa các mục đã chọn");
  };

  const filtChildren = useMemo(() => children.filter(c => !cSearch || c.studentCode.toLowerCase().includes(cSearch.toLowerCase()) || c.fullName.toLowerCase().includes(cSearch.toLowerCase())), [children, cSearch]);
  const reportChildren = useMemo(() => { let all = children; if (rptBatchId === "none") all = all.filter(c => !c.batchId); else if (rptBatchId !== "all" && rptBatchId) all = all.filter(c => c.batchId === rptBatchId); return all; }, [children, rptBatchId]);
  const rptStats = useMemo(() => {
    const total = reportChildren.length;
    const passed = reportChildren.filter(c => c.admissionResult && (c.admissionResult.toUpperCase().includes("ĐẠT") || c.admissionResult === "Học trải nghiệm")).length;
    const failed = reportChildren.filter(c => c.admissionResult && c.admissionResult.toUpperCase().includes("KHÔNG")).length;
    const pending = total - passed - failed;
    const gradeStats = grades.map(g => ({ grade: g, count: reportChildren.filter(c => c.grade === g).length }));
    return { total, passed, pending, failed, gradeStats };
  }, [reportChildren, grades]);

  const assignedTeachers = useMemo(() => {
    if (!evalStudent) return "";
    if (devLoading && !evalAssignments.length) return "Đang tải...";
    if (!evalAssignments.length) return "Chưa phân công";
    
    // Determine isStage2
    const batchObj = periods.find(p => p.id === (evalStudent.periodId || cPeriodId))?.batches?.find((b: any) => b.id === evalStudent.batchId);
    const dateObj = batchObj?.startDate ? new Date(batchObj.startDate) : null;
    const isStage2 = dateObj ? (!isNaN(dateObj.getTime()) && dateObj.getMonth() >= 0 && dateObj.getMonth() <= 4) : false;

    const matches = evalAssignments.filter(a => {
      const studentPeriodId = evalStudent.periodId || cPeriodId;
      if (a.periodId !== studentPeriodId) return false;
      
      const ag = (a.grade || "").trim();
      const form = (activeAgeGroup || "").trim();
      let isMatch = ag === form;
      if (ag === "Nhà trẻ 12-18 tháng" && form === "12 đến 18 tháng") isMatch = true;
      else if (ag === "Nhà trẻ 18-24 tháng" && form === "18 đến 24 tháng") isMatch = true;
      else if (ag === "Nhà trẻ 24-36 tháng") {
        if (isStage2 && form === "24 đến 36 tháng") isMatch = true;
        if (!isStage2 && form === "18 đến 24 tháng") isMatch = true;
      }
      else if (ag === "Nhà trẻ" && ["12 đến 18 tháng", "18 đến 24 tháng", "24 đến 36 tháng"].includes(form)) {
        isMatch = true;
      }
      if (isStage2) {
        if (form === "12 đến 18 tháng" && ag === "12 đến 18 tháng") isMatch = true;
        else if (form === "18 đến 24 tháng" && ag === "18 đến 24 tháng") isMatch = true;
        else if (form === "24 đến 36 tháng" && ag === "24 đến 36 tháng") isMatch = true;
        else if (form === "3 đến 4 tuổi" && (ag === "Mẫu giáo bé" || ag === "3 đến 4 tuổi")) isMatch = true;
        else if (form === "4 đến 5 tuổi" && (ag === "Mẫu giáo nhỡ" || ag === "4 đến 5 tuổi")) isMatch = true;
        else if (form === "5 đến 6 tuổi" && (ag === "Mẫu giáo lớn" || ag === "5 đến 6 tuổi")) isMatch = true;
      } else {
        if (form === "12 đến 18 tháng" && ag === "12 đến 18 tháng") isMatch = true;
        else if (form === "18 đến 24 tháng" && (ag === "18 đến 24 tháng" || ag === "24 đến 36 tháng")) isMatch = true;
        else if (form === "24 đến 36 tháng" && (ag === "Mẫu giáo bé" || ag === "3 đến 4 tuổi")) isMatch = true;
        else if (form === "3 đến 4 tuổi" && (ag === "Mẫu giáo nhỡ" || ag === "4 đến 5 tuổi")) isMatch = true;
        else if (form === "4 đến 5 tuổi" && (ag === "Mẫu giáo lớn" || ag === "5 đến 6 tuổi")) isMatch = true;
      }

      if (!isMatch) return false;
      return !a.batchId || a.batchId === evalStudent.batchId;
    });
    if (matches.length === 0) {
      return evalStudent?.assignedTeachers && evalStudent.assignedTeachers !== "Chưa phân công"
        ? evalStudent.assignedTeachers
        : "Chưa phân công";
    }
    const names = Array.from(new Set(matches.map(m => m.user?.fullName || "Chưa rõ"))).filter(Boolean);
    if (evalStudent?.assignedTeachers && evalStudent.assignedTeachers !== "Chưa phân công") {
      for (const n of String(evalStudent.assignedTeachers).split(",").map(x => x.trim()).filter(Boolean)) {
        if (!names.includes(n)) names.unshift(n);
      }
    }
    return names.length > 0 ? names.join(", ") : "Chưa phân công";
  }, [evalStudent, evalAssignments, devLoading]);

  const selPeriod = periods.find(p => p.id === cPeriodId);
  const rawAvailableBatches = useMemo(() => {
    if (cPeriodId === "all") {
      return periods.flatMap((p: any) => p.batches || []);
    }
    return selPeriod?.batches || [];
  }, [periods, cPeriodId, selPeriod]);

  // Lọc Đợt khảo sát mầm non theo Cơ sở đã chọn (Cascading Filter)
  const availableBatches = useMemo(() => {
    if (!cCampusFilter) return rawAvailableBatches;
    return rawAvailableBatches.filter((b: any) => {
      if (b.campusId) {
        const c = filteredCampuses.find((cmp: any) => cmp.id === b.campusId);
        if (c && isPreschoolCampusMatch(cCampusFilter, c.campusCode, c.campusName)) return true;
      }
      return isPreschoolCampusMatch(cCampusFilter, b.name, b.name);
    });
  }, [rawAvailableBatches, cCampusFilter, filteredCampuses]);

  // Tự động reset cBatchId nếu đợt không thuộc cơ sở mới chọn
  useEffect(() => {
    if (cBatchId) {
      const isBatchValid = availableBatches.some((b: any) => b.id === cBatchId);
      if (!isBatchValid) {
        setCBatchId("");
      }
    }
  }, [cCampusFilter, availableBatches, cBatchId]);

  return (
    <div className="space-y-3 font-sans max-w-[1440px] mx-auto pb-16">
      {toast && <Toast msg={toast.msg} type={toast.type} />}
      {confirm && <ConfirmDialog open={true} onClose={() => setConfirm(null)} onConfirm={confirm.fn} message={confirm.msg} />}

      {/* Header card removed */}

      {/* Tab: Periods */}
      {tab === "periods" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-600 flex items-center gap-2"><Clock className="w-4 h-4 text-teal-400"/> Kỳ &amp; Đợt Khảo sát Mầm non</h2>
            <div className="flex gap-2">
              <button onClick={fetchPeriods} className="p-2 text-slate-400 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none transition-all"><RefreshCw className="w-4 h-4" /></button>
              <button onClick={openAddPeriod} className="flex items-center gap-2 px-5 py-2.5 bg-[#48BFE3] text-white text-[13px] font-black rounded-none hover:bg-[#48BFE3]-700 transition-all shadow-none shadow-teal-100"><Plus className="w-4 h-4" /> Tạo Kỳ mới</button>
            </div>
          </div>
          {pLoading ? <Spin /> : periods.length === 0 ? <Empty text="Chưa có Kỳ khảo sát nào" sub="Bấm Tạo Kỳ mới để bắt đầu" /> : (
            <div className="space-y-3">
              {periods.map(p => (
                <div key={p.id} className="bg-white rounded-none border border-slate-300 shadow-none overflow-hidden hover:border-slate-300 transition-all">
                  <div className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 cursor-pointer" onClick={() => setExpandedId(expandedId === p.id ? null : p.id)}>
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 rounded-none bg-[#48BFE3]/5 flex items-center justify-center flex-shrink-0"><Baby className="w-6 h-6 text-teal-400" /></div>
                      <div>
                        <div className="flex items-center gap-2"><span className="font-black text-slate-800 text-lg">{p.name}</span><Badge s={p.status} /><TypeBadge t={p.surveyType || "KHAO_SAT_LE"} /></div>
                        <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-400 font-bold">
                          <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {p.startDate?.slice(0,10)} → {p.endDate?.slice(0,10) || "?"}</span>
                          <span className="text-teal-400">{p.batches?.length || 0} đợt</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={e => { e.stopPropagation(); openAddBatch(p.id); }} className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 hover:bg-emerald-500 hover:text-white transition-all text-xs font-semibold"><Plus className="w-3.5 h-3.5" /> Thêm Đợt</button>
                      <button onClick={e => { e.stopPropagation(); openEditPeriod(p); }} className="p-2 text-slate-400 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none transition-all"><Edit2 className="w-4 h-4" /></button>
                      <button onClick={e => { e.stopPropagation(); setConfirm({ msg: `Xóa kỳ "${p.name}"?`, fn: () => doDeletePeriod(p.id) }); }} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 transition-all text-xs font-semibold"><Trash2 className="w-4 h-4" /></button>
                      <span className="text-slate-300 ml-2">{expandedId === p.id ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}</span>
                    </div>
                  </div>
                  {expandedId === p.id && (
                    <div className="border-t border-slate-300 p-5 bg-[#48BFE3]/5/30">
                      {!p.batches || p.batches.length === 0 ? (
                        <div className="text-center py-8 text-slate-400 font-bold text-xs bg-white rounded-none border-2 border-dashed border-slate-300">Chưa có Đợt nào</div>
                      ) : (
                        <div className="overflow-x-auto bg-white border border-slate-300 rounded-none shadow-none">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#003B3A] border-b text-white border-[#003B3A]">
                              <tr className="text-[11px] font-semibold whitespace-nowrap">
                                {["Mã Đợt", "Nội dung", "Cơ sở", "Thời gian", "Trạng thái", "Người phụ trách", "Thao tác"].map(h => <th key={h} className="p-2 text-[10px] border border-white/15 font-semibold">{h}</th>)}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                              {p.batches.map(b => {
                                const campus = campuses.find(c => c.id === b.campusId);
                                let baseName = b.name;
                                const m = b.name.match(/Đợt \d+ - (.*?) \|/); if (m) baseName = m[1]; else { const m2 = b.name.match(/Đợt \d+ - (.*)/); if (m2) baseName = m2[1]; }
                                return (
                                  <tr key={b.id} className="hover:bg-[#48BFE3]/5/30 transition-colors">
                                    <td className="p-2 border border-slate-200"><span className="inline-flex items-center justify-center w-8 h-8 rounded-none bg-[#48BFE3]/5 font-black text-slate-800 text-xs">#{b.batchNumber}</span></td>
                                    <td className="p-2 border border-slate-200"><span className="text-sm font-semibold text-slate-700">{baseName}</span></td>
                                    <td className="p-2 border border-slate-200"><span className="text-xs text-slate-500">{campus?.campusName || "Tất cả"}</span></td>
                                    <td className="p-2 border border-slate-200"><span className="text-xs text-slate-500">{b.startDate?.slice(0,10)} → {b.endDate?.slice(0,10)}</span></td>
                                    <td className="p-2 border border-slate-200"><div className="flex items-center gap-2">
                                       <button
                                         onClick={async () => {
                                           const newStatus = b.status === "ACTIVE" ? "LOCKED" : "ACTIVE";
                                           try {
                                             const res = await fetch(b.isPreschool || true ? "/api/preschool-input-assessments" : "/api/input-assessments", {
                                               method: "PUT",
                                               headers: { "Content-Type": "application/json" },
                                               body: JSON.stringify({ action: "UPDATE_BATCH", id: b.id, data: { status: newStatus } })
                                             });
                                             if (res.ok) { fetchPeriods(); }
                                             else { const d = await res.json(); alert(d.error || "Lỗi cập nhật"); }
                                           } catch(e) { alert("Lỗi mạng"); }
                                         }}
                                         className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-[#48BFE3] focus:ring-offset-2 ${
                                           b.status === "ACTIVE" ? "bg-emerald-500" : "bg-slate-300"
                                         }`}
                                         title={b.status === "ACTIVE" ? "Đang mở (Click để Khóa)" : "Đã khóa (Click để Mở)"}
                                       >
                                         <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                                           b.status === "ACTIVE" ? "translate-x-4" : "translate-x-0"
                                         }`} />
                                       </button>
                                       <span className={`text-[10px] font-black   ${b.status ==="ACTIVE"?"text-emerald-600":"text-slate-500"}`}>
                                         {b.status === "ACTIVE" ? "ON" : "OFF"}
                                       </span>
                                     </div></td>
                                                                        <td className="p-2 border border-slate-200">
                                      <div className="flex items-center justify-between gap-2 group/assignee">
                                        <div className="flex flex-col gap-1.5">
                                          <div className="w-6 h-6 flex items-center justify-center text-[10px] font-black text-emerald-600 text-xs font-semibold">
                                            {(() => {
                                              const assignee = giaoVuCSUsers.find((u: any) => u.id === b.assignedUserId);
                                              const name = assignee ? assignee.fullName : "-- Chưa gán --";
                                              return name.charAt(0);
                                            })()}
                                          </div>
                                          <span className="text-xs font-bold text-slate-600">
                                            {(() => {
                                              const assignee = giaoVuCSUsers.find((u: any) => u.id === b.assignedUserId);
                                              return assignee ? assignee.fullName : "-- Chưa gán --";
                                            })()}
                                          </span>
                                        </div>
                                        {b.assignedUserId && (
                                          <button
                                            onClick={async (e) => {
                                              e.stopPropagation();
                                              setSendingEmailBatchId(b.id);
                                              try {
                                                const res = await fetch("/api/preschool-input-assessments", {
                                                  method: "PUT",
                                                  headers: { "Content-Type": "application/json" },
                                                  body: JSON.stringify({ action: "SEND_ASSIGNMENT_EMAIL", id: b.id })
                                                });
                                                if (res.ok) {
                                                  notify("Đã gửi email thông báo thành công");
                                                } else {
                                                  const d = await res.json();
                                                  notify(d.error || "Lỗi gửi email", "err");
                                                }
                                              } catch(e) {
                                                notify("Lỗi kết nối", "err");
                                              } finally {
                                                setSendingEmailBatchId(null);
                                              }
                                            }}
                                            className="p-1 text-slate-400 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-md transition-all ml-2"
                                            disabled={sendingEmailBatchId === b.id}
                                            title="Gửi email thông báo cho người phụ trách"
                                          >
                                            {sendingEmailBatchId === b.id ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : (
                                              <Mail className="w-3.5 h-3.5" />
                                            )}
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                    <td className="p-2 text-right border border-slate-200"><div className="flex justify-end gap-1"><button onClick={() => openEditBatch(b)} className="p-2 text-slate-300 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none"><Edit2 className="w-4 h-4" /></button><button onClick={() => setConfirm({ msg: `Xóa đợt #${b.batchNumber}?`, fn: () => doDeleteBatch(b.id) })} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 text-xs font-semibold"><Trash2 className="w-4 h-4" /></button></div></td>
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
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Assignments */}
      {tab === "assignments" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-600 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-slate-800" /> Phân công Giáo viên Khảo sát
            </h2>
            <div className="flex gap-2">
              <button 
                onClick={fetchAssignments} 
                className="p-2 text-slate-400 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none transition-all"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button 
                onClick={sendAllNotifications} 
                disabled={aNotifyingAll || assignments.length === 0}
                className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-500 to-pink-500 text-white text-[13px] font-black rounded-none hover:from-teal-600 hover:to-pink-600 transition-all shadow-none shadow-pink-100 disabled:opacity-50"
              >
                {aNotifyingAll ? (
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                Gửi thông báo cho tất cả
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Filter & Assignment Selector Panel */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-3xl border border-slate-300 shadow-none p-5 space-y-4">
                <h3 className="text-[12px] font-black text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-300">
                  <Settings className="w-4 h-4 text-teal-400" /> Cấu hình Phân công
                </h3>

                {/* Scope Selection */}
                <div className="space-y-3">
                  <Field label="Kỳ Khảo sát" required>
                    <select 
                      value={aPeriodId} 
                      onChange={e => setAPeriodId(e.target.value)} 
                      className={inp}
                    >
                      <option value="">-- Chọn kỳ khảo sát --</option>
                      {periods.map(p => (
                        <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Đợt Khảo sát">
                    <select 
                      value={aBatchId} 
                      onChange={e => setABatchId(e.target.value)} 
                      className={inp}
                    >
                      <option value="all">Tất cả các đợt</option>
                      {(periods.find(p => p.id === aPeriodId)?.batches || []).map(b => (
                        <option key={b.id} value={b.id}>{b.name}</option>
                      ))}
                    </select>
                  </Field>

                  {aActiveBatch && (() => {
                    const dateObj = new Date(aActiveBatch.startDate);
                    let isStage2 = false;
                    if (dateObj && !isNaN(dateObj.getTime())) {
                      const month = dateObj.getMonth();
                      if (month >= 0 && month <= 4) {
                        isStage2 = true;
                      }
                    }

                    const stageTitle = isStage2 ? "Giai đoạn 2 (01/01 - 31/05)" : "Giai đoạn 1 (01/06 - 31/12)";
                    
                    const mappings = isStage2 ? [
                      { form: "18 đến 24 tháng", actual: "Nhà trẻ 18-24 tháng" },
                      { form: "24 đến 36 tháng", actual: "Nhà trẻ 24-36 tháng" },
                      { form: "3 đến 4 tuổi", actual: "Mẫu giáo bé" },
                      { form: "4 đến 5 tuổi", actual: "Mẫu giáo nhỡ" },
                      { form: "5 đến 6 tuổi", actual: "Mẫu giáo lớn" },
                    ] : [
                      { form: "18 đến 24 tháng", actual: "Nhà trẻ 18-24 & 24-36 tháng" },
                      { form: "24 đến 36 tháng", actual: "Mẫu giáo bé" },
                      { form: "3 đến 4 tuổi", actual: "Mẫu giáo nhỡ" },
                      { form: "4 đến 5 tuổi", actual: "Mẫu giáo lớn" },
                    ];

                    return (
                      <div className="bg-gradient-to-br from-[#48BFE3]/5 via-white to-teal-50/10 border-l-4 border-l-[#48BFE3] border-y border-r border-slate-300 rounded-none p-4 space-y-3.5 shadow-none animate-in fade-in slide-in-from-top-2 duration-300">
                        <div className="flex items-center gap-2 border-b border-[#48BFE3]/10 pb-2">
                          <Calendar className="w-4 h-4 text-slate-800" />
                          <span className="text-[11px] font-black text-slate-800">
                            Quy tắc Ánh xạ Nhóm tuổi ({stageTitle})
                          </span>
                        </div>
                        <div className="space-y-2">
                          <div className="grid grid-cols-12 gap-2 text-[11px] font-black text-slate-400 px-2">
                            <span className="col-span-5">Form Khảo sát</span>
                            <span className="col-span-1 text-center"></span>
                            <span className="col-span-6">Khối Áp dụng</span>
                          </div>
                          {mappings.map((m, idx) => (
                            <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-white border border-teal-50 px-3 py-2.5 rounded-none shadow-2xs hover:border-[#48BFE3]/30 hover:shadow-xs transition-all duration-200">
                              <span className="col-span-5 font-black text-slate-700 text-[11px]">{m.form}</span>
                              <span className="col-span-1 text-slate-300 text-center font-bold">→</span>
                              <span className="col-span-6 font-extrabold text-slate-800 text-[11px]">{m.actual}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()}

                  {!aActiveBatch && (
                    <div className="p-3 text-xs text-slate-500 font-medium flex items-start gap-2 text-xs font-semibold">
                      <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      <p>Chọn một Đợt Khảo sát cụ thể để hiển thị bảng gợi ý ánh xạ nhóm tuổi tương ứng.</p>
                    </div>
                  )}

                  <Field label="Khối" required>
                    <div className="grid grid-cols-2 gap-2 mt-1">
                      {grades.map(g => {
                        const isChecked = aGrades.includes(g);
                        return (
                          <label 
                            key={g} 
                            className={`flex items-center gap-2.5 p-3 rounded-none border cursor-pointer transition-all ${
                              isChecked 
                                ? "bg-[#48BFE3]/5 border-[#48BFE3] text-slate-800 font-extrabold shadow-xs" 
                                : "bg-white border-slate-300 text-slate-600 hover:bg-slate-50 hover:border-slate-300"
                            }`}
                          >
                            <input 
                              type="checkbox" 
                              checked={isChecked}
                              onChange={() => {
                                setAGrades(prev => 
                                  isChecked 
                                    ? prev.filter(item => item !== g)
                                    : [...prev, g]
                                );
                              }}
                              className="w-4 h-4 rounded text-slate-800 focus:ring-teal-500 focus:ring-offset-0 cursor-pointer"
                            />
                            <span className="text-xs">{g}</span>
                          </label>
                        );
                      })}
                    </div>
                  </Field>
                </div>
              </div>

              {/* Teacher List Multi-selector */}
              <div className="bg-white rounded-3xl border border-slate-300 shadow-none p-5 space-y-4">
                <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                  <h3 className="text-[12px] font-black text-slate-800 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-teal-400" /> Danh sách Giáo viên
                  </h3>
                  <span className="text-[10px] bg-[#48BFE3]/5 text-slate-800 px-2 py-0.5 rounded-none font-black">
                    Đã chọn {aSelectedTeachers.length}
                  </span>
                </div>

                {/* Department Selection */}
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-black text-slate-400">Lọc theo Tổ Chuyên môn</label>
                  <select
                    value={aDeptId}
                    onChange={e => setADeptId(e.target.value)}
                    className="w-full outline-none focus:bg-white focus:border-teal-400 focus:ring-4 focus:ring-teal-400/10 text-xs font-semibold text-slate-700 transition-all shadow-none cursor-pointer text-xs font-semibold"
                  >
                    <option value="">Tất cả Tổ Chuyên môn</option>
                    {departments.map(d => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>

                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-4.5 top-1/2 -translate-y-1/2" />
                  <input 
                    type="text" 
                    placeholder="Tìm theo tên hoặc mã GV..." 
                    value={aSearchTeacher}
                    onChange={e => setASearchTeacher(e.target.value)}
                    className="w-full pl-11 pr-4 outline-none text-sm font-medium text-slate-700 placeholder-slate-400 focus:bg-white focus:ring-4 focus:ring-teal-400/10 transition-all shadow-inner text-xs font-semibold"
                  />
                  {aSearchTeacher && (
                    <button 
                      onClick={() => setASearchTeacher("")} 
                      className="absolute right-4.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Scrollable Teacher checkboxes list */}
                <div className="max-h-[300px] overflow-y-auto pr-1 space-y-1.5 custom-scrollbar">
                  {teachers
                    .filter(t => t.user)
                    .filter(t => {
                      if (!aDeptId) return true;
                      return t.departmentId === aDeptId;
                    })
                    .filter(t => {
                      if (!aSearchTeacher) return true;
                      const query = aSearchTeacher.toLowerCase();
                      return (t.teacherName || "").toLowerCase().includes(query) || (t.teacherCode || "").toLowerCase().includes(query);
                    })
                    .map(t => {
                      const userId = t.user.id;
                      const isChecked = aSelectedTeachers.includes(userId);
                      return (
                        <label 
                          key={t.id} 
                          className={`flex items-center justify-between p-3 rounded-none cursor-pointer border transition-all ${isChecked ? "bg-[#48BFE3]/5/50 border-slate-300" : "bg-white border-slate-300 hover:border-slate-300 hover:bg-slate-50/30"}`}
                        >
                          <div className="flex items-center gap-3">
                            <input 
                              type="checkbox" 
                              checked={isChecked}
                              onChange={() => {
                                setASelectedTeachers(prev => 
                                  isChecked ? prev.filter(id => id !== userId) : [...prev, userId]
                                );
                              }}
                              className="w-4.5 h-4.5 rounded-none border-slate-300 text-slate-800 focus:ring-teal-500 focus:ring-offset-0 cursor-pointer"
                            />
                            <div>
                              <div className="text-sm font-bold text-slate-800 flex items-center gap-2">
                                <span>{t.teacherName}</span>
                                {t.departmentRel?.name && (
                                  <span className="text-[11px] font-black bg-[#48BFE3]/5 text-slate-800 border border-slate-300 px-1.5 py-0.5 rounded-none">
                                    {t.departmentRel.name}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-semibold">{t.teacherCode} • {t.email || t.user.email}</div>
                            </div>
                          </div>
                          {isChecked && <CheckCircle className="w-4.5 h-4.5 text-slate-800 animate-in zoom-in-50 duration-200" />}
                        </label>
                      );
                    })}
                </div>

                <button 
                  onClick={saveAssignments} 
                  disabled={aSaving || !aPeriodId}
                  className="w-full py-3.5 bg-[#48BFE3] text-white font-black rounded-none hover:bg-[#48BFE3]-700 disabled:opacity-50 transition-all shadow-none shadow-teal-100/50 flex items-center justify-center gap-2 mt-4 hover:scale-[1.01] active:scale-[0.99] duration-150"
                >
                  {aSaving ? (
                    <div className="w-5 h-5 border-3 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <UserCheck className="w-5 h-5" />
                  )}
                  Lưu Phân công Giáo viên
                </button>
              </div>
            </div>

            {/* Currently Assigned Teachers List Panel */}
            <div className="lg:col-span-7">
              <div className="bg-white rounded-3xl border border-slate-300 shadow-none p-5 space-y-4 h-full min-h-[500px]">
                <h3 className="text-[12px] font-black text-slate-800 flex items-center gap-1.5 pb-2 border-b border-slate-300">
                  <UserCheck className="w-4 h-4 text-teal-400" /> Giáo viên đang được phân công ({assignments.length})
                </h3>

                {assignLoading ? (
                  <Spin />
                ) : assignments.length === 0 ? (
                  <Empty text="Chưa có giáo viên nào được phân công" sub="Chọn giáo viên bên trái và bấm Lưu Phân công để bắt đầu" />
                ) : (
                  <div className="space-y-3">
                    {assignments.map((assign) => {
                      const t = teachers.find(teach => teach.user?.id === assign.userId);
                      const tName = t?.teacherName || assign.user?.fullName || "Chưa có tên";
                      const tCode = t?.teacherCode || "GV000";
                      const tEmail = t?.email || assign.user?.email || "—";
                      
                      const isNotifying = aNotifyingId === assign.id;

                      return (
                        <div 
                          key={assign.id} 
                          className="flex items-center justify-between p-4 hover:border-slate-300 hover:bg-white hover:shadow-none hover:shadow-teal-50/20 transition-all duration-300 group text-xs font-semibold"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 text-slate-800 flex items-center justify-center font-black text-sm text-xs font-semibold">
                              {tName.split(" ").slice(-1)[0].charAt(0)}
                            </div>
                            <div>
                              <div className="text-sm font-black text-slate-800 flex items-center gap-2">
                                <span>{tName}</span>
                                {t?.departmentRel?.name && (
                                  <span className="text-[11px] font-black text-emerald-600 text-xs font-semibold">
                                    {t.departmentRel.name}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400 font-semibold">{tCode} • {tEmail}</div>
                              <div className="flex gap-1.5 mt-1 items-center">
                                <span className="text-[11px] font-black bg-[#48BFE3]/5 text-slate-800 border border-slate-300 px-2 py-0.5 rounded-none">
                                  {assign.grade}
                                </span>
                                {assign.batch && (
                                  <span className="text-[11px] font-black text-teal-600 max-w-[150px] truncate text-xs font-semibold">
                                    {assign.batch.name.split(" | ")[0]}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                            {/* Notification button */}
                            <button 
                              onClick={() => sendTeacherNotification(assign.id, tName)}
                              disabled={isNotifying}
                              title="Gửi email thông báo"
                              className="w-9 h-9 flex items-center justify-center text-slate-500 hover:text-teal-600 hover:bg-teal-50 hover:border-teal-200 transition-all shadow-none text-xs font-semibold"
                            >
                              {isNotifying ? (
                                <div className="w-4 h-4 border-2 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
                              ) : (
                                <Sparkles className="w-4 h-4" />
                              )}
                            </button>

                            {/* Delete assignment button */}
                            <button 
                              onClick={() => {
                                setConfirm({
                                  msg: `Hủy phân công khảo sát cho giáo viên ${tName}?`,
                                  fn: () => deleteAssignment(assign.id, tName)
                                });
                              }}
                              title="Hủy phân công"
                              className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 hover:border-rose-200 transition-all shadow-none text-xs font-semibold"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Categories */}
      {tab === "categories" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-600 flex items-center gap-2"><Settings className="w-4 h-4 text-teal-400"/> Danh mục cấu hình</h2>
            <div className="flex items-center gap-2">
              {cfgSelected.length > 0 && (
                <button onClick={() => setConfirm({ msg: `Xóa ${cfgSelected.length} mục đã chọn?`, fn: doBulkDeleteCfg })} className="flex items-center gap-2 text-white text-[13px] font-black hover:bg-rose-700 transition-all shadow-none shadow-rose-100 animate-in fade-in duration-200 text-xs font-semibold"><Trash2 className="w-4 h-4" /> Xóa mục đã chọn (${cfgSelected.length})</button>
              )}
              <button onClick={() => openAddCfg("criteria")} className="flex items-center gap-2 px-5 py-2.5 bg-[#48BFE3] text-white text-[13px] font-black rounded-none hover:bg-[#48BFE3]-700 transition-all shadow-none shadow-teal-100"><Plus className="w-4 h-4" /> Thêm mục</button>
            </div>
          </div>
          {cfgLoading ? <Spin /> : (
            <div className="bg-white rounded-none border border-slate-300 shadow-none overflow-hidden">
              {configs.length === 0 ? <Empty text="Chưa có danh mục nào" /> : (
                <div className="overflow-x-auto custom-scrollbar flex-1">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-[#003B3A] border-b text-white border-[#003B3A]">
                      <tr className="text-[11px] font-semibold whitespace-nowrap">
                        <th className="p-2 w-12 border border-white/15 font-semibold">
                          <input type="checkbox" className="w-4 h-4 rounded accent-[#48BFE3]" checked={configs.length > 0 && cfgSelected.length === configs.length} onChange={e => setCfgSelected(e.target.checked ? configs.map(c => c.id) : [])} />
                        </th>
                        {["STT", "Loại", "Mã", "Tên", "Thao tác"].map(h => <th key={h} className="p-2 text-[10px] border border-white/15 font-semibold">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-teal-50">
                      {configs.map((c, i) => (
                        <tr key={c.id} className="hover:bg-[#48BFE3]/5/30 transition-colors">
                          <td className="p-2 w-12 border border-slate-200">
                            <input type="checkbox" className="w-4 h-4 rounded accent-[#48BFE3]" checked={cfgSelected.includes(c.id)} onChange={e => setCfgSelected(e.target.checked ? [...cfgSelected, c.id] : cfgSelected.filter(id => id !== c.id))} />
                          </td>
                          <td className="p-2 text-slate-400 text-sm border border-slate-200">{i+1}</td>
                          <td className="p-2 border border-slate-200"><span className="text-[11px] font-black text-slate-800 bg-[#48BFE3]/5 px-2 py-0.5 rounded-none">{c.categoryType}</span></td>
                          <td className="p-2 font-mono text-xs font-bold text-slate-800 border border-slate-200">{c.code}</td>
                          <td className="p-2 font-semibold text-slate-700 text-sm border border-slate-200">{c.name}</td>
                          <td className="p-2 text-right border border-slate-200"><div className="flex justify-end gap-1"><button onClick={() => openEditCfg(c)} className="p-2 text-slate-300 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none"><Edit2 className="w-4 h-4" /></button><button onClick={() => setConfirm({ msg: `Xóa "${c.name}"?`, fn: () => doDeleteCfg(c.id) })} className="p-2 text-slate-300 hover:text-rose-500 hover:bg-rose-50 text-xs font-semibold"><Trash2 className="w-4 h-4" /></button></div></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab: Children */}
      {tab === "children" && (
        <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="bg-white rounded-none border border-slate-300 shadow-none p-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-black text-slate-500">Kỳ KS:</label>
              <select value={cPeriodId} onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} className="border border-slate-300 rounded-none p-2 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-teal-300 min-w-[160px]">
                <option value="all">Tất cả các kỳ</option>
                {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-black text-slate-500">Đợt:</label>
              <select value={cBatchId} onChange={e => setCBatchId(e.target.value)} className="border border-slate-300 rounded-none p-2 text-sm font-medium text-slate-700 outline-none focus:ring-2 focus:ring-teal-300 min-w-[140px]" disabled={!cPeriodId}>
                <option value="">Tất cả đợt</option>
                      <option value="none">Khảo sát lẻ (Không thuộc đợt)</option>
                      <option value="none">Khảo sát lẻ (Không thuộc đợt)</option>
                {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            <button onClick={fetchChildren} className="flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:bg-teal-100 text-xs font-semibold"><Search className="w-4 h-4" /> Tìm</button>
            <div className="ml-auto relative"><Search className="w-4 h-4 text-slate-300 absolute left-3 top-1/2 -translate-y-1/2" /><input value={cSearch} onChange={e => setCSearch(e.target.value)} placeholder="Tìm bé..." className="pl-9 pr-4 py-2 border border-slate-300 rounded-none text-sm outline-none focus:ring-2 focus:ring-teal-300 min-w-[200px]" /></div>
          </div>

          <div className="bg-white rounded-none border border-slate-300 shadow-none p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-sm font-black text-slate-600">Danh sách Trẻ Mầm non</span>
              {cSelected.length > 0 && <button onClick={() => setConfirm({ msg: `Xóa ${cSelected.length} bé?`, fn: doDeleteSelected })} className="flex items-center gap-1.5 text-xs font-black text-rose-600 hover:bg-rose-100 transition-all text-xs font-semibold"><Trash2 className="w-3.5 h-3.5" /> Xóa {cSelected.length}</button>}
            </div>
            <div className="flex items-center gap-2">
              <button onClick={downloadTemplate} className="flex items-center gap-1.5 text-xs font-black text-blue-600 hover:bg-blue-100 transition-all text-xs font-semibold"><Download className="w-4 h-4" /> Tải mẫu</button>
              <input type="file" ref={fileRef} onChange={handleImport} accept=".xlsx,.xls,.csv" className="hidden" />
              <button onClick={() => fileRef.current?.click()} disabled={importing || !cPeriodId || cPeriodId === "all"} className="flex items-center gap-1.5 text-xs font-black text-slate-800 hover:bg-emerald-100 transition-all disabled:opacity-50 text-xs font-semibold"><Upload className="w-4 h-4" /> {importing ? "Đang import..." : "Import Excel"}</button>
                            <button 
                onClick={() => {
                  if (cPeriodId) {
                    openAddBatch(cPeriodId);
                  }
                }} 
                disabled={!cPeriodId} 
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-slate-800 bg-emerald-50 hover:bg-emerald-100 rounded-none transition-all disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Tạo đợt
              </button>
<button onClick={openAddChild} disabled={!cPeriodId} className="flex items-center gap-1.5 px-4 py-2 text-xs font-black text-white bg-[#48BFE3] hover:bg-[#48BFE3]-700 rounded-none shadow-none shadow-teal-100 transition-all disabled:opacity-50"><Plus className="w-4 h-4" /> Thêm bé</button>
            </div>
          </div>

          <div className="bg-white rounded-none border border-slate-300 shadow-none overflow-hidden">
            {cLoading ? <Spin /> : filtChildren.length === 0 ? (
              <Empty text={cPeriodId ? "Chưa có bé nào" : "Vui lòng chọn Kỳ và bấm Tìm"} sub={cPeriodId ? "Bấm Thêm bé hoặc Import Excel" : ""} />
            ) : (
              <div className="overflow-x-auto custom-scrollbar flex-1">
                <table className="w-full text-left text-sm whitespace-nowrap border-collapse">
                  <thead className="bg-[#003B3A] border-b text-white border-[#003B3A]">
                    <tr className="text-[11px] font-semibold whitespace-nowrap">
                      <th className="p-2 w-12 border border-white/15 font-semibold"><input type="checkbox" className="w-4 h-4 rounded accent-[#48BFE3]" checked={filtChildren.length > 0 && cSelected.length === filtChildren.length} onChange={e => setCSelected(e.target.checked ? filtChildren.map(c => c.id) : [])} /></th>
                      {["STT", "Mã bé", "Họ và tên", "Ngày sinh", "Giới tính", "Nhóm tuổi", "Cơ sở", "Kết quả", "Thao tác"].map(h => <th key={h} className="p-2 text-[10px] border border-white/15 font-semibold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filtChildren.map((child, i) => (
                      <tr key={child.id} className={`hover:bg-[#48BFE3]/5/30 transition-colors ${cSelected.includes(child.id) ? "bg-[#48BFE3]/5/50" : ""}`}>
                        <td className="p-2 border border-slate-300"><input type="checkbox" className="w-4 h-4 rounded accent-[#48BFE3]" checked={cSelected.includes(child.id)} onChange={e => setCSelected(e.target.checked ? [...cSelected, child.id] : cSelected.filter(id => id !== child.id))} /></td>
                        <td className="p-2 text-slate-500 text-sm border border-slate-300">{i+1}</td>
                        <td className="p-2 border border-slate-300 font-mono text-xs text-slate-700">{child.studentCode}</td>
                        <td className="p-2 border border-slate-300 text-sm font-bold text-slate-800">{child.fullName}</td>
                        <td className="p-2 text-sm text-slate-600 border border-slate-300">{child.dateOfBirth ? new Date(child.dateOfBirth).toLocaleDateString("vi-VN") : "—"}</td>
                        <td className="p-2 border border-slate-300 text-sm">{child.gender === "M" || child.gender === "Nam" ? "Nam" : child.gender === "F" || child.gender === "Nữ" ? "Nữ" : child.gender || "—"}</td>
                        <td className="p-2 border border-slate-300 text-sm text-slate-700">{child.grade || "—"}</td>
                        <td className="p-2 text-xs font-semibold text-slate-600 border border-slate-300">{child.admissionCampus || "—"}</td>
                        <td className="p-2 border border-slate-300 text-xs font-black">{child.admissionResult ? <span className={child.admissionResult === "Học trải nghiệm" ? "text-slate-800" : child.admissionResult.toUpperCase().includes("ĐẠT") && !child.admissionResult.toUpperCase().includes("KHÔNG") ? "text-slate-800" : child.admissionResult.toUpperCase().includes("KHÔNG") ? "text-slate-800" : "text-slate-800"}>{child.admissionResult}</span> : <span className="text-slate-300">Chưa</span>}</td>
                        <td className="p-2 text-right border border-slate-300">
                          <div className="flex justify-end">
                            <RowActionMenu
                              ariaLabel={`Thao tác cho trẻ ${child.fullName}`}
                              items={[
                                {
                                  id: "edit",
                                  label: "Chỉnh sửa thông tin",
                                  icon: <Edit2 className="w-3.5 h-3.5" />,
                                  onClick: () => openEditChild(child),
                                },
                                {
                                  id: "delete",
                                  label: "Xóa hồ sơ trẻ",
                                  icon: <Trash2 className="w-3.5 h-3.5" />,
                                  danger: true,
                                  dividerBefore: true,
                                  onClick: () =>
                                    setConfirm({
                                      msg: `Xóa bé "${child.fullName}"?`,
                                      fn: () => doDeleteChild(child.id),
                                    }),
                                },
                              ]}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Dev Assess */}
      {tab === "devAssess" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-3 duration-500">
          
          {/* Custom Preschool/School Styled Tab Bar */}
                    {/* Custom Preschool/School Styled Tab Bar */}
          {latestBatchInfo && devTab !== "stats" && (
            <div className="no-print mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-amber-50/90 border border-amber-200/90 text-slate-800 text-xs">
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-600 text-white font-semibold text-[11px]">
                  <AlertCircle className="w-3.5 h-3.5" /> Đợt khảo sát mới nhất
                </span>
                <span className="font-bold text-slate-900 truncate">{latestBatchInfo.name}</span>
                <span className="text-slate-500 text-xs hidden sm:inline">
                  thuộc kỳ <strong className="text-slate-700 font-semibold">{latestBatchInfo.periodName}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                <button
                  onClick={() => {
                    setCPeriodId(latestBatchInfo.periodId);
                    setCBatchId(latestBatchInfo.id);
                    setDevTab("xetDuyet");
                  }}
                  className="px-3 py-1.5 bg-[#003B3A] hover:bg-[#005854] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <span>Chuyển đến đợt này</span>
                </button>
              </div>
            </div>
          )}

          {/* Sky-Line Academic Ledger Sub-navigation */}
          <div className="bg-white p-2 rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] no-print mb-4 flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white shadow-2xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
              <span>Duyệt kết quả đánh giá Mầm non</span>
            </div>
            <a
              href="/admin/input-assessments/reports?level=preschool&tab=letters"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#00A19A] hover:text-[#003B3A] hover:bg-[#F0FDFA] transition-colors"
              title="Chuyển sang Bước 5: Xuất thư chúc mừng, Trả kết quả & Báo cáo tháng Mầm non"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Báo cáo &amp; Thư chúc mừng (B5)</span>
            </a>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openBatchEmailPreviewMode("BGH_MN", "DAT", true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#E2E8F0] bg-white text-[#003B3A] hover:bg-[#F0FDFA] hover:border-[#00A19A] transition-colors cursor-pointer"
                title="Xem trước 3 mẫu Email (Theo đợt NT MN/BGH · Theo đợt GĐCS B10 · Tự động TB kết quả sau khi GĐCS duyệt)"
              >
                <Eye className="w-3.5 h-3.5 text-[#008B85]" />
                <span>Xem trước Email</span>
              </button>
              <button
                type="button"
                onClick={() => setIsPreschoolEmailConfigOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#99F6E4] bg-[#F0FDFA] text-[#003B3A] hover:bg-[#CCFBF1] transition-colors cursor-pointer"
                title="Cấu hình danh sách email BGH Mầm non, GĐCS, Tư vấn & Giáo vụ theo từng cơ sở"
              >
                <Settings className="w-3.5 h-3.5 text-[#008B85]" />
                <span>Cấu hình Email cơ sở (BGH · GĐCS · TV · GVụ)</span>
              </button>
            </div>
          </div>

          {/* Sub-tab: Thống kê Phân tích */}
          {devTab === "stats" && (
            <div className="space-y-8 animate-in fade-in duration-300 text-slate-800 p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm bg-white">

              {/* Premium Dashboard-style Filter Bar for Stats */}
              <div className="bg-[#EBF5F4]/40 p-5 rounded-2xl border border-[#48BFE3]/15 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end mb-6">
                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-800"/> Kỳ Khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cPeriodId} 
                      onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="all">Tất cả các kỳ</option>
                      {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Layers className="w-3.5 h-3.5 text-slate-800"/> Đợt khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cBatchId} 
                      onChange={e => setCBatchId(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none" 
                      disabled={!cPeriodId}
                    >
                      <option value="">Tất cả đợt</option>
                      {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>
              </div>
              {/* KPI Cards Row */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Card 1: Tổng Học sinh */}
                <div className="relative overflow-hidden bg-white p-6 rounded-2xl border border-slate-200/80 border-l-4 border-l-[#48BFE3] shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 hover:shadow-[0_12px_30px_rgba(0,169,157,0.1)] hover:border-teal-300 transition-all duration-500 cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400">Tổng trẻ Khảo sát</span>
                    <div className="p-2.5 bg-teal-50 text-slate-800 rounded-xl transition-all duration-300 group-hover:scale-110 group-hover:bg-teal-100">
                      <Users className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1 mt-4">
                    <span className="text-4xl font-black text-slate-800 tracking-tight">{overallKPIs.total}</span>
                    <span className="text-xs text-slate-400 font-bold">trẻ</span>
                  </div>
                  <div className="text-[10px] text-slate-500 mt-2 font-bold flex justify-between">
                    <span>Đã đánh giá: {overallKPIs.surveyed} ({overallKPIs.surveyedRate}%)</span>
                    <div className="w-24 h-2 bg-slate-100 rounded-full overflow-hidden self-center">
                      <div className="h-full bg-[#48BFE3] rounded-full" style={{ width: `${overallKPIs.surveyedRate}%` }}></div>
                    </div>
                  </div>
                </div>

                {/* Card 2: Kết quả Khảo sát */}
                <div className="relative overflow-hidden bg-white p-6 rounded-2xl border border-slate-200/80 border-l-4 border-l-purple-500 shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 hover:shadow-[0_12px_30px_rgba(147,51,234,0.1)] hover:border-teal-400 transition-all duration-500 cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400">Kết quả Khảo sát Mầm non</span>
                    <div className="p-2.5 bg-teal-50 text-teal-800 rounded-xl transition-all duration-300 group-hover:scale-110 group-hover:bg-teal-50">
                      <Baby className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="flex items-center justify-between mt-4">
                    <div className="flex flex-col">
                      <span className="text-3xl font-black text-emerald-600">{overallKPIs.passed}</span>
                      <span className="text-[11px] text-emerald-650 font-bold">Đạt</span>
                    </div>
                    <div className="w-px h-8 bg-slate-200"></div>
                    <div className="flex flex-col items-center">
                      <span className="text-3xl font-black text-sky-650">{overallKPIs.trial}</span>
                      <span className="text-[11px] text-sky-600 font-bold">Học trải nghiệm</span>
                    </div>
                    <div className="w-px h-8 bg-slate-200"></div>
                    <div className="flex flex-col items-end">
                      <span className="text-3xl font-black text-rose-600">{overallKPIs.failed}</span>
                      <span className="text-[11px] text-rose-600 font-bold">K.Đạt</span>
                    </div>
                  </div>
                </div>

                {/* Card 3: Số Học sinh Đạt - Nhập học */}
                <div className="relative overflow-hidden bg-white p-6 rounded-2xl border border-slate-200/80 border-l-4 border-l-emerald-500 shadow-sm flex flex-col justify-between group hover:-translate-y-1.5 hover:shadow-[0_12px_30px_rgba(16,185,129,0.1)] hover:border-emerald-300 transition-all duration-500 cursor-pointer">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black text-slate-400">Số Học sinh Đạt - Nhập học</span>
                    <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl transition-all duration-300 group-hover:scale-110 group-hover:bg-emerald-100">
                      <UserCheck className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="flex items-baseline gap-1 mt-4">
                    <span className="text-4xl font-black text-slate-800 tracking-tight">{overallKPIs.enrolled}</span>
                    <span className="text-xs text-slate-500 font-bold">/ {overallKPIs.totalPassedForEnrollment} HS nhập học ({overallKPIs.enrolledRate}%)</span>
                  </div>
                </div>
              </div>

              {/* Grid 5 Cơ sở */}
              <div className="bg-white p-6 rounded-2xl border border-[#E2E8F0] shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
                  <h4 className="font-bold text-[#003B3A] text-sm tracking-tight">
                    Tổng hợp số liệu các Cơ sở tuyển sinh
                  </h4>
                </div>
                
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  {campusStats.map(stat => {
                    const campusApprovedRate = stat.total > 0 ? Math.round((stat.bothApproved / stat.total) * 100) : 0;
                    const campusSurveyRate = stat.total > 0 ? Math.round((stat.surveyed / stat.total) * 100) : 0;
                    const campusEnrolledRate = (stat.passed + stat.trial) > 0 ? Math.round((stat.enrolled / (stat.passed + stat.trial)) * 100) : 0;
                    const shortCode = stat.campusName?.replace("Cơ sở ", "CS");
                    
                    let campusColor = {
                      border: "border-l-slate-400 border-slate-200",
                      text: "text-slate-700",
                      bg: "bg-slate-50/10",
                      accent: "bg-slate-50 text-slate-700 border border-slate-200",
                      bar: "bg-slate-400",
                      hoverShadow: "hover:shadow-md",
                      hoverBorder: "hover:border-slate-350"
                    };
                    
                    if (shortCode === "CS1") {
                      campusColor = {
                        border: "border-l-teal-500 border-teal-100",
                        text: "text-slate-800",
                        bg: "bg-teal-50/10",
                        accent: "bg-teal-50 text-slate-800 border border-teal-200",
                        bar: "bg-teal-500",
                        hoverShadow: "hover:shadow-[0_10px_25px_rgba(20,184,166,0.12)]",
                        hoverBorder: "hover:border-teal-350"
                      };
                    } else if (shortCode === "CS2") {
                      campusColor = {
                        border: "border-l-pink-500 border-pink-100",
                        text: "text-pink-700",
                        bg: "bg-pink-50/10",
                        accent: "bg-pink-50 text-pink-700 border border-pink-200",
                        bar: "bg-pink-500",
                        hoverShadow: "hover:shadow-[0_10px_25px_rgba(236,72,153,0.12)]",
                        hoverBorder: "hover:border-pink-350"
                      };
                    } else if (shortCode === "CS3") {
                      campusColor = {
                        border: "border-l-purple-500 border-teal-200",
                        text: "text-teal-800",
                        bg: "bg-teal-50/10",
                        accent: "bg-teal-50 text-teal-800 border border-teal-200",
                        bar: "bg-[#003B3A]",
                        hoverShadow: "hover:shadow-[0_10px_25px_rgba(168,85,247,0.12)]",
                        hoverBorder: "hover:border-teal-400"
                      };
                    } else if (shortCode === "CS4") {
                      campusColor = {
                        border: "border-l-amber-500 border-amber-100",
                        text: "text-amber-805",
                        bg: "bg-amber-50/10",
                        accent: "bg-amber-50 text-amber-805 border border-amber-200",
                        bar: "bg-amber-500",
                        hoverShadow: "hover:shadow-[0_10px_25px_rgba(245,158,11,0.12)]",
                        hoverBorder: "hover:border-amber-350"
                      };
                    } else if (shortCode === "CS5") {
                      campusColor = {
                        border: "border-l-blue-500 border-blue-100",
                        text: "text-blue-700",
                        bg: "bg-blue-50/10",
                        accent: "bg-blue-50 text-blue-700 border border-blue-200",
                        bar: "bg-blue-500",
                        hoverShadow: "hover:shadow-[0_10px_25px_rgba(59,130,246,0.12)]",
                        hoverBorder: "hover:border-blue-350"
                      };
                    }

                    return (
                      <div 
                        key={stat.id} 
                        className={`p-4 rounded-xl border-l-4 ${campusColor.border} border border-slate-200/80 shadow-sm flex flex-col justify-between hover:shadow-md ${campusColor.hoverShadow || ""} ${campusColor.hoverBorder || ""} hover:-translate-y-1.5 transition-all duration-500 bg-white cursor-pointer`}
                      >
                        <div className="flex items-center justify-between mb-2">
                          <span className={`px-2 py-0.5 rounded text-[9px] font-black tracking-wider ${campusColor.accent}`}>{shortCode}</span>
                          <span className="text-[10px] text-slate-400 font-bold">Duyệt: {campusApprovedRate}%</span>
                        </div>
                        
                        <div className="mb-3">
                          <h5 className="text-xs font-black text-slate-800 truncate" title={stat.campusName}>{stat.campusName}</h5>
                          <div className="flex items-baseline gap-1.5 mt-1">
                            <span className="text-2xl font-black text-slate-900">{stat.total}</span>
                            <span className="text-[10px] text-slate-400 font-bold">Bé</span>
                          </div>
                        </div>
                        
                        <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[10px]">
                          <div className="flex justify-between items-center text-slate-400 font-bold">
                            <span>Đã đánh giá:</span>
                            <span className="font-extrabold text-slate-700">{stat.surveyed}/{stat.total} ({campusSurveyRate}%)</span>
                          </div>
                          
                          <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                            <div className={`h-full ${campusColor.bar} rounded-full`} style={{ width: `${campusSurveyRate}%` }}></div>
                          </div>
                          
                          <div className="flex justify-between items-center text-slate-400 font-bold pt-0.5">
                            <span>Đạt nhập học:</span>
                            <span className="font-extrabold text-[#008075]">{stat.enrolled}/{stat.passed + stat.trial} ({campusEnrolledRate}%)</span>
                          </div>
                          
                          <div className="grid grid-cols-3 gap-1 pt-1.5 font-bold text-center">
                            <div className="bg-emerald-50 text-slate-800 rounded py-0.5">
                              <span className="block text-[8px] font-bold opacity-60">Đạt</span>
                              <span className="text-[10px] font-black">{stat.passed}</span>
                            </div>
                            <div className="bg-sky-50 text-sky-700 rounded py-0.5">
                              <span className="block text-[8px] font-bold opacity-60">HT</span>
                              <span className="text-[10px] font-black">{stat.trial}</span>
                            </div>
                            <div className="bg-rose-50 text-slate-800 rounded py-0.5">
                              <span className="block text-[8px] font-bold opacity-60">K.Đ</span>
                              <span className="text-[10px] font-black">{stat.failed}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Chart Row */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 overflow-hidden hover:shadow-md transition-all duration-300">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 border-b border-slate-100 pb-4 gap-3">
                    <h4 className="font-black text-slate-800 text-sm tracking-tight flex items-center gap-2.5">
                      <span className="flex h-2 w-2 relative">
                        <span className=" absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-teal-500"></span>
                      </span>
                      Học sinh Khảo sát theo Nhóm tuổi của các Cơ sở
                    </h4>
                    <div className="flex items-center gap-2 self-end sm:self-auto">
                      <span className="text-[10px] font-black text-slate-400 hidden sm:inline-block">Hiển thị:</span>
                      <select
                        value={chartCampusId}
                        onChange={e => setChartCampusId(e.target.value)}
                        className="bg-slate-50 border border-slate-200 rounded-xl text-[10px] font-black text-slate-700 py-1.5 px-3 outline-none cursor-pointer hover:border-[#48BFE3] transition-colors shadow-sm"
                      >
                        <option value="all">Tất cả các cơ sở</option>
                        <option value="CS1">Cơ sở 1</option>
                        <option value="CS2">Cơ sở 2</option>
                        <option value="CS3">Cơ sở 3</option>
                        <option value="CS4">Cơ sở 4</option>
                        <option value="CS5">Cơ sở 5</option>
                      </select>
                    </div>
                  </div>
                  <div className="h-80 w-full text-xs">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={gradeStats} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#48BFE3" stopOpacity={0.15}/>
                            <stop offset="95%" stopColor="#48BFE3" stopOpacity={0.02}/>
                          </linearGradient>
                          <linearGradient id="colorSurveyed" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#008075" stopOpacity={0.8}/>
                            <stop offset="95%" stopColor="#008075" stopOpacity={0.2}/>
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                        <XAxis 
                          dataKey="grade" 
                          stroke="#64748b" 
                          fontSize={9} 
                          tickLine={false} 
                          axisLine={false} 
                          dy={8} 
                          className="font-bold text-slate-600"
                        />
                        <YAxis yAxisId="left" stroke="#64748b" fontSize={10} tickLine={false} axisLine={false} allowDecimals={false} className="font-semibold" />
                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (active && payload && payload.length) {
                              const stat = gradeStats.find(g => g.grade === label);
                              if (!stat) return null;
                              
                              if (chartCampusId === "all") {
                                return (
                                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-lg text-xs font-semibold text-slate-800 space-y-2">
                                    <div className="font-black text-sm border-b border-slate-100 pb-1.5 flex justify-between gap-4">
                                      <span>{stat.grade}</span>
                                      <span className="text-slate-800">{stat.total} Bé</span>
                                    </div>
                                    <div className="space-y-1 pt-1 text-[10px]">
                                      {[
                                        { name: "Cơ sở 1", count: stat.CS1_total },
                                        { name: "Cơ sở 2", count: stat.CS2_total },
                                        { name: "Cơ sở 3", count: stat.CS3_total },
                                        { name: "Cơ sở 4", count: stat.CS4_total },
                                        { name: "Cơ sở 5", count: stat.CS5_total }
                                      ].map(cs => (
                                        <div key={cs.name} className="flex justify-between items-center py-0.5">
                                          <span className="text-slate-550 font-bold">{cs.name}</span>
                                          <span className="font-extrabold text-slate-800">{cs.count} Bé</span>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                );
                              } else {
                                const campusCode = chartCampusId;
                                const campusGradeTotal = stat[`${campusCode}_total`] || 0;
                                const campusGradeSurveyed = stat[campusCode] || 0;
                                let campusName = "Cơ sở";
                                if (campusCode === "CS1") campusName = "Cơ sở 1";
                                else if (campusCode === "CS2") campusName = "Cơ sở 2";
                                else if (campusCode === "CS3") campusName = "Cơ sở 3";
                                else if (campusCode === "CS4") campusName = "Cơ sở 4";
                                else if (campusCode === "CS5") campusName = "Cơ sở 5";
                                
                                return (
                                  <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-lg text-xs font-semibold text-slate-800 space-y-2">
                                    <div className="font-black text-sm border-b border-slate-100 pb-1.5 flex justify-between gap-4">
                                      <span>{stat.grade} - {campusName}</span>
                                      <span className="text-slate-800">{campusGradeSurveyed}/{campusGradeTotal} Bé</span>
                                    </div>
                                    <div className="space-y-1.5 pt-1">
                                      <div className="flex justify-between py-0.5">
                                        <span className="text-slate-500 font-bold">Tổng số trẻ:</span>
                                        <span className="font-extrabold text-slate-850">{campusGradeTotal} Bé</span>
                                      </div>
                                      <div className="flex justify-between py-0.5">
                                        <span className="text-slate-500 font-bold">Đã đánh giá:</span>
                                        <span className="font-extrabold text-slate-850">{campusGradeSurveyed} Bé ({campusGradeTotal > 0 ? Math.round((campusGradeSurveyed/campusGradeTotal)*100) : 0}%)</span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                            }
                            return null;
                          }}
                        />
                        <Legend verticalAlign="top" height={36} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: "10px", fontWeight: "bold", paddingBottom: "10px" }} />
                        
                        {chartCampusId === "all" ? (
                          <>
                            <Bar yAxisId="left" dataKey="total" fill="url(#colorTotal)" radius={[4, 4, 0, 0]} barSize={26} name="Tổng Trẻ Khảo sát" />
                            <Line yAxisId="left" type="monotone" dataKey="CS1_total" stroke="#48BFE3" strokeWidth={3} dot={{ r: 3, strokeWidth: 1.5, fill: "#ffffff" }} activeDot={{ r: 6 }} name="Cơ sở 1" />
                            <Line yAxisId="left" type="monotone" dataKey="CS2_total" stroke="#db2777" strokeWidth={2.5} dot={{ r: 2.5, strokeWidth: 1.5, fill: "#ffffff" }} name="Cơ sở 2" />
                            <Line yAxisId="left" type="monotone" dataKey="CS3_total" stroke="#003B3A" strokeWidth={2.5} dot={{ r: 2.5, strokeWidth: 1.5, fill: "#ffffff" }} name="Cơ sở 3" />
                            <Line yAxisId="left" type="monotone" dataKey="CS4_total" stroke="#d97706" strokeWidth={2.5} dot={{ r: 2.5, strokeWidth: 1.5, fill: "#ffffff" }} name="Cơ sở 4" />
                            <Line yAxisId="left" type="monotone" dataKey="CS5_total" stroke="#2563eb" strokeWidth={2.5} dot={{ r: 2.5, strokeWidth: 1.5, fill: "#ffffff" }} name="Cơ sở 5" />
                          </>
                        ) : (
                          <>
                            <Bar yAxisId="left" dataKey={`${chartCampusId}_total`} fill="url(#colorTotal)" radius={[4, 4, 0, 0]} barSize={20} name="Tổng Số Trẻ" />
                            <Bar yAxisId="left" dataKey={chartCampusId} fill="url(#colorSurveyed)" radius={[4, 4, 0, 0]} barSize={20} name="Đã Đánh giá" />
                          </>
                        )}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
              </div>
            </div>
          )}
          {/* Sub-tab: GV Đánh Giá */}
          {devTab === "assess" && (
            <div className="space-y-6">
              
              {/* Premium Dashboard-style Filter Bar */}
              <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 items-end mb-6">
                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-800"/> Kỳ Khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cPeriodId} 
                      onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="all">Tất cả các kỳ</option>
                      {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Layers className="w-3.5 h-3.5 text-slate-800"/> Đợt khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cBatchId} 
                      onChange={e => setCBatchId(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none" 
                      disabled={!cPeriodId}
                    >
                      <option value="">Tất cả đợt</option>
                      {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Building className="w-3.5 h-3.5 text-slate-800"/> Cơ sở
                  </label>
                  <div className="relative">
                    <select 
                      value={cCampusFilter} 
                      onChange={e => setCCampusFilter(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="">Tất cả Cơ sở</option>
                      {filteredCampuses.map(c => <option key={c.id} value={c.campusCode}>{c.campusName}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Layers className="w-3.5 h-3.5 text-slate-800"/> Nhóm tuổi
                  </label>
                  <div className="relative">
                    <select 
                      value={cAgeGroupFilter} 
                      onChange={e => setCAgeGroupFilter(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="">Tất cả Nhóm tuổi</option>
                      <option value="12 đến 18 tháng">12 đến 18 tháng</option>
                      <option value="18 đến 24 tháng">18 đến 24 tháng</option>
                      <option value="24 đến 36 tháng">24 đến 36 tháng</option>
                      <option value="3 tuổi đến 4 tuổi">3 tuổi đến 4 tuổi</option>
                      <option value="4 tuổi đến 5 tuổi">4 tuổi đến 5 tuổi</option>
                      <option value="5 tuổi đến 6 tuổi">5 tuổi đến 6 tuổi</option>
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Search className="w-3.5 h-3.5 text-slate-800"/> Tìm nhanh
                  </label>
                  <div className="relative">
                    <input 
                      value={cSearch} 
                      onChange={e => setCSearch(e.target.value)} 
                      placeholder="Tên hoặc mã bé..." 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-9 pr-3.5 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs" 
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
<div className="flex gap-2">
                  <button 
                    onClick={fetchStudentSummaries} 
                    className="h-9 px-4 text-xs font-black uppercase text-white bg-gradient-to-r from-[#48BFE3] to-teal-600 hover:from-[#009085] hover:to-teal-700 rounded-xl shadow-md shadow-teal-500/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none w-full"
                  >
                    <Search className="w-4 h-4" /> Tìm kiếm
                  </button>
                </div>
              </div>

              {/* Table Section */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden">
                {sumLoading ? (
                  <div className="flex flex-col items-center justify-center p-16 gap-3">
                    <Loader2 className="w-8 h-8 text-slate-800 animate-spin" />
                    <span className="text-slate-400 font-bold text-xs">Đang tải danh sách...</span>
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <Empty text={cPeriodId ? "Chưa có bé nào" : "Vui lòng chọn Kỳ và bấm Tìm"} sub={cPeriodId ? "Hãy thêm học sinh trước" : ""} />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-left whitespace-nowrap border-collapse">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-white select-none text-[11px] font-semibold">
                          {assessCols.map(col => (
                            <th key={col.id} className={`px-4 py-3 text-[10px] font-black text-[#9ECFCB] uppercase tracking-wider border-b border-[#0D3330]/20 ${col.width}`}>
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {paginatedStudents.map((s, idx) => {
                            const statusBadge = () => {
                              if (s.scoredCount > 0) {
                                return (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2.5 py-1 rounded-full bg-emerald-50 text-slate-800 shadow-xs">
                                    Đã đánh giá
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-50 text-slate-400 border border-slate-200/60 shadow-xs">
                                  Chưa đánh giá
                                </span>
                              );
                            };
                            return (
                              <tr key={s.id} className="hover:bg-[#EBF5F4]/40 even:bg-slate-50/40 transition-colors duration-150 text-xs font-semibold">
                                <td className="w-10 min-w-[40px] max-w-[40px] sticky left-0 z-10 p-3 align-middle text-center text-[10px] text-slate-400 bg-inherit border border-slate-100">{(currentPage - 1) * pageSize + idx + 1}</td>
                                <td className="w-20 min-w-[80px] p-3 align-middle bg-inherit border border-slate-100">
                                  <span className="font-mono font-bold text-slate-800 bg-teal-50/90 px-2 py-0.5 rounded-md text-[11px]">
                                    {s.studentCode}
                                  </span>
                                </td>
                                <td className="w-[200px] min-w-[200px] max-w-[200px] sticky left-10 z-10 shadow-[1px_0_0_0_#e2e8f0] whitespace-normal p-3 align-middle bg-inherit font-extrabold text-slate-800 border border-slate-100">{s.fullName}</td>
                                <td className="w-24 min-w-[96px] p-3 align-middle text-slate-505 font-semibold border border-slate-100">{s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : "—"}</td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold text-slate-700">
                                  <span className="px-2.5 py-1 bg-slate-100/90 text-slate-700 rounded-lg text-[11px] font-bold">
                                    {getStandardGrade(s.grade)}
                                  </span>
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold">
                                  <span className="px-2.5 py-1 bg-teal-50 text-slate-800 rounded-lg text-[11px] font-bold">
                                    {s.resolvedAgeGroup || "—"}
                                  </span>
                                </td>
                                <td className="w-44 min-w-[176px] p-3 align-middle bg-inherit border border-slate-100 text-slate-650 font-bold">
                                  {s.assignedTeachers || <span className="text-slate-350 italic font-medium">Chưa phân công</span>}
                                </td>
                                <td className="w-32 min-w-[128px] p-3 align-middle bg-inherit border border-slate-100">{statusBadge()}</td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit border border-slate-100">
                                  <button
                                    onClick={() => openEvaluation(s)}
                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold text-slate-800 bg-teal-50 hover:bg-teal-50 rounded-xl transition-all shadow-xs w-fit cursor-pointer hover:scale-[1.02]"
                                  >
                                    <Eye className="w-3.5 h-3.5" /> Xem kết quả
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationControl()}
                </>
              )}
              </div>
            </div>
          )}

          {/* Sub-tab: Duyệt KQĐG */}
          {devTab === "xetDuyet" && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] border border-slate-200/90 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3 items-end">
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Kỳ khảo sát</label>
                  <select value={cPeriodId} onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer">
                    <option value="all">Tất cả các kỳ</option>
                    {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tháng</label>
                  {(() => {
                    const curMk = getCurrentMonthYearKey();
                    const allBatchesPool = periods.flatMap((p: any) => p.batches || []);
                    const monthKeys = sortMonthYearKeysDesc([
                      curMk,
                      ...allBatchesPool.map((b: any) => getBatchMonthYearKey(b)),
                      ...(studentSummaries || []).map((st: any) => getStudentSurveyMonthKey(st, allBatchesPool))
                    ]);
                    return (
                      <select
                        value={cMonthFilter}
                        onChange={e => { setCMonthFilter(e.target.value); setCBatchId(""); }}
                        className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer tabular-nums"
                      >
                        <option value="all">Tất cả Tháng</option>
                        {monthKeys.map(mk => (
                          <option key={mk} value={mk}>
                            Tháng {mk}{mk === curMk ? " (Hiện tại)" : ""}
                          </option>
                        ))}
                      </select>
                    );
                  })()}
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Đợt khảo sát</label>
                  <select value={cBatchId} onChange={e => setCBatchId(e.target.value)} className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer" disabled={!cPeriodId}>
                    <option value="">Tất cả đợt</option>
                    {availableBatches
                      ?.filter((b: any) => !cMonthFilter || cMonthFilter === "all" || getBatchMonthYearKey(b) === cMonthFilter || b.id === cBatchId)
                      .map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Cơ sở</label>
                  <select value={cCampusFilter} onChange={e => setCCampusFilter(e.target.value)} className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer">
                    <option value="">Tất cả cơ sở</option>
                    {filteredCampuses.map(c => <option key={c.id} value={c.campusCode}>{c.campusName}</option>)}
                  </select>
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Nhóm tuổi</label>
                  <select value={cAgeGroupFilter} onChange={e => setCAgeGroupFilter(e.target.value)} className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer">
                    <option value="">Tất cả nhóm tuổi</option>
                    <option value="12 đến 18 tháng">12 đến 18 tháng</option>
                    <option value="18 đến 24 tháng">18 đến 24 tháng</option>
                    <option value="24 đến 36 tháng">24 đến 36 tháng</option>
                    <option value="3 tuổi đến 4 tuổi">3 tuổi đến 4 tuổi</option>
                    <option value="4 tuổi đến 5 tuổi">4 tuổi đến 5 tuổi</option>
                    <option value="5 tuổi đến 6 tuổi">5 tuổi đến 6 tuổi</option>
                  </select>
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Trạng thái duyệt</label>
                  <select value={approvalFilter} onChange={e => setApprovalFilter(e.target.value)} className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl px-3 py-2 outline-none font-semibold text-slate-800 transition-all text-xs cursor-pointer">
                    <option value="">Tất cả kết quả</option>
                    <option value="CHUA_DUYET">Chưa duyệt</option>
                    <option value="DANG_XU_LY">Đang xử lý (Học trải nghiệm / Chờ)</option>
                    <option value="CHO_GDCS">Chờ GĐCS duyệt</option>
                    <option value="DAT_MIEN_HOC_THU">Đạt - Miễn học trải nghiệm</option>
                    <option value="DAT_HOC_THU">Học trải nghiệm</option>
                    <option value="DAT">Đạt</option>
                    <option value="KHONG_DAT">Không đạt</option>
                    <option value="Y_KIEN_KHAC">Ý kiến khác</option>
                  </select>
                </div>
                <div className="w-full">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Tìm kiếm</label>
                  <div className="relative">
                    <input value={cSearch} onChange={e => setCSearch(e.target.value)} placeholder="Tên hoặc mã bé..." className="w-full bg-slate-50/70 hover:bg-white border border-slate-200 focus:border-[#008B85] focus:ring-3 focus:ring-[#00A19A]/15 rounded-xl pl-8 pr-3 py-2 outline-none font-medium text-slate-800 transition-all text-xs" />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={fetchStudentSummaries} className="h-9 px-3.5 text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#005854] rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer w-full">
                    <Search className="w-3.5 h-3.5 text-[#5EEAD4]" /> Lọc
                  </button>
                  <button onClick={exportDevExcel} disabled={filteredStudents.length === 0} className="h-9 px-3 text-xs font-semibold text-[#003B3A] bg-white hover:bg-[#F0FDFA] rounded-xl border border-slate-200 hover:border-[#008B85] transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40 w-full">
                    <Download className="w-3.5 h-3.5 text-[#008B85]" /> Excel
                  </button>
                </div>
              </div>

              {/* Dải chỉ dẫn luồng xét duyệt chuẩn quy trình */}
              <div className="bg-white px-4 py-2.5 rounded-2xl border border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.03)] flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-slate-600">
                <span className="font-bold text-[#003B3A] inline-flex items-center gap-1.5">
                  <span className="w-1.5 h-4 rounded-full bg-[#003B3A]" />
                  Luồng xét duyệt:
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  B5/B4B Đánh giá
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#003B3A]">
                  NT Mầm non / BGH
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  B6 Học trải nghiệm
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                  B7 Khảo sát tâm lý
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[#003B3A]">
                  B6/B9A/B10 Duyệt
                </span>
                <span className="text-slate-300">→</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  Nhập học
                </span>
                <span className="text-slate-300">|</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/80">
                  ✓ Hoàn thành
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200/80">
                  ● Đợi
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                  Không KS
                </span>

                {/* Nút gửi Email theo đợt tới NT Mầm non / BGH (khi tất cả HS trong đợt đã ✓ Hoàn thành B5/B4B) và tới GĐCS (khi tất cả HS đã qua NT MN/BGH) */}
                {(() => {
                  const total = filteredStudents.length;
                  if (total === 0) return null;
                  const b5DoneCount = filteredStudents.filter((st: any) => st.scoredCount > 0).length;
                  const allB5Done = b5DoneCount === total;
                  const pendingBgh = filteredStudents.filter((st: any) => !st.bghApprovalStatus);
                  const allBghReadyForGdcs =
                    pendingBgh.length === 0 &&
                    filteredStudents.every((st: any) => getPreschoolRowWorkflowState(st).canGdcsApprove);
                  const pendingGdcs = filteredStudents.filter((st: any) => !st.gdcsApprovalStatus);

                  return (
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      {allB5Done && pendingBgh.length > 0 && (
                        <button
                          type="button"
                          disabled={sendingNotifyId === "BATCH_BGH_MN"}
                          onClick={() => sendBatchApprovalNotification(pendingBgh.map((st: any) => st.id), "BGH_MN")}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[#008B85] hover:bg-[#00736E] text-white shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          title="Mở chế độ xem trước nội dung email và danh sách người nhận trước khi gửi"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Xem trước &amp; Gửi Email đợt → NT Mầm non / BGH ({pendingBgh.length} HS)
                        </button>
                      )}
                      {allBghReadyForGdcs && pendingGdcs.length > 0 && (
                        <button
                          type="button"
                          disabled={sendingNotifyId === "BATCH_GDCS"}
                          onClick={() => sendBatchApprovalNotification(pendingGdcs.map((st: any) => st.id), "GDCS")}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-[#003B3A] hover:bg-[#005854] text-white shadow-2xs cursor-pointer transition-colors disabled:opacity-50"
                          title="Mở chế độ xem trước nội dung email và danh sách người nhận trước khi gửi"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#5EEAD4]" />
                          Xem trước &amp; Gửi Email đợt → GĐCS duyệt B10 ({pendingGdcs.length} HS)
                        </button>
                      )}
                      {!allB5Done && (
                        <span className="text-[10px] font-semibold text-slate-500 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200 tabular-nums">
                          B5/B4B: {b5DoneCount}/{total} HS hoàn thành
                        </span>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="bg-white rounded-2xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] border border-slate-200/90 overflow-hidden tabular-nums">
                {sumLoading ? (
                  <div className="flex flex-col items-center justify-center p-16 gap-3">
                    <Loader2 className="w-7 h-7 text-[#008B85] animate-spin" />
                    <span className="text-slate-500 font-semibold text-xs">Đang tải danh sách hồ sơ...</span>
                  </div>
                ) : filteredStudents.length === 0 ? (
                  <Empty text={cPeriodId ? "Chưa có hồ sơ trẻ nào" : "Vui lòng chọn kỳ khảo sát"} sub={cPeriodId ? "Hãy kiểm tra lại bộ lọc hiện tại" : ""} />
                ) : (
                  <>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-left whitespace-nowrap border-collapse">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="border-b select-none text-[11px] font-semibold">
                          {xetDuyetCols.filter(col => {
                            if (col.id === "bghApproval") return showBghSection;
                            if (col.id === "gdcsApproval") return showGdcsSection;
                            return true;
                          }).map(col => (
                            <th key={col.id} className={`px-3.5 py-3 text-[11px] font-semibold border-b border-[#003B3A] ${col.id === "bghApproval" || col.id === "gdcsApproval" || col.id === "enrollment" ? "text-[#5EEAD4]" : col.id === "fullName" || col.id === "dossierB1B13" ? "text-white" : "text-teal-100"} ${col.width}`}>
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {paginatedStudents.map((s, idx) => {
                            const getResultBadge = (res: string) => {
                              if ((res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử") || res === "DAT_MIEN_HOC_THU") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-teal-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs w-fit">
                                    Miễn HTN
                                  </span>
                                );
                              }
                              if ((res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || res === "DAT_HOC_THU" || (res === "Học trải nghiệm" || res === "Học thử") || res === "HOC_THU") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-sky-50 text-sky-700 border border-sky-200/50 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs w-fit">
                                    Học trải nghiệm
                                  </span>
                                );
                              }
                              if (res === "Đạt" || res === "DAT") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-emerald-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs w-fit">
                                    Đạt
                                  </span>
                                );
                              }
                              if (res === "Không đạt" || res === "KHONG_DAT") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-rose-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs w-fit">
                                    K.Đạt
                                  </span>
                                );
                              }
                              if (res === "Ý kiến khác" || res === "Y_KIEN_KHAC") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-amber-50 text-slate-800 border border-amber-250/50 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs w-fit">
                                    Ý kiến
                                  </span>
                                );
                              }
                              return <span className="text-[10px] text-slate-355">—</span>;
                            };

                            const heightScore = s.scores?.find((sc: any) => isPreschoolHeightCriterion(sc.criteria));
                            const weightScore = s.scores?.find((sc: any) => isPreschoolWeightCriterion(sc.criteria));

                            const hVal = parsePreschoolPhysicalNote(heightScore?.note).numericValue;
                            const wVal = parsePreschoolPhysicalNote(weightScore?.note).numericValue;

                            let bmiVal = null;
                            if (hVal && wVal) {
                              const heightInMeters = hVal / 100;
                              bmiVal = wVal / (heightInMeters * heightInMeters);
                            }

                            const renderAreaCell = (areaCode: string, tdClass: string) => {
                              const areaScores = (s.scores?.filter((sc: any) => sc.criteria?.area?.code === areaCode) || [])
                                .filter((sc: any) => !isPreschoolPhysicalCriterion(sc.criteria));
                              if (areaScores.length === 0) {
                                return <td className={`p-3 align-top border border-slate-100 text-slate-355 text-xs font-semibold ${tdClass}`}>—</td>;
                              }
                              
                              const datCount = areaScores.filter((sc: any) => sc.result === "DAT").length;
                              const khongDatCount = areaScores.filter((sc: any) => sc.result === "KHONG_DAT").length;
                              const chuaDanhGiaCount = areaScores.length - datCount - khongDatCount;

                              let cardClass = "bg-slate-50 border-slate-200/80 text-slate-700 shadow-xs";
                              let progressBg = "bg-[#48BFE3]";
                              let progressTrack = "bg-teal-50";
                              let pillClass = "text-slate-800 bg-teal-50 border-amber-200/50";
                              let headerIcon = "🧠";
                              let areaName = "Lĩnh vực";

                              if (areaCode === "NHAN_THUC") {
                                cardClass = "bg-gradient-to-br from-amber-50/60 to-amber-600/20 border-amber-100/60 text-amber-900 shadow-xs";
                                progressBg = "bg-gradient-to-r from-amber-400 to-amber-600";
                                progressTrack = "bg-amber-50";
                                pillClass = "text-slate-800 bg-amber-50 border-amber-150/50";
                                headerIcon = "🧩";
                                areaName = "Nhận thức";
                              } else if (areaCode === "NGON_NGU") {
                                cardClass = "bg-gradient-to-br from-sky-50/60 to-emerald-600/20 border-sky-100/60 text-sky-900 shadow-xs";
                                progressBg = "bg-gradient-to-r from-sky-400 to-emerald-600";
                                progressTrack = "bg-sky-50";
                                pillClass = "text-sky-700 bg-sky-50 border-sky-150/50";
                                headerIcon = "🗣️";
                                areaName = "Ngôn ngữ";
                              } else if (areaCode === "TINH_CAM_XH_TM") {
                                cardClass = "bg-gradient-to-br from-rose-50/60 to-teal-50/20 border-rose-100/60 text-rose-900 shadow-xs";
                                progressBg = "bg-gradient-to-r from-rose-400 to-teal-400";
                                progressTrack = "bg-rose-50";
                                pillClass = "text-slate-800 bg-rose-50 border-rose-150/50";
                                headerIcon = "🎨";
                                areaName = "Tình cảm - XH";
                              }

                              return (
                                <td className={`p-3 align-top border border-slate-100 ${tdClass}`}>
                                  <div className="flex flex-col gap-2 w-full">
                                    <div className="flex flex-col gap-1.5 w-full">
                                      <div className={`border rounded-2xl p-3 space-y-2.5 transition-all hover:scale-[1.01] hover:shadow-sm ${cardClass}`}>
                                        <div className="flex items-center justify-between text-[11px] font-black pb-1.5 border-b border-white/60">
                                          <span className="flex items-center gap-1">
                                            <span>{headerIcon}</span>
                                            <span>{areaName} ({areaScores.length})</span>
                                          </span>
                                          <span className={`px-1.5 py-0.5 rounded border leading-none font-bold ${pillClass}`}>
                                            {areaScores.length > 0 ? Math.round((datCount / areaScores.length) * 100) : 0}% Đạt
                                          </span>
                                        </div>
                                        
                                        <div className={`w-full h-1.5 rounded-full overflow-hidden border border-slate-350/20 ${progressTrack}`}>
                                          <div className={`h-full rounded-full ${progressBg}`} style={{ width: `${areaScores.length > 0 ? Math.round((datCount / areaScores.length) * 100) : 0}%` }} />
                                        </div>

                                        <div className="flex items-center justify-between gap-1 mt-1.5">
                                          <span className="text-[10px] font-black text-slate-800 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> {datCount} Đạt
                                          </span>
                                          <span className="text-[10px] font-black text-slate-800 flex items-center gap-1">
                                            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> {khongDatCount} K.Đạt
                                          </span>
                                          {chuaDanhGiaCount > 0 && (
                                            <span className="text-[10px] font-black text-slate-500 flex items-center gap-1">
                                              <span className="w-1.5 h-1.5 rounded-full bg-slate-400" /> {chuaDanhGiaCount} Chưa
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </td>
                              );
                            };

                            return (
                              <tr key={s.id} className={`group border-b border-slate-100 transition-colors duration-150 ${(s.enrollmentStatus === "COMPLETED" || s.enrollmentStatus === "ENROLLED" || s.enrollmentStatus === "PENDING" || !!s.enrollmentClass || !!s.enrollmentClassId) ? "bg-emerald-50/60 hover:bg-emerald-100/80" : idx % 2 === 0 ? "bg-white hover:bg-[#EBF5F4]/40" : "bg-slate-50/40 hover:bg-[#EBF5F4]/40"} text-xs font-semibold`}>
                                <td className="w-10 min-w-[40px] max-w-[40px] sticky left-0 z-10 p-3 align-middle text-center text-[10px] text-slate-400 bg-inherit border border-slate-100">{(currentPage - 1) * pageSize + idx + 1}</td>
                                 
                                <td className="w-[170px] min-w-[170px] max-w-[170px] sticky left-10 z-10 shadow-[1px_0_0_0_#e2e8f0] whitespace-normal py-4 px-4 align-middle bg-inherit border border-slate-100">
                                  <div className="flex flex-col gap-1.5 w-full">
                                    <div className="font-bold text-slate-900 text-xs leading-snug">{s.fullName}</div>
                                    <div className="text-[10px] text-slate-800 font-mono font-bold bg-[#48BFE3]/5 px-2 py-0.5 rounded border border-[#48BFE3]/15 w-fit">{s.studentCode}</div>
                                    <div className="text-[10px] text-slate-400 leading-tight font-medium">{s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : "—"} · {s.gender || "—"}</div>
                                  </div>
                                </td>

                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit border border-slate-100 text-slate-700 font-extrabold whitespace-normal">
                                  {getStandardGrade(s.grade)}
                                </td>

                                <td className="w-24 min-w-[96px] p-3 align-middle bg-inherit border border-slate-100 text-slate-655 font-bold truncate" title={s.admissionCampus}>
                                  {s.admissionCampus || "—"}
                                </td>

                                {/* Mở Hồ sơ B1–B13 */}
                                <td className="w-[126px] min-w-[126px] p-3 align-middle text-center bg-inherit border border-slate-100">
                                  <button
                                    type="button"
                                    onClick={() => openDossierTab(s.id, "intake")}
                                    className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#003B3A] hover:bg-[#005854] text-white shadow-2xs transition-colors cursor-pointer whitespace-nowrap"
                                    title="Mở Hồ sơ B1–B13 (Y tế B4A / Đánh giá B5 / Tâm lý BM.09 / Hẹn trải nghiệm / Xuất thư)"
                                  >
                                    <ClipboardList className="w-3.5 h-3.5 text-[#5EEAD4]" />
                                    Hồ sơ B1–B13
                                  </button>
                                </td>

                                {/* B5/B4B Đánh giá */}
                                <td className="w-[168px] min-w-[168px] whitespace-normal p-3 align-middle bg-inherit border border-slate-100">
                                  <div className="flex flex-col items-start gap-1">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        onClick={() => openEvaluation(s)}
                                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                          s.scoredCount > 0
                                            ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                            : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                        }`}
                                      >
                                        {s.scoredCount > 0 ? "✓ Hoàn thành" : "● Đợi"}
                                      </button>
                                      {s.scoredCount > 0 && (
                                        <span className="text-[10px] text-slate-600 font-semibold tabular-nums">
                                          {s.datCount ?? 0}/{s.scoredCount} Đạt
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10px] leading-snug text-slate-600 truncate max-w-[152px]" title={`GV đánh giá: ${s.assignedTeachers || "Chưa phân công"}`}>
                                      <span className="text-slate-400">GV:</span>{" "}
                                      <strong className={s.assignedTeachers && s.assignedTeachers !== "Chưa phân công" ? "text-[#003B3A]" : "text-slate-400 font-normal italic"}>
                                        {s.assignedTeachers || "Chưa phân công"}
                                      </strong>
                                    </div>
                                    {(s.assignedMedicalStaff || (s.b4aHealth?.heightCm && s.b4aHealth?.weightKg)) && (
                                      <div
                                        className="text-[10px] leading-snug text-[#00736E] truncate max-w-[152px]"
                                        title={`Y tế (B4A): ${s.assignedMedicalStaff || "Tổ Y tế"}${s.b4aHealth?.heightCm && s.b4aHealth?.weightKg ? ` · ${s.b4aHealth.heightCm}cm / ${s.b4aHealth.weightKg}kg` : ""}`}
                                      >
                                        <span className="text-slate-400">Y tế:</span>{" "}
                                        <strong>
                                          {s.b4aHealth?.heightCm && s.b4aHealth?.weightKg
                                            ? `${s.b4aHealth.heightCm}cm·${s.b4aHealth.weightKg}kg`
                                            : s.assignedMedicalStaff}
                                        </strong>
                                      </div>
                                    )}
                                  </div>
                                </td>

                                {/* Bước 1: NT Mầm non / BGH (sau B5/B4B Đánh giá) */}
                                {showBghSection && (
                                  <td className="w-[158px] min-w-[158px] whitespace-normal p-3 align-middle bg-inherit border border-slate-100">
                                    {(() => {
                                      const bghDone = Boolean(s.bghApprovalStatus);
                                      const bghLabelMap: Record<string, string> = {
                                        DE_XUAT_DAT: "Đề xuất Đạt",
                                        DAT: "Đề xuất Đạt",
                                        DAT_MIEN_HOC_THU: "Đạt · Miễn HTN",
                                        DE_XUAT_CHUA_DAT: "Đề xuất Chưa đạt",
                                        KHONG_DAT: "Chưa đạt",
                                        HEN_TRAI_NGHIEM: "Hẹn trải nghiệm",
                                        DAT_HOC_THU: "Học trải nghiệm",
                                      };
                                      return (
                                        <div className="flex flex-col items-start gap-1">
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => openEvaluation(s)}
                                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                                bghDone
                                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                                  : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                              }`}
                                            >
                                              {bghDone ? "✓ Hoàn thành" : "● Đợi"}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => sendApprovalNotification(s.id, "BGH_MN")}
                                              disabled={sendingNotifyId === s.id}
                                              title="Gửi email nhắc duyệt tới Nhóm trưởng / BGH Mầm non"
                                              className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F0FDFA] hover:border-[#008B85] text-slate-500 hover:text-[#00736E] cursor-pointer transition-colors"
                                            >
                                              <Mail className="w-3 h-3" />
                                            </button>
                                          </div>
                                          {bghDone ? (
                                            <>
                                              <span className="text-[10px] font-semibold text-slate-700 leading-snug">
                                                {bghLabelMap[s.bghApprovalStatus] || s.bghApprovalStatus}
                                              </span>
                                              {s.bghApprovalUser && (
                                                <div className="text-[10px] text-slate-500 truncate max-w-[144px]" title={`Người duyệt: ${s.bghApprovalUser}`}>
                                                  <span className="text-slate-400">Duyệt:</span> <strong className="text-slate-700">{s.bghApprovalUser}</strong>
                                                </div>
                                              )}
                                            </>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() => openEvaluation(s)}
                                              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#008B85] hover:bg-[#00736E] text-white cursor-pointer"
                                            >
                                              Xét duyệt
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </td>
                                )}

                                {/* B6 Học trải nghiệm — map trực tiếp tag B6 Học trải nghiệm, cập nhật từ Kết quả học trải nghiệm & BGH Mầm non duyệt */}
                                <td className="w-[158px] min-w-[158px] whitespace-normal p-3 align-middle bg-inherit border border-slate-100">
                                  {(() => {
                                    const wf = getPreschoolRowWorkflowState(s);
                                    const needTrial = Boolean(
                                      wf.hasTrialData ||
                                        s.bghApprovalStatus === "HEN_TRAI_NGHIEM" ||
                                        s.bghApprovalStatus === "DAT_HOC_THU"
                                    );
                                    if (!needTrial || wf.isExemptTrial) {
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => openDossierTab(s.id, "trial", true)}
                                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200/70 cursor-pointer"
                                          title="Mở tab B6 Học trải nghiệm"
                                        >
                                          Không KS
                                        </button>
                                      );
                                    }
                                    const bghTrialDone = Boolean(wf.probBgh);
                                    const gvTrialLabel =
                                      wf.probRes === "DAT"
                                        ? { text: "GV ĐG: Đạt", cls: "text-emerald-700" }
                                        : wf.probRes === "CHUA_DAT" || wf.probRes === "KHONG_DAT"
                                          ? { text: "GV ĐG: Chưa đạt", cls: "text-rose-700" }
                                          : null;
                                    const bghTrialLabel =
                                      wf.probBgh === "DAT"
                                        ? { text: "BGH duyệt: Đạt", cls: "text-emerald-700" }
                                        : wf.probBgh === "KHONG_DAT"
                                          ? { text: "BGH duyệt: Không đạt", cls: "text-rose-700" }
                                          : wf.probBgh === "Y_KIEN_KHAC"
                                            ? { text: "BGH duyệt: Ý kiến khác", cls: "text-amber-700" }
                                            : { text: "Chờ BGH MN duyệt", cls: "text-slate-400" };
                                    return (
                                      <div className="flex flex-col items-start gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openDossierTab(s.id, "trial", true)}
                                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                            bghTrialDone
                                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                              : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                          }`}
                                          title="Mở tab B6 Học trải nghiệm để cập nhật kết quả & BGH duyệt"
                                        >
                                          {bghTrialDone ? "✓ Hoàn thành" : "● Đợi"}
                                        </button>
                                        {gvTrialLabel && (
                                          <span className={`text-[10px] font-semibold leading-snug ${gvTrialLabel.cls}`}>
                                            {gvTrialLabel.text}
                                          </span>
                                        )}
                                        <span className={`text-[10px] font-semibold leading-snug ${bghTrialLabel.cls}`}>
                                          {bghTrialLabel.text}
                                        </span>
                                      </div>
                                    );
                                  })()}
                                </td>

                                {/* B7 Khảo sát tâm lý — map trực tiếp tag B7 Khảo sát tâm lý: Kết quả khảo sát tâm lý & GV phụ trách */}
                                <td className="w-[162px] min-w-[162px] whitespace-normal p-3 align-middle bg-inherit border border-slate-100">
                                  {(() => {
                                    const needPsy = Boolean(
                                      s.trialPsychologyScreening ||
                                        s.trialPsychologistName ||
                                        s.trialPsychologyStatus
                                    );
                                    if (!needPsy) {
                                      return (
                                        <button
                                          type="button"
                                          onClick={() => openDossierTab(s.id, "psychology", true)}
                                          className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200/70 cursor-pointer"
                                          title="Mở tab B7 Khảo sát tâm lý"
                                        >
                                          Không KS
                                        </button>
                                      );
                                    }
                                    const psyDone =
                                      s.trialPsychologyStatus === "COMPLETED" ||
                                      s.trialPsychologyStatus === "EVALUATED";
                                    const psyResultText =
                                      s.trialPsychologyConclusion === "BINH_THUONG"
                                        ? { text: "KQ: Bình thường", cls: "text-emerald-700" }
                                        : s.trialPsychologyConclusion === "CAN_THEO_DOI"
                                          ? { text: "KQ: Cần theo dõi", cls: "text-amber-700" }
                                          : s.trialPsychologyConclusion === "CAN_CAN_THIEP"
                                            ? { text: "KQ: Cần can thiệp", cls: "text-rose-700" }
                                            : psyDone
                                              ? { text: "KQ: Đã đánh giá", cls: "text-emerald-700" }
                                              : s.trialPsychologyStatus === "CONFIRMED"
                                                ? { text: "Đã xác nhận", cls: "text-[#00736E]" }
                                                : { text: "Chờ GV Tâm lý", cls: "text-slate-400" };
                                    return (
                                      <div className="flex flex-col items-start gap-1">
                                        <button
                                          type="button"
                                          onClick={() => openDossierTab(s.id, "psychology", true)}
                                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                            psyDone
                                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                              : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                          }`}
                                          title="Mở tab B7 Khảo sát tâm lý"
                                        >
                                          {psyDone ? "✓ Hoàn thành" : "● Đợi"}
                                        </button>
                                        <span className={`text-[10px] font-semibold leading-snug ${psyResultText.cls}`}>
                                          {psyResultText.text}
                                        </span>
                                        <div className="text-[10px] text-slate-600 leading-snug truncate max-w-[146px]" title={`GV phụ trách: ${s.trialPsychologistName || "Chưa phân công"}`}>
                                          <span className="text-slate-400">GV:</span>{" "}
                                          <strong className={s.trialPsychologistName ? "text-[#003B3A]" : "text-slate-400 font-normal italic"}>
                                            {s.trialPsychologistName || "Chưa phân công"}
                                          </strong>
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </td>

                                {/* B6/B9A/B10 Duyệt — map trực tiếp tab B6/B9A/B10 Duyệt */}
                                {showGdcsSection && (
                                  <td className="w-[164px] min-w-[164px] whitespace-normal p-3 align-middle bg-inherit border border-slate-100">
                                    {(() => {
                                      const wf = getPreschoolRowWorkflowState(s);
                                      const gdcsDone = Boolean(wf.gdcsRaw);
                                      const isFinalPass =
                                        wf.gdcsRaw === "DAT" ||
                                        wf.gdcsRaw === "DAT_MIEN_HOC_THU" ||
                                        wf.isTrialPassed;
                                      return (
                                        <div className="flex flex-col items-start gap-1">
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => openDossierTab(s.id, "review")}
                                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                                                gdcsDone
                                                  ? isFinalPass
                                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                                                    : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                                  : "bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100"
                                              }`}
                                              title="Mở tab B6/B9A/B10 Duyệt"
                                            >
                                              {gdcsDone ? "✓ Hoàn thành" : "● Đợi"}
                                            </button>
                                            {!gdcsDone && (
                                              <button
                                                type="button"
                                                onClick={() => sendApprovalNotification(s.id, "GDCS")}
                                                disabled={sendingNotifyId === s.id}
                                                title="Gửi email phê duyệt 1 chạm tới GĐCS"
                                                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-[#F0FDFA] hover:border-[#008B85] text-slate-500 hover:text-[#00736E] cursor-pointer transition-colors"
                                              >
                                                <Mail className="w-3 h-3" />
                                              </button>
                                            )}
                                          </div>
                                          {gdcsDone ? (
                                            <div className="flex flex-col items-start gap-1">
                                              <span className={`text-[10px] font-bold ${isFinalPass ? "text-emerald-700" : "text-rose-700"}`}>
                                                GĐCS: {isFinalPass ? "Đạt" : "Chưa đạt"}
                                              </span>
                                              {s.gdcsApprovalUser && (
                                                <div className="text-[10px] text-slate-500 truncate max-w-[148px]" title={`GĐCS duyệt: ${s.gdcsApprovalUser}`}>
                                                  <span className="text-slate-400">Duyệt:</span> <strong className="text-slate-700">{s.gdcsApprovalUser}</strong>
                                                </div>
                                              )}
                                              {isFinalPass && (
                                                <button
                                                  type="button"
                                                  onClick={() => openEmailCongratsModal(s)}
                                                  className="inline-flex items-center justify-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-white bg-[#003B3A] hover:bg-[#005854] rounded-md cursor-pointer"
                                                >
                                                  <Mail className="w-3 h-3 text-[#5EEAD4]" /> Trả kết quả
                                                </button>
                                              )}
                                            </div>
                                          ) : wf.canGdcsApprove ? (
                                            <button
                                              type="button"
                                              onClick={() => openDossierTab(s.id, "review")}
                                              className="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-[#003B3A] hover:bg-[#005854] text-white cursor-pointer"
                                            >
                                              Phê duyệt B10
                                            </button>
                                          ) : (
                                            <span className="text-[10px] text-slate-400">Chờ NT MN/BGH</span>
                                          )}
                                        </div>
                                      );
                                    })()}
                                  </td>
                                )}

                                {/* Bước Nhập học (tương tự Phổ thông: Xác nhận nhập học -> Tổ Giáo vụ xếp lớp -> Đã nhập học) */}
                                <td className="w-[156px] min-w-[156px] whitespace-normal p-3 align-middle text-center bg-inherit border border-slate-100">
                                  {(() => {
                                    const wf = getPreschoolRowWorkflowState(s);
                                    const isFinalPass =
                                      wf.gdcsRaw === "DAT" ||
                                      wf.gdcsRaw === "DAT_MIEN_HOC_THU" ||
                                      wf.gdcsRaw === "DAT_HOC_THU" ||
                                      wf.isTrialPassed ||
                                      (typeof s.admissionResult === "string" &&
                                        s.admissionResult.toUpperCase().includes("ĐẠT") &&
                                        !s.admissionResult.toUpperCase().includes("KHÔNG") &&
                                        !s.admissionResult.toUpperCase().includes("CHƯA"));
                                    const isAssigned =
                                      s.enrollmentStatus === "COMPLETED" ||
                                      s.enrollmentStatus === "ENROLLED" ||
                                      !!s.enrollmentClass ||
                                      !!s.enrollmentClassId;
                                    const isPendingEnroll =
                                      s.enrollmentStatus === "PENDING" && !isAssigned;
                                    const isBusy = enrollingStudentId === s.id;

                                    if (isAssigned) {
                                      return (
                                        <div className="inline-flex flex-col items-center justify-center gap-1">
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-[#059669] border border-emerald-200 whitespace-nowrap">
                                            <CheckCircle2 className="w-3 h-3" />
                                            Đã nhập học
                                          </span>
                                          {(s.enrollmentClass?.className || s.enrollmentClassId) && (
                                            <span className="text-[10px] font-bold text-[#003B3A] bg-[#F8FAFC] px-1.5 py-0.5 rounded border border-[#E2E8F0]">
                                              Lớp: {s.enrollmentClass?.className || s.enrollmentClassId}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    }

                                    if (isPendingEnroll) {
                                      return (
                                        <div className="inline-flex flex-col items-center justify-center gap-1.5">
                                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-[#D97706] border border-amber-200 whitespace-nowrap">
                                            <Clock className="w-3 h-3" />
                                            Chờ xếp lớp
                                          </span>
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleRevertPreschoolEnrollment(s)}
                                            className="inline-flex items-center justify-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-[#E11D48] bg-white hover:bg-rose-50 border border-rose-200 cursor-pointer disabled:opacity-50"
                                            title="Hoàn trả (hủy yêu cầu nhập học khi chưa xếp lớp)"
                                          >
                                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                                            Hoàn trả
                                          </button>
                                        </div>
                                      );
                                    }

                                    if (isFinalPass) {
                                      return (
                                        <div className="inline-flex flex-col items-center justify-center gap-1">
                                          <button
                                            type="button"
                                            disabled={isBusy}
                                            onClick={() => handleConfirmPreschoolEnrollment(s)}
                                            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-semibold text-white bg-[#059669] hover:bg-emerald-700 shadow-2xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                            title="Xác nhận nhập học và gửi yêu cầu xếp lớp đến Tổ Giáo vụ"
                                          >
                                            {isBusy ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserCheck className="w-3 h-3" />}
                                            Xác nhận nhập học
                                          </button>
                                          <span className="text-[10px] text-slate-400">Chưa nhập học</span>
                                        </div>
                                      );
                                    }

                                    return (
                                      <span className="text-[10px] text-slate-400">
                                        Chưa đủ ĐK
                                      </span>
                                    );
                                  })()}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationControl()}
                </>
              )}
              </div>
            </div>
          )}

          {/* Sub-tab: Duyệt KQ Học trải nghiệm */}
          {devTab === "dgkqHocThu" && (
            <div className="space-y-6">
              
              {/* Premium Dashboard-style Filter Bar */}
              <div className="bg-white/90 p-4 rounded-2xl shadow-2xs border border-slate-200/80 grid grid-cols-1 md:grid-cols-5 gap-3 items-end mb-5 backdrop-blur-sm">
                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-800"/> Kỳ Khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cPeriodId} 
                      onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="all">Tất cả các kỳ</option>
                      {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Layers className="w-3.5 h-3.5 text-slate-800"/> Đợt khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cBatchId} 
                      onChange={e => setCBatchId(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none" 
                      disabled={!cPeriodId}
                    >
                      <option value="">Tất cả đợt</option>
                      {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Search className="w-3.5 h-3.5 text-slate-800"/> Tìm nhanh
                  </label>
                  <div className="relative">
                    <input 
                      value={cSearch} 
                      onChange={e => setCSearch(e.target.value)} 
                      placeholder="Tên hoặc mã bé..." 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-9 pr-3.5 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs" 
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button 
                    onClick={fetchStudentSummaries} 
                    className="h-9 px-4 text-xs font-black uppercase text-white bg-gradient-to-r from-[#48BFE3] to-teal-600 hover:from-[#009085] hover:to-teal-700 rounded-xl shadow-md shadow-teal-500/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none w-full"
                  >
                    <Search className="w-4 h-4" /> Tìm kiếm
                  </button>
                </div>
              </div>

              {/* Table Section */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden">
                {sumLoading ? (
                  <div className="flex flex-col items-center justify-center p-16 gap-3">
                    <Loader2 className="w-8 h-8 text-slate-800 animate-spin" />
                    <span className="text-slate-400 font-bold text-xs">Đang tải danh sách...</span>
                  </div>
                ) : studentSummaries.filter(s => {
                  const result = (s.admissionResult || "").toUpperCase();
                  const isMien = result.includes("MIỄN") || result.includes("MIEN");
                  return (result.includes("HỌC TRẢI NGHIỆM") || result.includes("HỌC THỬ") || result.includes("HOC_THU") || s.probationaryResult || s.probationaryClass) && !isMien;
                }).length === 0 ? (
                  <div className="text-center text-slate-400 font-extrabold text-xs p-12 bg-white rounded-3xl">
                    {cPeriodId ? "Không có học sinh nào đang ở trạng thái học trải nghiệm" : "Vui lòng chọn Kỳ và bấm Tìm"}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-left whitespace-nowrap border-collapse">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-white select-none text-[11px] font-semibold">
                          {dgkqHocThuCols.map(col => (
                            <th key={col.id} className={`px-4 py-3 text-[10px] font-black text-[#9ECFCB] uppercase tracking-wider border-b border-[#0D3330]/20 ${col.width}`}>
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {paginatedStudents.map((s, idx) => {
                            const isExempt = (s.admissionResult || "").toUpperCase().includes("MIỄN") || (s.admissionResult || "").toUpperCase().includes("MIEN");
                            const resultBadge = () => {
                               if (isExempt) return getStatusBadge("DAT_MIEN_HOC_THU");
                               if (s.probationaryResult === "DAT") return getStatusBadge("DAT");
                               if (s.probationaryResult === "CHUA_DAT") return getStatusBadge("KHONG_DAT");
                               return getStatusBadge("CHUA_DANH_GIA");
                            };

                            return (
                              <tr key={s.id} className="hover:bg-[#EBF5F4]/40 even:bg-slate-50/40 transition-colors duration-150 text-xs font-semibold">
                                <td className="w-10 min-w-[40px] max-w-[40px] sticky left-0 z-10 p-3 align-middle text-center text-[10px] text-slate-400 bg-inherit border border-slate-100">{(currentPage - 1) * pageSize + idx + 1}</td>
                                <td className="w-20 min-w-[80px] p-3 align-middle bg-inherit border border-slate-100">
                                  <span className="font-mono font-bold text-slate-800 bg-teal-50/90 px-2 py-0.5 rounded-md text-[11px]">
                                    {s.studentCode}
                                  </span>
                                </td>
                                <td className="w-[200px] min-w-[200px] max-w-[200px] sticky left-10 z-10 shadow-[1px_0_0_0_#e2e8f0] whitespace-normal p-3 align-middle bg-inherit font-extrabold text-slate-800 border border-slate-100">{s.fullName}</td>
                                <td className="w-24 min-w-[96px] p-3 align-middle text-slate-505 font-semibold border border-slate-100">{s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : "—"}</td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold text-slate-700">
                                  <span className="px-2.5 py-1 bg-slate-100/90 text-slate-700 rounded-lg text-[11px] font-bold">
                                    {getStandardGrade(s.grade)}
                                  </span>
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold">
                                  <span className="px-2.5 py-1 bg-teal-50 text-slate-800 rounded-lg text-[11px] font-bold">
                                    {s.resolvedAgeGroup || "—"}
                                  </span>
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle text-slate-700 font-extrabold bg-inherit border border-slate-100">{s.probationaryClass || "—"}</td>
                                <td className="w-36 min-w-[144px] p-3 align-middle text-slate-655 font-bold bg-inherit border border-slate-100">
                                  {s.probationaryTeacher ? (
                                    <div className="flex flex-col gap-1 items-start">
                                      <span className="font-extrabold text-slate-700">{s.probationaryTeacher}</span>
                                      <button
                                        onClick={() => openAssignModal(s)}
                                        className="inline-flex items-center justify-center gap-1 px-2 py-0.5 text-[9px] font-bold text-slate-800 hover:bg-[#48BFE3]/10 rounded transition-all w-fit cursor-pointer"
                                      >
                                        Phân công lại
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      onClick={() => openAssignModal(s)}
                                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 text-[10px] font-extrabold text-white bg-[#48BFE3] hover:bg-[#008F89] hover:scale-[1.02] rounded-xl transition-all shadow-xs w-fit border-none cursor-pointer"
                                    >
                                      Phân công
                                    </button>
                                  )}
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold">{resultBadge()}</td>
                                <td className="w-28 min-w-[112px] p-3 align-middle text-center bg-inherit font-semibold">
                                  {(() => {
                                    const status = s.probationaryBghStatus || "";
                                    if (status === "DAT") {
                                      return (
                                        <span className="inline-flex items-center justify-center bg-emerald-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold">
                                          ✓ Đạt
                                        </span>
                                      );
                                    }
                                    if (status === "KHONG_DAT") {
                                      return (
                                        <span className="inline-flex items-center justify-center bg-rose-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold">
                                          ✗ Không đạt
                                        </span>
                                      );
                                    }
                                    if (status === "Y_KIEN_KHAC") {
                                      return (
                                        <span className="inline-flex items-center justify-center bg-amber-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold">
                                          ★ Ý kiến khác
                                        </span>
                                      );
                                    }
                                    return (
                                      <span className="inline-flex items-center justify-center bg-slate-100 text-slate-400 rounded-full px-2.5 py-1 text-[10px] font-bold">
                                        Chưa duyệt
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle text-center bg-inherit font-semibold">
                                  <button
                                    onClick={() => openProbationary(s)}
                                    disabled={isExempt}
                                    className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold rounded-xl transition-all hover:scale-[1.02] ${
                                      isExempt 
                                        ? 'text-slate-400 bg-slate-100 cursor-not-allowed' 
                                        : 'text-slate-800 bg-teal-50 hover:bg-teal-100 cursor-pointer'
                                    }`}
                                  >
                                    <ClipboardList className="w-3.5 h-3.5" /> Xét duyệt
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationControl()}
                </>
              )}
              </div>
            </div>
          )}

          {/* Sub-tab: Xuất thư Chúc mừng */}
          {devTab === "xuatThuChucMung" && (
            <div className="space-y-6">
              
              {/* Premium Dashboard-style Filter Bar */}
              <div className="bg-white/90 p-4 rounded-2xl shadow-2xs border border-slate-200/80 grid grid-cols-1 md:grid-cols-5 gap-3 items-end mb-5 backdrop-blur-sm">
                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Calendar className="w-3.5 h-3.5 text-slate-800"/> Kỳ Khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cPeriodId} 
                      onChange={e => { setCPeriodId(e.target.value); setCBatchId(""); }} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none"
                    >
                      <option value="all">Tất cả các kỳ</option>
                      {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Layers className="w-3.5 h-3.5 text-slate-800"/> Đợt khảo sát
                  </label>
                  <div className="relative">
                    <select 
                      value={cBatchId} 
                      onChange={e => setCBatchId(e.target.value)} 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-3.5 pr-8 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs cursor-pointer appearance-none" 
                      disabled={!cPeriodId}
                    >
                      <option value="">Tất cả đợt</option>
                      {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-slate-400 group-hover:text-slate-800 transition-colors">
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M19 9l-7 7-7-7"></path></svg>
                    </div>
                  </div>
                </div>

                <div className="group relative w-full">
                  <label className="block text-[10px] font-black mb-2 text-[#008075] flex items-center gap-1.5 ml-1">
                    <Search className="w-3.5 h-3.5 text-slate-800"/> Tìm nhanh
                  </label>
                  <div className="relative">
                    <input 
                      value={cSearch} 
                      onChange={e => setCSearch(e.target.value)} 
                      placeholder="Tên hoặc mã bé..." 
                      className="w-full bg-[#FBFDFD] border border-slate-200 hover:border-[#48BFE3] focus:border-[#008075] focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl pl-9 pr-3.5 py-2 outline-none font-semibold text-slate-700 shadow-2xs transition-all text-xs" 
                    />
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>

                <div className="flex gap-2">
                  <button 
                    onClick={fetchStudentSummaries} 
                    className="h-9 px-4 text-xs font-black uppercase text-white bg-gradient-to-r from-[#48BFE3] to-teal-600 hover:from-[#009085] hover:to-teal-700 rounded-xl shadow-md shadow-teal-500/15 transition-all flex items-center justify-center gap-1.5 cursor-pointer border-none w-full"
                  >
                    <Search className="w-4 h-4" /> Tìm kiếm
                  </button>
                </div>
              </div>

              {/* Table Section */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200/90 overflow-hidden">
                {sumLoading ? (
                  <div className="flex flex-col items-center justify-center p-16 gap-3">
                    <Loader2 className="w-8 h-8 text-slate-800 animate-spin" />
                    <span className="text-slate-400 font-bold text-xs">Đang tải danh sách...</span>
                  </div>
                ) : studentSummaries.filter(s => {
                  const result = (s.admissionResult || "").toUpperCase();
                  return result.includes("MIỄN HỌC TRẢI NGHIỆM") || result.includes("MIỄN HỌC THỬ") || result.includes("MIEN_HOC_THU") || s.probationaryResult === "DAT";
                }).length === 0 ? (
                  <div className="text-center text-slate-400 font-extrabold text-xs p-12 bg-white rounded-3xl">
                    {cPeriodId ? "Không có học sinh nào được duyệt Miễn học trải nghiệm" : "Vui lòng chọn Kỳ và bấm Tìm"}
                  </div>
                ) : (
                  <>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-max text-left whitespace-nowrap border-collapse">
                      <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                        <tr className="text-white select-none text-[11px] font-semibold">
                          {xuatThuChucMungCols.map(col => (
                            <th key={col.id} className={`px-4 py-3 text-[10px] font-black text-[#9ECFCB] uppercase tracking-wider border-b border-[#0D3330]/20 ${col.width}`}>
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {paginatedStudents.map((s, idx) => {
                            const resultBadge = () => {
                              if (s.probationaryResult === "DAT") {
                                return (
                                  <span className="inline-flex items-center justify-center bg-emerald-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs">
                                    ✓ ĐẠT - SAU HỌC TRẢI NGHIỆM
                                  </span>
                                );
                              }
                              return (
                                <span className="inline-flex items-center justify-center bg-teal-50 text-slate-800 rounded-full px-2.5 py-1 text-[10px] font-extrabold shadow-xs">
                                  ✓ ĐẠT - MIỄN HỌC TRẢI NGHIỆM
                                </span>
                              );
                            };

                            return (
                              <tr key={s.id} className="hover:bg-[#EBF5F4]/40 even:bg-slate-50/40 transition-colors duration-150 text-xs font-semibold">
                                <td className="w-10 min-w-[40px] max-w-[40px] sticky left-0 z-10 p-3 align-middle text-center text-[10px] text-slate-400 bg-inherit border border-slate-100">{(currentPage - 1) * pageSize + idx + 1}</td>
                                <td className="w-20 min-w-[80px] p-3 align-middle bg-inherit border border-slate-100">
                                  <span className="font-mono font-bold text-slate-800 bg-teal-50/90 px-2 py-0.5 rounded-md text-[11px]">
                                    {s.studentCode}
                                  </span>
                                </td>
                                <td className="w-[200px] min-w-[200px] max-w-[200px] sticky left-10 z-10 shadow-[1px_0_0_0_#e2e8f0] whitespace-normal p-3 align-middle bg-inherit font-extrabold text-slate-800 border border-slate-100">{s.fullName}</td>
                                <td className="w-24 min-w-[96px] p-3 align-middle text-slate-505 font-semibold border border-slate-100">{s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : "—"}</td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold text-slate-700">
                                  <span className="px-2.5 py-1 bg-slate-100/90 text-slate-700 rounded-lg text-[11px] font-bold">
                                    {getStandardGrade(s.grade)}
                                  </span>
                                </td>
                                <td className="w-28 min-w-[112px] p-3 align-middle bg-inherit font-semibold">
                                  <span className="px-2.5 py-1 bg-teal-50 text-slate-800 rounded-lg text-[11px] font-bold">
                                    {s.resolvedAgeGroup || "—"}
                                  </span>
                                </td>
                                <td className="w-32 min-w-[128px] p-3 align-middle text-slate-655 font-bold bg-inherit border border-slate-100 whitespace-normal break-words">{s.admissionCampus || "—"}</td>
                                <td className="w-36 min-w-[144px] p-3 align-middle bg-inherit border border-slate-100">{resultBadge()}</td>
                                <td className="w-64 min-w-[256px] p-3 align-middle bg-inherit border border-slate-100">
                                  <div className="flex gap-2">
                                    <button
                                      onClick={() => { setSelectedReportStudent(s); setIsInvitation(false); setIsCommitment(false); setIsPrintModalOpen(true); }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold text-slate-800 bg-emerald-50 hover:bg-emerald-100 hover:scale-[1.02] rounded-xl transition-all shadow-xs w-fit cursor-pointer"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                                      Xuất thư Chúc mừng
                                    </button>
                                    <button
                                      onClick={() => { setSelectedReportStudent(s); setIsInvitation(false); setIsCommitment(true); setIsPrintModalOpen(true); }}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold text-slate-800 bg-amber-50 hover:bg-amber-100 hover:scale-[1.02] rounded-xl transition-all shadow-xs w-fit cursor-pointer"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                      Bản Cam kết
                                    </button>
                                    <button
                                      onClick={() => openEmailCongratsModal(s)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-extrabold text-slate-800 bg-teal-50 hover:bg-teal-50 hover:scale-[1.02] rounded-xl transition-all shadow-xs w-fit cursor-pointer"
                                    >
                                      <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"/></svg>
                                      Gửi Email
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  {renderPaginationControl()}
                </>
              )}
              </div>
            </div>
          )}
        </div>
      )}
      {/* Tab: Quản lý Tiêu chí & Lĩnh vực */}
                {tab === "devCriteria" && (
            <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-black text-slate-600 flex items-center gap-2"><Settings className="w-4 h-4 text-teal-400"/> Quản lý Tiêu chí &amp; Lĩnh vực Khảo sát</h2>
          </div>
              <div className="flex gap-2 p-1 bg-slate-100 rounded-none w-fit mb-2">
                <button
                  onClick={() => setDevType("INPUT")}
                  className={`px-4 py-2 rounded-none text-sm font-bold transition-all ${devType === "INPUT" ? "bg-white text-slate-800 shadow-none" : "text-slate-500 hover:text-slate-700"}`}
                >
                  Tiêu chí Khảo sát (Đầu vào)
                </button>
                <button
                  onClick={() => setDevType("PROBATION")}
                  className={`px-4 py-2 rounded-none text-sm font-bold transition-all ${devType === "PROBATION" ? "bg-white text-emerald-600 shadow-none" : "text-slate-500 hover:text-slate-700"}`}
                >
                  Tiêu chí Học trải nghiệm (Probation)
                </button>
              </div>
                            <div className="flex flex-wrap gap-1.5 bg-[#48BFE3]/5/50 p-1.5 rounded-none border border-slate-300 max-w-fit">
                {criteriaGrades.map(g => (
                  <button
                    key={g}
                    onClick={() => setAgeGroupFilter(g)}
                    className={`px-4 py-2 text-[11px] font-bold rounded-none transition-all ${ageGroupFilter === g ? "bg-white text-slate-800 shadow-none border border-slate-300" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    {g}
                  </button>
                ))}
              </div>

              {devType === "INPUT" && (() => {
                let gd1 = "";
                let gd2 = "";
                                switch (ageGroupFilter) {
                  case "18 đến 24 tháng":
                    gd1 = "Nhà trẻ 18-24 tháng & Nhà trẻ 24-36 tháng";
                    gd2 = "Nhà trẻ 18-24 tháng";
                    break;
                  case "24 đến 36 tháng":
                    gd1 = "Mẫu giáo bé";
                    gd2 = "Nhà trẻ 24-36 tháng";
                    break;
                  case "3 đến 4 tuổi":
                    gd1 = "Mẫu giáo nhỡ";
                    gd2 = "Mẫu giáo bé";
                    break;
                  case "4 đến 5 tuổi":
                    gd1 = "Mẫu giáo lớn";
                    gd2 = "Mẫu giáo nhỡ";
                    break;
                  case "5 đến 6 tuổi":
                    gd1 = "Không áp dụng";
                    gd2 = "Mẫu giáo lớn";
                    break;
                }
                if (!gd1) return null;

                const renderGradeTags = (gradesStr: string, isPhase1: boolean) => {
                  if (gradesStr === "Không áp dụng" || !gradesStr) {
                    return (
                      <span className="text-slate-400 italic text-xs font-bold mt-2.5 inline-block text-xs font-semibold">
                        Không sử dụng ở giai đoạn này
                      </span>
                    );
                  }
                  const items = gradesStr.split("&").map(x => x.trim());
                  const tagBg = isPhase1 
                    ? "bg-[#48BFE3]/5/60 text-teal-800 border-slate-300 hover:bg-teal-100/40" 
                    : "bg-teal-50/60 text-teal-800 border-teal-200 hover:bg-teal-100/40";
                  return (
                    <div className="flex flex-wrap gap-1.5 mt-2.5">
                      {items.map(item => (
                        <span key={item} className={`px-2.5 py-1 text-[11px] font-black rounded-none border ${tagBg} shadow-none transition-all select-none`}>
                          {item}
                        </span>
                      ))}
                    </div>
                  );
                };

                return (
                  <div className="bg-gradient-to-br from-teal-50/40 via-white to-emerald-600/20 border border-slate-300/60 rounded-3xl p-5 shadow-none max-w-4xl my-4 hover:shadow-none transition-all duration-300 relative overflow-hidden animate-fadeIn">
                    {/* Decorative backdrop blur glow */}
                    <div className="absolute right-0 top-0 w-32 h-32 blur-2xl pointer-events-none text-xs font-semibold" />
                    <div className="absolute left-1/3 bottom-0 w-24 h-24 blur-xl pointer-events-none text-xs font-semibold" />

                    {/* Header */}
                    <div className="flex items-center gap-3.5 pb-4 border-b border-slate-300">
                      <div className="w-10 h-10 rounded-none bg-gradient-to-tr from-teal-500 to-emerald-600 flex items-center justify-center text-white font-extrabold shadow-none shadow-teal-100 shrink-0">
                        <Calendar className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <h5 className="font-black text-slate-800 text-sm tracking-tight">Cấu hình Ánh xạ Form Khảo sát: Khối {ageGroupFilter}</h5>
                        <p className="text-[11px] text-slate-400 font-semibold mt-0.5">
                          Hệ thống sẽ tự động gán form này cho các khối dưới đây căn cứ trên mốc thời gian thực tế:
                        </p>
                      </div>
                    </div>

                    {/* Distribution Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                      {/* Giai đoạn 1 */}
                      <div className="bg-[#48BFE3]/5/20 border border-slate-300/40 rounded-none p-4 flex flex-col justify-between hover:border-slate-300/60 transition-all">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="bg-[#48BFE3]/10 text-slate-800 px-2.5 py-0.5 rounded-none text-[11px] font-extrabold">
                              Giai đoạn 1
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">Từ 01/06 đến 31/12</span>
                          </div>
                          <div className="mt-1">
                            {renderGradeTags(gd1, true)}
                          </div>
                        </div>
                      </div>

                      {/* Giai đoạn 2 */}
                      <div className="p-4 flex flex-col justify-between hover:border-teal-200/60 transition-all text-xs font-semibold">
                        <div>
                          <div className="flex items-center justify-between">
                            <span className="text-teal-800 text-[11px] font-extrabold text-xs font-semibold">
                              Giai đoạn 2
                            </span>
                            <span className="text-[10px] text-slate-400 font-semibold">Từ 01/01 đến 31/05</span>
                          </div>
                          <div className="mt-1">
                            {renderGradeTags(gd2, false)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {devLoading ? <Spin /> : (
                <div className="space-y-3">
                  {devAreas.map(area => (
                    <div key={area.id} className="bg-white rounded-none border border-slate-300 shadow-none overflow-hidden">
                      <div
                        className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-[#48BFE3]/5/20 transition-all"
                        onClick={() => setExpAreaId(expAreaId === area.id ? null : area.id)}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="w-3.5 h-3.5 rounded-full"
                            style={{ backgroundColor: area.color || "#6366f1" }}
                          />
                          <div>
                            <h4 className="font-black text-slate-800 text-base">{area.name}</h4>
                            {area.description && <p className="text-xs text-slate-400 font-medium mt-0.5">{area.description}</p>}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={e => { e.stopPropagation(); openAddCriteria(area.id); }}
                            className="flex items-center gap-1.5 text-[10px] font-black text-slate-800 hover:bg-emerald-500 hover:text-white transition-all text-xs font-semibold"
                          >
                            <Plus className="w-3 h-3" /> Thêm tiêu chí
                          </button>
                          <span className="text-slate-300 ml-1">
                            {expAreaId === area.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                          </span>
                        </div>
                      </div>
                      {expAreaId === area.id && (
                        <div className="border-t border-slate-300 p-4 bg-[#48BFE3]/5/10">
                          {(!area.criteria || area.criteria.length === 0) ? (
                            <div className="text-center py-6 text-slate-400 font-bold text-xs bg-white rounded-none border border-dashed border-slate-300">
                              Chưa có tiêu chí nào cho nhóm tuổi này
                            </div>
                          ) : (
                            <div className="overflow-x-auto bg-white border border-slate-300 rounded-none shadow-none">
                              <table className="w-full text-left border-collapse">
                                <thead className="bg-[#003B3A] border-b text-white border-[#003B3A]">
                                  <tr className="text-[11px] font-semibold whitespace-nowrap">
                                    {["STT", "Mã", "Tên Tiêu Chí", "Nhóm tuổi", "Thao tác"].map(h => (
                                      <th key={h} className="p-2 text-[10px] border border-white/15 font-semibold">{h}</th>
                                    ))}
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-teal-50">
                                  {area.criteria.map((crit, idx) => (
                                    <tr key={crit.id} className="hover:bg-[#48BFE3]/5/30 transition-colors">
                                      <td className="p-2 text-slate-400 text-xs border border-slate-200">{idx + 1}</td>
                                      <td className="p-2 font-mono text-xs font-bold text-slate-800 border border-slate-200">{crit.code}</td>
                                      <td className="p-2 text-sm font-semibold text-slate-700 max-w-[400px] break-words whitespace-normal border border-slate-200">{crit.name}</td>
                                      <td className="p-2 border border-slate-200"><span className="text-[10px] font-black text-slate-800 bg-[#48BFE3]/5 px-2 py-0.5 rounded-none ">{crit.ageGroup}</span></td>
                                      <td className="p-2 text-right border border-slate-200">
                                        <div className="flex gap-1">
                                          <button
                                            onClick={() => openEditCriteria(crit)}
                                            className="p-1.5 text-slate-300 hover:text-slate-800 hover:bg-[#48BFE3]/5 rounded-none"
                                          >
                                            <Edit2 className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            onClick={() => setConfirm({ msg: `Xóa tiêu chí "${crit.name}"?`, fn: () => doDeleteCriteria(crit.id) })}
                                            className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 text-xs font-semibold"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </div>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

      {/* Tab: Reports */}
      {tab === "reports" && (
        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="bg-white rounded-none border border-slate-300 shadow-none p-4 flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label className="text-xs font-black text-slate-500">Kỳ KS:</label>
              <select value={rptPeriodId} onChange={e => { setRptPeriodId(e.target.value); setCPeriodId(e.target.value); setRptBatchId("all"); }} className="border border-slate-300 rounded-none p-2 text-sm outline-none focus:ring-2 focus:ring-teal-300 min-w-[160px]">
                <option value="all">Tất cả các kỳ</option>
                {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-black text-slate-500">Đợt:</label>
              <select value={rptBatchId} onChange={e => setRptBatchId(e.target.value)} className="border border-slate-300 rounded-none p-2 text-sm outline-none focus:ring-2 focus:ring-teal-300 min-w-[140px]" disabled={!rptPeriodId}>
                <option value="all">Tất cả đợt</option>
                {periods.find(p => p.id === rptPeriodId)?.batches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            {rptBatchId !== "all" && (
              <button
                onClick={handleSendBatchApprovalEmail}
                disabled={sendingBatchEmail}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-800 hover:bg-teal-100 transition-all disabled:opacity-50 cursor-pointer text-xs font-semibold"
              >
                {sendingBatchEmail ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                Thông báo GĐCS xét duyệt đợt
              </button>
            )}
            <button onClick={() => { setCPeriodId(rptPeriodId); fetchChildren(); }} className="flex items-center gap-1.5 text-sm font-bold text-slate-800 hover:bg-teal-100 text-xs font-semibold"><RefreshCw className="w-4 h-4" /> Cập nhật</button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[{ label: "Tổng trẻ KS", value: rptStats.total, color: "from-teal-600 to-teal-500", icon: Baby }, { label: "Đạt yêu cầu", value: rptStats.passed, color: "from-emerald-500 to-teal-400", icon: CheckCircle }, { label: "Chưa duyệt", value: rptStats.pending, color: "from-amber-500 to-amber-600", icon: AlertCircle }, { label: "Không đạt", value: rptStats.failed, color: "from-rose-500 to-red-400", icon: X }].map((stat, i) => (
              <div key={i} className={`bg-gradient-to-br ${stat.color} rounded-none p-5 text-white shadow-none relative overflow-hidden`}>
                <div className="absolute top-3 right-3 opacity-20"><stat.icon className="w-10 h-10" /></div>
                <p className="text-[10px] font-black opacity-80 mb-2">{stat.label}</p>
                <p className="text-3xl font-black">{stat.value}</p>
              </div>
            ))}
          </div>

          <div className="bg-white rounded-none border border-slate-300 shadow-none p-6">
            <h3 className="font-black text-slate-800 text-sm mb-5 flex items-center gap-2"><Heart className="w-4 h-4 text-teal-400"/> Phân bố theo Nhóm tuổi</h3>
            {rptStats.total === 0 ? <p className="text-center text-slate-400 font-bold text-xs py-6">Chưa có dữ liệu</p> : (
              <div className="space-y-4">
                {rptStats.gradeStats.map(g => {
                  const pct = rptStats.total > 0 ? Math.round((g.count / rptStats.total) * 100) : 0;
                  return (
                    <div key={g.grade} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm"><span className="font-bold text-slate-700">{g.grade}</span><span className="font-black text-slate-800">{g.count} trẻ ({pct}%)</span></div>
                      <div className="w-full bg-[#48BFE3]/5 h-3 rounded-none overflow-hidden border border-slate-200"><div className="h-full bg-[#48BFE3] transition-all duration-700" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab: Report Config */}
      {tab === "report_config" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
          {/* Left: Settings Panel */}
          <div className="lg:col-span-5 bg-white border border-slate-300 shadow-none rounded-3xl p-8 space-y-6">
            <div className="flex items-center gap-3 border-b pb-4 mb-2">
              <div className="w-10 h-10 bg-[#48BFE3]/5 text-slate-800 rounded-none flex items-center justify-center">
                <Settings className="w-5 h-5"/>
              </div>
              <div>
                <h3 className="text-base font-black text-slate-800">Cấu hình Báo cáo Mầm non</h3>
                <p className="text-xs font-bold text-slate-400 mt-0.5">Thiết lập Logo, Chữ ký, Nội dung theo Cơ sở</p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-400 mb-1.5 ml-1">Chọn cơ sở áp dụng</label>
              <select value={rcCampusId} onChange={e => setRcCampusId(e.target.value)} className={inp}>
                <option value="">-- Chọn Cơ sở --</option>
                {campuses.map(c => (
                  <option key={c.id} value={c.id}>{getCampusFullName(c.campusName || c.campusCode || "")}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-400 mb-1.5 ml-1">Loại báo cáo</label>
              <select value={rcReportType} onChange={e => setRcReportType(e.target.value)} className={inp}>
                <option value="thu_moi">Thư mời</option>
                <option value="thu_chuc_mung">Thư chúc mừng</option>
                <option value="cam_ket_hoc_tap">Cam kết học tập</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-400 mb-1.5 ml-1">Tiêu đề văn bản</label>
              <input value={rcTitle} onChange={e => setRcTitle(e.target.value)} placeholder="Nhập tiêu đề..." className={inp} />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5 ml-1">
                <label className="block text-[11px] font-black text-slate-400">Nội dung (Mẫu)</label>
                <button
                  type="button"
                  onClick={() => {
                    const defaultText = rcReportType === "thu_moi" ? defaultPreschoolInvitation : rcReportType === "cam_ket_hoc_tap" ? defaultPreschoolCommitment : defaultPreschoolCongratulations;
                    setRcContent(defaultText);
                    notify("Đã tải mẫu nội dung mặc định!", "ok");
                  }}
                  className="text-[10px] font-extrabold text-slate-800 hover:text-slate-800 hover:bg-teal-100 transition-all text-xs font-semibold"
                >
                  Khôi phục mẫu mặc định
                </button>
              </div>
              <textarea
                value={rcContent}
                onChange={e => setRcContent(e.target.value)}
                rows={7}
                placeholder="Nhập nội dung mẫu thư... Dùng {{fullName}}, {{grade}}, {{admissionCampus}}, {{academicYear}}"
                className={`${inp} py-3 font-normal resize-none text-xs leading-relaxed font-sans`}
              />
              <p className="text-[10px] text-slate-400 mt-1 font-semibold">
                Từ khóa tự điền: <span className="text-slate-800 font-bold">{"{{fullName}}"}</span>, <span className="text-slate-800 font-bold">{"{{grade}}"}</span>, <span className="text-slate-800 font-bold">{"{{admissionCampus}}"}</span>, <span className="text-slate-800 font-bold">{"{{academicYear}}"}</span>, <span className="text-slate-800 font-bold">{"{{surveyFormType}}"}</span>
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-black text-slate-400 mb-1.5 ml-1">Họ tên Giám đốc Điều hành</label>
              <input value={rcDirectorName} onChange={e => setRcDirectorName(e.target.value)} placeholder="Nhập họ tên Giám đốc Điều hành..." className={inp} />
            </div>

            <div className="space-y-4 pt-2">
              {/* Logo Upload */}
              <div className="space-y-2">
                <label className="block text-[11px] font-black text-slate-400 ml-1">Upload Logo Trường</label>
                <div className="flex items-center gap-4">
                  {rcLogo ? (
                    <div className="relative w-16 h-16 rounded-none border border-slate-300 bg-white p-1 flex items-center justify-center">
                      <img crossOrigin={rcLogo?.startsWith("data:") ? undefined : "anonymous"} src={rcLogo} alt="Logo" className="max-w-full max-h-full object-contain rounded-none" />
                      <button onClick={() => setRcLogo("")} className="absolute -top-1.5 -right-1.5 w-5 h-5 text-white flex items-center justify-center shadow-none text-xs font-semibold"><X className="w-3 h-3"/></button>
                    </div>
                  ) : (
                    <label className="w-16 h-16 rounded-none border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 cursor-pointer hover:border-teal-400 hover:text-slate-800 transition-all">
                      <Upload className="w-5 h-5"/>
                      <input type="file" accept="image/*" className="hidden" onChange={handleRcLogoUpload} />
                    </label>
                  )}
                  <div className="text-xs">
                    <p className="font-bold text-slate-600">Logo chính của trường</p>
                    <p className="text-slate-400">Định dạng JPG, PNG. Tối đa 2MB.</p>
                  </div>
                </div>
              </div>

              {/* Signature Upload */}
              <div className="space-y-2">
                <label className="block text-[11px] font-black text-slate-400 ml-1">Upload Chữ ký Giám đốc Điều hành</label>
                <div className="flex items-center gap-4">
                  {rcSignature ? (
                    <div className="relative w-16 h-16 rounded-none border border-slate-300 bg-white p-1 flex items-center justify-center">
                      <img crossOrigin={rcSignature?.startsWith("data:") ? undefined : "anonymous"} src={rcSignature} alt="Chữ ký" className="max-w-full max-h-full object-contain rounded-none" />
                      <button onClick={() => setRcSignature("")} className="absolute -top-1.5 -right-1.5 w-5 h-5 text-white flex items-center justify-center shadow-none text-xs font-semibold"><X className="w-3 h-3"/></button>
                    </div>
                  ) : (
                    <label className="w-16 h-16 rounded-none border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 cursor-pointer hover:border-teal-400 hover:text-slate-800 transition-all">
                      <Upload className="w-5 h-5"/>
                      <input type="file" accept="image/*" className="hidden" onChange={handleRcSignatureUpload} />
                    </label>
                  )}
                  <div className="text-xs">
                    <p className="font-bold text-slate-600">Chữ ký cá nhân (nền trong suốt)</p>
                    <p className="text-slate-400">Định dạng PNG khuyên dùng.</p>
                  </div>
                </div>
              </div>

              {/* Background Upload */}
              <div className="space-y-2">
                <label className="block text-[11px] font-black text-slate-400 ml-1">Upload Hình nền / Watermark</label>
                <div className="flex items-center gap-4">
                  {rcBackground ? (
                    <div className="relative w-16 h-16 rounded-none border border-slate-300 bg-white p-1 flex items-center justify-center">
                      <img crossOrigin={rcBackground?.startsWith("data:") ? undefined : "anonymous"} src={rcBackground} alt="Hình nền" className="max-w-full max-h-full object-contain rounded-none" />
                      <button onClick={() => setRcBackground("")} className="absolute -top-1.5 -right-1.5 w-5 h-5 text-white flex items-center justify-center shadow-none text-xs font-semibold"><X className="w-3 h-3"/></button>
                    </div>
                  ) : (
                    <label className="w-16 h-16 rounded-none border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 cursor-pointer hover:border-teal-400 hover:text-slate-800 transition-all">
                      <Upload className="w-5 h-5"/>
                      <input type="file" accept="image/*" className="hidden" onChange={handleRcBackgroundUpload} />
                    </label>
                  )}
                  <div className="text-xs">
                    <p className="font-bold text-slate-600">Hình nền / Watermark cho văn bản</p>
                    <p className="text-slate-400">Tự động hiển thị mờ làm nền.</p>
                  </div>
                </div>
              </div>

              {/* Footer Upload */}
              <div className="space-y-2">
                <label className="block text-[11px] font-black text-slate-400 ml-1">Upload Hình Footer Văn bản</label>
                <div className="flex items-center gap-4">
                  {rcFooter ? (
                    <div className="relative w-16 h-16 rounded-none border border-slate-300 bg-white p-1 flex items-center justify-center">
                      <img crossOrigin={rcFooter?.startsWith("data:") ? undefined : "anonymous"} src={rcFooter} alt="Footer" className="max-w-full max-h-full object-contain rounded-none" />
                      <button onClick={() => setRcFooter("")} className="absolute -top-1.5 -right-1.5 w-5 h-5 text-white flex items-center justify-center shadow-none text-xs font-semibold"><X className="w-3 h-3"/></button>
                    </div>
                  ) : (
                    <label className="w-16 h-16 rounded-none border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 cursor-pointer hover:border-teal-400 hover:text-slate-800 transition-all">
                      <Upload className="w-5 h-5"/>
                      <input type="file" accept="image/*" className="hidden" onChange={handleRcFooterUpload} />
                    </label>
                  )}
                  <div className="text-xs">
                    <p className="font-bold text-slate-600">Hình Footer (Banner địa chỉ)</p>
                    <p className="text-slate-400">Thay thế dải địa chỉ chữ mặc định.</p>
                  </div>
                </div>
              </div>
            </div>

            <button onClick={savePreschoolReportConfig} className="w-full py-4 bg-[#48BFE3] hover:bg-[#48BFE3]-700 text-white font-black text-xs rounded-none shadow-none shadow-teal-100 transition-all flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Lưu cấu hình
            </button>
          </div>

          {/* Right: Live Preview */}
          <div className="lg:col-span-7 shadow-inner p-8 flex flex-col min-h-[500px] text-xs font-semibold">
            <span className="text-[10px] font-black text-slate-800 mb-5">Xem trước mẫu thiết kế thực tế</span>
            <div className="bg-white rounded-none border border-slate-300 p-8 shadow-none flex flex-col w-full aspect-[210/297] relative overflow-hidden">
              {/* Background Watermark */}
              {rcBackground && (
                <img 
                  crossOrigin={(rcBackground || "").startsWith("data:") ? undefined : "anonymous"} 
                  src={rcBackground} 
                  alt="Watermark" 
                  className="absolute pointer-events-none select-none" 
                  style={{ 
                    display: "block", 
                    position: "absolute", 
                    top: "10%", 
                    left: "10%", 
                    width: "80%", 
                    height: "80%", 
                    objectFit: "contain", 
                    opacity: 0.45, 
                    zIndex: 0, 
                    pointerEvents: "none" 
                  }} 
                />
              )}

              {/* Content */}
              <div className="relative z-10 flex flex-col h-full">
                {/* Header */}
                <div className="border-b border-slate-300 pb-2 mb-3">
                  {rcLogo ? (
                    <img crossOrigin={rcLogo?.startsWith("data:") ? undefined : "anonymous"} src={rcLogo} alt="Logo" className="h-8 object-contain mb-1" />
                  ) : (
                    <span className="text-[11px] font-black tracking-tight text-slate-800">SKY-LINE</span>
                  )}
                  <p className="font-extrabold text-[11px] text-slate-800">TRƯỜNG MẦM NON SKY-LINE</p>
                </div>

                {/* Title */}
                <div className="text-center mb-3">
                  <h2 className="text-[11px] font-black text-slate-800">{rcTitle || (rcReportType ==="thu_moi"?"THƯ MỜI": rcReportType ==="cam_ket_hoc_tap"?"BẢN CAM KẾT HỌC TẬP":"THƯ CHÚC MỪNG")}</h2>
                </div>

                {/* Greeting */}
                <p className="text-[9px] italic mb-2 text-slate-700 font-bold">
                  {rcReportType === "thu_moi" ? <>Kính gửi Quý Phụ huynh và bé <strong>Nguyễn Minh An</strong>,</> : <>Thân gửi bé <strong>Nguyễn Minh An</strong>,</>}
                </p>

                {/* Content */}
                <div className="flex-1 space-y-1.5 text-[9px] leading-relaxed text-slate-600 text-justify overflow-hidden font-serif">
                  {renderPreschoolTemplate(
                    rcContent || (rcReportType === "thu_moi" ? defaultPreschoolInvitation : rcReportType === "cam_ket_hoc_tap" ? defaultPreschoolCommitment : defaultPreschoolCongratulations),
                    {
                      fullName: "Nguyễn Minh An",
                      grade: "18 đến 24 tháng",
                      surveyFormType: "Chất lượng cao",
                      admissionCampus: "Cơ sở Global",
                      academicYear: "2025-2026",
                      hocKy: "1",
                      signatureName: rcDirectorName || "Trần Thị Thanh"
                    }
                  ).split('\n').filter(Boolean).slice(0, 10).map((para, idx) => {
                    const isList = /^\s*[\d•\-*]+/.test(para);
                    return (
                      <p key={idx} className={isList ? "pl-4 font-semibold text-slate-700" : ""} style={isList ? {} : { textIndent: "1cm" }}>{para}</p>
                    );
                  })}
                </div>

                {/* Signature */}
                {rcReportType === "cam_ket_hoc_tap" ? (
                  <div className="grid grid-cols-2 gap-4 pt-3 text-center">
                    <div className="space-y-1">
                      <p className="text-[7px] font-bold text-slate-500">ĐẠI DIỆN GIA ĐÌNH</p>
                      <div className="h-10 flex items-end justify-center">
                        <span className="text-[7px] text-slate-300 italic">Ký tên</span>
                      </div>
                    </div>
                    <div className="space-y-1 min-w-[70px]">
                      <p className="text-[7px] font-bold text-slate-500">TM. HỘI ĐỒNG TUYỂN SINH</p>
                      <div className="h-10 flex items-center justify-center">
                        {rcSignature ? (
                          <img crossOrigin={rcSignature?.startsWith("data:") ? undefined : "anonymous"} src={rcSignature} alt="Chữ ký" className="max-h-full object-contain" />
                        ) : (
                          <div className="text-[7px] text-slate-300 italic">Chưa upload</div>
                        )}
                      </div>
                      <p className="text-[9px] font-black text-slate-700">{rcDirectorName || "-- Họ tên --"}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-end pt-3">
                    <div className="text-center space-y-1 min-w-[140px]">
                      <p className="text-[7px] font-bold text-slate-500">TM. HỘI ĐỒNG TUYỂN SINH</p>
                      <p className="text-[6px] text-slate-400">GIÁM ĐỐC ĐIỀU HÀNH{rcCampusTitleSuffix ? " SKY-LINE " + rcCampusTitleSuffix : ""}</p>
                      <div className="h-10 flex items-center justify-center">
                        {rcSignature ? (
                          <img crossOrigin={rcSignature?.startsWith("data:") ? undefined : "anonymous"} src={rcSignature} alt="Chữ ký" className="max-h-full object-contain" />
                        ) : (
                          <div className="text-[7px] text-slate-300 italic">Chưa upload chữ ký</div>
                        )}
                      </div>
                      <p className="text-[9px] font-black text-slate-700">{rcDirectorName || "-- Họ tên --"}</p>
                    </div>
                  </div>
                )}

                {/* Footer */}
                {rcFooter ? (
                  <div className="pt-2 mt-2 border-t border-slate-300">
                    <img crossOrigin={rcFooter?.startsWith("data:") ? undefined : "anonymous"} src={rcFooter} alt="Footer" className="w-full h-auto" />
                  </div>
                ) : (
                  <div className="border-t border-teal-500/30 pt-2 mt-2 text-[6px] text-slate-400">
                    <p className="text-center text-slate-800 font-bold">www.skylineschool.edu.vn • Hotline: (+84.236) 378 7777</p>
                  </div>
                )}
              </div>
            </div>

            {/* Info note */}
            <div className="mt-4 bg-[#48BFE3]/5 border border-slate-300 rounded-none p-3">
              <p className="text-[11px] font-bold text-slate-800">💡 Lưu ý:</p>
              <p className="text-[10px] text-slate-800 mt-1">Cấu hình sẽ tự động được áp dụng khi xuất thư cho trẻ thuộc cơ sở <strong>{getCampusFullName(campuses.find(c => c.id === rcCampusId)?.campusName || "")}</strong>. Mỗi cơ sở có thể có cấu hình riêng.</p>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Period */}
      <Modal open={pModal} onClose={() => setPModal(false)} title={editP ?"Sửa Kỳ":"Tạo Kỳ mới"} footer={<><button onClick={() => setPModal(false)} className="flex-1 text-xs font-black text-slate-400 hover:text-slate-600">Hủy</button><button onClick={savePeriod} className="flex-1 py-3.5 bg-[#48BFE3] text-white rounded-none text-xs font-black shadow-none shadow-teal-100">{editB ?"Cập nhật đợt":"Tạo đợt"}</button></>}>
        <div className="space-y-4">
          <Field label="Mã Kỳ" required>
            <input
              value={pForm.code}
              onChange={(e) => {
                const codeVal = e.target.value;
                setPForm(prev => {
                  const nextState = { ...prev, code: codeVal };
                  if (!editP) {
                    const typeLabel = nextState.surveyType === "OPEN_DAY" ? "Khảo sát Open Day" : "Khảo sát lẻ cơ sở";
                    let formattedDate = "";
                    if (nextState.startDate) {
                      const parts = nextState.startDate.split('-');
                      if (parts.length === 3) formattedDate = ` - ${parts[2]}/${parts[1]}/${parts[0]}`;
                    }
                    nextState.name = `${typeLabel} - ${codeVal}${formattedDate}`;
                  }
                  return nextState;
                });
              }}
              disabled={!!editP}
              className={inp}
              placeholder="VD: MN-HK1-2026"
            />
          </Field>
          <Field label="Tên Kỳ" required><input value={pForm.name} onChange={e => setPForm({...pForm, name: e.target.value})} className={inp} placeholder="VD: KS đầu vào Mầm non 2026" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Ngày bắt đầu">
              <DateInput
                value={pForm.startDate}
                onChange={(e) => {
                  const dateVal = e.target.value;
                  setPForm(prev => {
                    const nextState = { ...prev, startDate: dateVal };
                    if (!editP) {
                      const typeLabel = nextState.surveyType === "OPEN_DAY" ? "Khảo sát Open Day" : "Khảo sát lẻ cơ sở";
                      let formattedDate = "";
                      if (dateVal) {
                        const parts = dateVal.split('-');
                        if (parts.length === 3) formattedDate = ` - ${parts[2]}/${parts[1]}/${parts[0]}`;
                      }
                      nextState.name = `${typeLabel} - ${nextState.code || ""}${formattedDate}`;
                    }
                    return nextState;
                  });
                }}
                className={inp}
              />
            </Field><Field label="Ngày kết thúc"><DateInput value={pForm.endDate} onChange={e => setPForm({...pForm, endDate: e.target.value})} className={inp} /></Field></div>
          <Field label="Trạng thái"><select value={pForm.status} onChange={e => setPForm({...pForm, status: e.target.value})} className={inp}><option value="ACTIVE">Đang mở</option><option value="INACTIVE">Đã đóng</option><option value="LOCKED">Đã khóa</option></select></Field>
          <Field label="Dạng khảo sát">
            <select
              value={pForm.surveyType}
              onChange={async (e) => {
                const val = e.target.value;
                setPForm(prev => {
                  const nextState = { ...prev, surveyType: val };
                  if (!editP) {
                    const typeLabel = val === "OPEN_DAY" ? "Khảo sát Open Day" : "Khảo sát lẻ cơ sở";
                    let formattedDate = "";
                    if (nextState.startDate) {
                      const parts = nextState.startDate.split('-');
                      if (parts.length === 3) formattedDate = ` - ${parts[2]}/${parts[1]}/${parts[0]}`;
                    }
                    nextState.name = `${typeLabel} - ${nextState.code || ""}${formattedDate}`;
                  }
                  return nextState;
                });
                if (!editP) {
                  try {
                    const r = await fetch(`/api/preschool-input-assessments?get_next_code=true&surveyType=${val}`);
                    if (r.ok) {
                      const res = await r.json();
                      if (res.nextCode) {
                        setPForm(prev => {
                          const nextState = { ...prev, surveyType: val, code: res.nextCode };
                          const typeLabel = val === "OPEN_DAY" ? "Khảo sát Open Day" : "Khảo sát lẻ cơ sở";
                          let formattedDate = "";
                          if (nextState.startDate) {
                            const parts = nextState.startDate.split('-');
                            if (parts.length === 3) formattedDate = ` - ${parts[2]}/${parts[1]}/${parts[0]}`;
                          }
                          nextState.name = `${typeLabel} - ${res.nextCode}${formattedDate}`;
                          return nextState;
                        });
                      }
                    }
                  } catch (err) {
                    console.error("Error fetching next period code:", err);
                  }
                }
              }}
              className={inp}
            >
              <option value="KHAO_SAT_LE">Khảo sát lẻ cơ sở</option>
              <option value="OPEN_DAY">Khảo sát Open Day</option>
            </select>
          </Field>
          <Field label="Mô tả"><textarea value={pForm.description} onChange={e => setPForm({...pForm, description: e.target.value})} className={inp + " resize-none"} rows={2} /></Field>
        </div>
      </Modal>

      {/* Modal: Batch */}
      <Modal open={bModal} onClose={() => setBModal(false)} title={editB ?"Sửa Đợt":"Thêm Đợt mới"} footer={<><button onClick={() => setBModal(false)} className="flex-1 text-xs font-black text-slate-400 hover:text-slate-600">Hủy</button><button onClick={saveBatch} className="flex-1 py-3.5 bg-[#48BFE3] text-white rounded-none text-xs font-black shadow-none shadow-teal-100">Lưu</button></>}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Số đợt">
              <input
                type="number"
                min={1}
                value={bForm.batchNumber}
                onChange={(e) => {
                  const numVal = e.target.value;
                  setBForm(prev => {
                    const nextState = { ...prev, batchNumber: numVal };
                    if (!editB) {
                      const campus = campuses.find(c => c.id === nextState.campusId);
                      const campusName = campus ? campus.campusName : "Tất cả";
                      let formattedDate = "";
                      if (nextState.startDate) {
                        const parts = nextState.startDate.split('-');
                        if (parts.length === 3) formattedDate = `_${parts[2]}/${parts[1]}/${parts[0]}`;
                      }
                      nextState.name = `KSĐV_${campusName} _ Đợt ${numVal || "1"}${formattedDate}`;
                    }
                    return nextState;
                  });
                }}
                className={inp}
              />
            </Field>
                        <Field label="Tên Đợt KS" required>
              <input
                value={bForm.name}
                onChange={e => setBForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Nhập tên đợt khảo sát (Vd: KSĐV, Học trải nghiệm...)"
                className={inp}
              />
            </Field>
            <Field label="Tên đợt (Tự động theo cấu trúc)" required>
              <input
                 value={(() => {
                   const campus = campuses.find(c => c.id === bForm.campusId);
                   const campusName = campus ? (campus.campusCode || campus.campusName) : "Chưa chọn cơ sở";
                   const period = periods.find(p => p.id === targetPeriodId);
                   const periodName = period ? period.name : "Tên đợt";
                   let periodCode = period ? (period.code || period.name) : "Kỳ khảo sát";
                   if (periodName.toLowerCase().normalize("NFC").includes("khảo sát lẻ") || periodName.toLowerCase().normalize("NFC").includes("khảo sát le")) {
                     periodCode = "KSL";
                   }
                   const endStr = bForm.endDate ? bForm.endDate.split('-').reverse().join('/') : "__/__/____";
                   return `${campusName} _ ${periodCode} _ Đợt ${bForm.batchNumber || "1"} _ ${bForm.name || "Tên Đợt KS"} _ ${endStr}`;
                 })()}
                 disabled
                 className={`${inp} bg-slate-100 cursor-not-allowed`}
               />
              <div className="mt-1.5 p-3 text-xs font-semibold">
                <p className="text-[10px] font-black text-slate-800 mb-1">Hiển thị khoa học & Xét duyệt:</p>
                <p className="text-xs font-bold text-slate-800 truncate">
                   {(() => {
                     const campus = campuses.find(c => c.id === bForm.campusId);
                     const campusName = campus ? (campus.campusCode || campus.campusName) : "Chưa chọn cơ sở";
                     const period = periods.find(p => p.id === targetPeriodId);
                     const periodName = period ? period.name : "Tên đợt";
                     let periodCode = period ? (period.code || period.name) : "Kỳ khảo sát";
                     if (periodName.toLowerCase().normalize("NFC").includes("khảo sát lẻ") || periodName.toLowerCase().normalize("NFC").includes("khảo sát le")) {
                       periodCode = "KSL";
                     }
                     const endStr = bForm.endDate ? bForm.endDate.split('-').reverse().join('/') : "__/__/____";
                     return `${campusName} _ ${periodCode} _ Đợt ${bForm.batchNumber || "1"} _ ${bForm.name || "Tên Đợt KS"} _ ${endStr}`;
                   })()}
                 </p>
              </div>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Ngày bắt đầu" required>
              <DateInput
                value={bForm.startDate}
                onChange={(e) => {
                  const dateVal = e.target.value;
                  setBForm(prev => {
                    const nextState = { ...prev, startDate: dateVal };
                    if (!editB) {
                      const campus = campuses.find(c => c.id === nextState.campusId);
                      const campusName = campus ? campus.campusName : "Tất cả";
                      let formattedDate = "";
                      if (dateVal) {
                        const parts = dateVal.split('-');
                        if (parts.length === 3) formattedDate = `_${parts[2]}/${parts[1]}/${parts[0]}`;
                      }
                      nextState.name = `KSĐV_${campusName} _ Đợt ${nextState.batchNumber || "1"}${formattedDate}`;
                    }
                    return nextState;
                  });
                }}
                className={inp}
              />
            </Field>
            <Field label="Ngày kết thúc" required>
              <DateInput
                value={bForm.endDate}
                onChange={e => setBForm({...bForm, endDate: e.target.value})}
                className={inp}
              />
            </Field>
          </div>
          <Field label="Cơ sở">
            <select
              value={bForm.campusId}
              onChange={(e) => {
                const campVal = e.target.value;
                setBForm(prev => {
                  const nextState = { ...prev, campusId: campVal };
                  if (!editB) {
                    const campus = campuses.find(c => c.id === campVal);
                    const campusName = campus ? campus.campusName : "Tất cả";
                    let formattedDate = "";
                    if (nextState.startDate) {
                      const parts = nextState.startDate.split('-');
                      if (parts.length === 3) formattedDate = `_${parts[2]}/${parts[1]}/${parts[0]}`;
                    }
                    nextState.name = `KSĐV_${campusName} _ Đợt ${nextState.batchNumber || "1"}${formattedDate}`;
                  }
                  return nextState;
                });
              }}
              className={inp}
            >
              <option value="">-- Tất cả cơ sở --</option>
              {filteredCampuses.map(c => <option key={c.id} value={c.id}>{c.campusName}</option>)}
            </select>
          </Field>
          <Field label="Người phụ trách"><select value={bForm.assignedUserId} onChange={e => setBForm({...bForm, assignedUserId: e.target.value})} className={inp}><option value="">-- Chưa gán --</option>{giaoVuCSUsers.map((u: any) => <option key={u.id} value={u.id}>{u.fullName}</option>)}</select></Field>
          <Field label="Trạng thái"><select value={bForm.status} onChange={e => setBForm({...bForm, status: e.target.value})} className={inp}><option value="ACTIVE">Đang mở</option><option value="INACTIVE">Đóng</option><option value="LOCKED">Khóa</option></select></Field>
        </div>
      </Modal>

      {/* Modal: Child */}
      <Modal open={cModal} onClose={() => setCModal(false)} title={editC ?"Sửa thông tin Bé":"Thêm Bé Mầm non"} size="lg"footer={<><button onClick={() => setCModal(false)} className="flex-1 text-xs font-black text-slate-400">Đóng</button><button onClick={saveChild} className="flex-1 py-3.5 bg-[#48BFE3] text-white rounded-none text-xs font-black shadow-none shadow-teal-100">Lưu</button></>}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Mã bé" required><input value={cForm.studentCode} onChange={e => setCForm({...cForm, studentCode: e.target.value})} disabled={!!editC} className={inp + (editC ? " bg-[#48BFE3]/5/50" : "")} placeholder="MN001" /></Field>
          <Field label="Họ và tên" required><input value={cForm.fullName} onChange={e => setCForm({...cForm, fullName: e.target.value})} className={inp} placeholder="Họ và tên đầy đủ" /></Field>
          <Field label="Ngày sinh">
            <DateInput
              value={cForm.dateOfBirth}
              onChange={e => {
                const dobVal = e.target.value;
                setCForm(prev => {
                  const nextState = { ...prev, dateOfBirth: dobVal };
                  const info = getMonthsAndSuggestGrade(dobVal, nextState.batchId);
                  if (info.suggest) {
                    nextState.grade = info.suggest;
                  }
                  return nextState;
                });
              }}
              className={inp}
            />
            {ageInfo.months !== null && (
              <div className="text-[11px] font-black text-slate-800 mt-1.5 bg-[#48BFE3]/5/50 rounded-none px-3 py-1.5 border border-slate-300 flex items-center gap-1.5 animate-in fade-in duration-200">
                <Sparkles className="w-3.5 h-3.5" />
                Xác minh: {ageInfo.months} tháng tuổi ({ageInfo.surveyDateStr})
              </div>
            )}
          </Field>
          <Field label="Giới tính"><select value={cForm.gender} onChange={e => setCForm({...cForm, gender: e.target.value})} className={inp}><option value="">-- Chọn --</option><option value="Nam">Nam</option><option value="Nữ">Nữ</option></select></Field>
          <Field label="Nhóm tuổi"><select value={cForm.grade} onChange={e => setCForm({...cForm, grade: e.target.value})} className={inp}><option value="">-- Chọn nhóm tuổi --</option>{grades.map(g => <option key={g} value={g}>{g}</option>)}</select></Field>
          <Field label="Cơ sở">
            <select
              value={cForm.admissionCampus}
              onChange={e => setCForm({...cForm, admissionCampus: e.target.value})}
              className={inp}
            >
              <option value="">-- Chọn cơ sở --</option>
              {filteredCampuses.map(c => <option key={c.campusName} value={c.campusName}>{c.campusName}</option>)}
            </select>
          </Field>
          <Field label="Đợt KS">
            <select
              value={cForm.batchId}
              onChange={e => {
                const bIdVal = e.target.value;
                setCForm(prev => {
                  const nextState = { ...prev, batchId: bIdVal };
                  const info = getMonthsAndSuggestGrade(nextState.dateOfBirth, bIdVal);
                  if (info.suggest) {
                    nextState.grade = info.suggest;
                  }
                  const batch = periods.flatMap(p => p.batches || []).find(b => b.id === bIdVal);
                  const campus = campuses.find(c => c.id === batch?.campusId);
                  if (campus) {
                    nextState.admissionCampus = campus.campusName;
                  } else {
                    nextState.admissionCampus = "";
                  }
                  return nextState;
                });
              }}
              className={inp}
            >
              <option value="">-- Không gán --</option>
              {availableBatches?.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field label="Hệ KS">
            <select
              value={cForm.surveyFormType}
              onChange={e => setCForm({...cForm, surveyFormType: e.target.value})}
              className={inp}
            >
              <option value="">-- Chọn Hệ KS --</option>
              {configs.filter(c => c.categoryType === "system").map(c => (
                <option key={c.code} value={c.name}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Xét duyệt">
            <select
              value={cForm.admissionResult}
              onChange={e => setCForm({...cForm, admissionResult: e.target.value})}
              className={inp}
            >
              <option value="">Chưa duyệt</option>
              <option value="Đạt">Đạt</option>
              <option value="Đạt - Giao lưu">Đạt - Giao lưu</option>
              <option value="Không đạt">Không đạt</option>
              <option value="Học trải nghiệm">Học trải nghiệm</option>
            </select>
          </Field>
        </div>
      </Modal>

      {isEmailCongratsModalOpen && emailCongratsStudent && (
        <div className="fixed inset-0 z-550 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-white rounded-3xl border border-slate-300 shadow-2xl max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh] animate-scale-up">
            
            {/* Header */}
            <div className="bg-gradient-to-r from-teal-600 to-emerald-600 p-6 text-white relative">
              <button 
                onClick={() => setIsEmailCongratsModalOpen(false)}
                className="absolute right-6 top-6 text-white/80 hover:text-white bg-white/10 hover:bg-white/20 p-1.5 rounded-full transition-all cursor-pointer"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
              <h3 className="text-lg font-black tracking-wide">Gửi Thư chúc mừng nhập học</h3>
              <p className="text-xs text-white/80 mt-1 font-medium">Học sinh: <strong className="text-white text-sm font-black">{emailCongratsStudent.fullName}</strong> ({emailCongratsStudent.studentCode}) • Cơ sở: <span className="bg-white/20 px-2 py-0.5 rounded-none font-bold text-[11px]">{emailCongratsStudent.admissionCampus || "—"}</span></p>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-5">
              {emailCongratsLoading ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-3">
                  <div className="w-8 h-8 border-4 border-teal-500 border-t-transparent rounded-full animate-spin"></div>
                  <span className="text-sm font-bold text-amber-600 animate-pulse">Đang tải danh sách người nhận theo Cơ sở...</span>
                </div>
              ) : (
                <>
                  {/* Additional Note */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-black text-slate-500">Lời nhắn/Ghi chú thêm gửi kèm email (Không bắt buộc):</label>
                    <textarea
                      value={emailCongratsAdditionalNote}
                      onChange={(e) => setEmailCongratsAdditionalNote(e.target.value)}
                      placeholder="Nhập lời chúc riêng hoặc lời nhắn đặc biệt từ Bộ phận Tuyển sinh..."
                      rows={3}
                      className="w-full p-3.5 text-sm outline-none focus:ring-2 focus:ring-teal-300 focus:border-teal-400 transition-all text-slate-700 resize-none shadow-inner text-xs font-semibold"
                    />
                  </div>

                  {/* Recipients List */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs font-black text-slate-500">Danh sách người nhận thư chúc mừng:</label>
                      <div className="flex gap-2 text-[10px] font-bold">
                        <button 
                          onClick={() => setEmailCongratsRecipients(prev => prev.map(r => ({ ...r, checked: true })))}
                          className="text-slate-800 hover:text-teal-800 bg-[#48BFE3]/5 px-2.5 py-1 rounded-none border border-slate-300 transition-colors cursor-pointer"
                        >
                          Chọn tất cả
                        </button>
                        <button 
                          onClick={() => setEmailCongratsRecipients(prev => prev.map(r => ({ ...r, checked: false })))}
                          className="text-slate-500 hover:text-slate-700 transition-colors cursor-pointer text-xs font-semibold"
                        >
                          Bỏ chọn tất cả
                        </button>
                      </div>
                    </div>

                    <div className="overflow-hidden divide-y divide-teal-50 text-xs font-semibold">
                      {["Tư vấn", "Giáo vụ", "Tổ/Môn", "GĐCS", "BGH", "Giáo viên"].map((role) => {
                        const roleRecipients = emailCongratsRecipients.filter(r => r.role === role);
                        if (roleRecipients.length === 0) return null;

                        return (
                          <div key={role} className="p-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-none border tracking-wider ${
                                role === "GĐCS" ? "bg-emerald-50 text-emerald-800 border-emerald-300" :
                                role === "BGH" ? "bg-teal-50 text-slate-800 border-teal-300" :
                                role === "Giáo vụ" ? "bg-slate-50 text-slate-700 border border-slate-300" :
                                role === "Tổ/Môn" ? "bg-cyan-50 text-cyan-800 border border-cyan-300" :
                                role === "Giáo viên" ? "bg-[#48BFE3]/5 text-slate-800 border border-[#48BFE3]/30" :
                                "bg-amber-50 text-amber-800 border border-amber-300"
                              }`}>
                                {role === "GĐCS" ? "GIÁM ĐỐC CƠ SỞ" : role === "Tổ/Môn" ? "TỔ / MÔN DẠY" : role === "Giáo viên" ? "GIÁO VIÊN TỔ / MÔN DẠY" : role}
                              </span>
                              <span className="text-[10px] text-slate-400 font-bold">{roleRecipients.length} người</span>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-1">
                              {emailCongratsRecipients.map((r, idx) => {
                                if (r.role !== role) return null;
                                return (
                                  <label 
                                    key={idx} 
                                    className={`flex items-start gap-2.5 p-2 rounded-none border transition-all cursor-pointer select-none text-xs font-semibold ${
                                      r.checked 
                                        ? "bg-[#48BFE3]/5/50 border-slate-300 text-teal-800 shadow-none" 
                                        : "bg-white border-slate-300 text-slate-500 hover:bg-slate-50"
                                    }`}
                                  >
                                    <input
                                      type="checkbox"
                                      checked={r.checked}
                                      onChange={(e) => handleRecipientCheckChange(idx, e.target.checked)}
                                      className="mt-0.5 rounded text-slate-800 focus:ring-teal-400 border-slate-300 w-3.5 h-3.5"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <div className="font-bold truncate">{r.name}</div>
                                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{r.email}</div>
                                      {r.info && <div className="text-[10px] text-slate-800 font-semibold truncate mt-0.5">🏫 {r.info}</div>}
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                      {emailCongratsRecipients.length === 0 && (
                        <div className="p-8 text-center text-slate-400 text-xs font-bold">
                          Không tìm thấy người nhận nào phù hợp với Cơ sở này.
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="p-4 flex items-center justify-end gap-3 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setIsEmailCongratsModalOpen(false)}
                className="px-5 py-2 text-xs font-black text-slate-500 bg-white hover:bg-slate-100 rounded-none border border-slate-300 transition-all cursor-pointer"
                disabled={emailCongratsSending}
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSendCongratsEmail}
                className="flex items-center gap-1.5 px-6 py-2 text-xs font-black text-white bg-[#48BFE3] hover:bg-[#48BFE3]-700 rounded-none transition-all shadow-none shadow-teal-100 hover:shadow-teal-200 cursor-pointer"
                disabled={emailCongratsSending || emailCongratsLoading}
              >
                {emailCongratsSending ? (
                  <>
                    <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Đang gửi...
                  </>
                ) : (
                  <>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8"/></svg>
                    Xác nhận gửi email
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}


      


      {/* Quick Email Modal Overlay */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-md flex justify-center items-center z-[150] p-4 overflow-y-auto no-print">
          <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] border-2 border-emerald-100 animate-in fade-in zoom-in-95 duration-300">
            {/* Header */}
            <div className="bg-[#0c363f] p-6 text-white shrink-0 relative overflow-hidden border-b border-[#14b8a6]/10">
              <div className="absolute top-0 right-0 p-8 opacity-10">
                <Mail className="w-32 h-32 text-white" />
              </div>
              <div className="relative z-10 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-none bg-white/10 border border-white/20 flex items-center justify-center text-emerald-400 shadow-inner">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black tracking-wide flex items-center gap-2 text-white">
                      Gửi thư chúc mừng hàng loạt (Mầm non)
                    </h2>
                    <p className="text-slate-300 text-xs mt-0.5 font-medium">Gửi email mẫu chúc mừng kèm danh sách và PDF học sinh được duyệt</p>
                  </div>
                </div>
                <button 
                  onClick={() => setIsEmailModalOpen(false)} 
                  className="p-2 hover:bg-white/10 rounded-none transition-colors text-white/80 hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6 custom-scrollbar bg-[#f8fafc]">
              
              {/* Recipient Input Configuration Panel */}
              <div className="bg-white p-6 rounded-3xl border-2 border-slate-300/80 shadow-none space-y-4 text-left">
                {/* TO field */}
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5 ml-1">Địa chỉ Email người nhận (To) <span className="text-rose-500">*</span></label>
                  <input value={recipientEmail} onChange={e => setRecipientEmail(e.target.value)} placeholder="Nhập email người nhận (phân cách bằng dấu phẩy)..." className="w-full outline-none focus:border-teal-200 focus:ring-4 focus:ring-teal-400/10 text-sm font-medium text-slate-700 transition-all shadow-none text-xs font-semibold" />
                  
                  {/* Presets for To */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    <span className="text-[11px] text-slate-400 font-bold mr-1 mt-1">Gợi ý To:</span>
                    {[
                      { label: "Giáo vụ (" + campusLabel + ")", email: campusEmails.giaovu },
                      { label: "GĐCS (" + campusLabel + ")", email: campusEmails.gdcs },
                      { label: "BGH MN (" + campusLabel + ")", email: campusEmails.bghmn },
                      { label: "Tư vấn (" + campusLabel + ")", email: campusEmails.tuyensinh },
                      { label: "Khảo thí", email: "ktdbcl@skylineschool.edu.vn" },
                    ].map(p => {
                      const isActive = recipientEmail.includes(p.email);
                      return (
                        <button
                          key={p.email}
                          type="button"
                          onClick={() => {
                            if (isActive) {
                              setRecipientEmail(recipientEmail.split(',').map(x => x.trim()).filter(x => x !== p.email).join(', '));
                            } else {
                              const current = recipientEmail.trim();
                              setRecipientEmail(current ? (current + ", " + p.email) : p.email);
                            }
                          }}
                          className={"px-2 py-1 rounded-none text-[10px] font-bold border transition-all " + (isActive ? 'bg-[#48BFE3]/10 border-teal-200 text-teal-800' : 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100')}
                        >
                          + {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* CC field */}
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5 ml-1">Đồng kính gửi (CC)</label>
                  <input value={ccEmail} onChange={e => setCcEmail(e.target.value)} placeholder="Nhập email CC (phân cách bằng dấu phẩy)..." className="w-full outline-none focus:border-teal-200 focus:ring-4 focus:ring-teal-400/10 text-sm font-medium text-slate-700 transition-all shadow-none text-xs font-semibold" />
                  
                  {/* Presets for CC */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    <span className="text-[11px] text-slate-400 font-bold mr-1 mt-1">Gợi ý CC:</span>
                    {[
                      { label: "Khảo thí", email: "ktdbcl@skylineschool.edu.vn" },
                      { label: "Giáo vụ (" + campusLabel + ")", email: campusEmails.giaovu },
                      { label: "GĐCS (" + campusLabel + ")", email: campusEmails.gdcs },
                      { label: "BGH MN (" + campusLabel + ")", email: campusEmails.bghmn },
                      { label: "Tư vấn (" + campusLabel + ")", email: campusEmails.tuyensinh },
                    ].map(p => {
                      const isActive = ccEmail.includes(p.email);
                      return (
                        <button
                          key={p.email}
                          type="button"
                          onClick={() => {
                            if (isActive) {
                              setCcEmail(ccEmail.split(',').map(x => x.trim()).filter(x => x !== p.email).join(', '));
                            } else {
                              const current = ccEmail.trim();
                              setCcEmail(current ? (current + ", " + p.email) : p.email);
                            }
                          }}
                          className={"px-2 py-1 rounded-none text-[10px] font-bold border transition-all " + (isActive ? 'bg-[#48BFE3]/10 border-teal-200 text-teal-800' : 'bg-slate-50 border-slate-300 text-slate-500 hover:bg-slate-100')}
                        >
                          + {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Email Subject Block */}
              <div className="bg-white p-6 rounded-3xl border-2 border-rose-100/80 shadow-none space-y-4 text-left">
                <div>
                  <label className="block text-xs font-bold text-slate-500 mb-1.5 ml-1">Tiêu đề thư Email gửi đi <span className="text-rose-500">*</span></label>
                  <input 
                    value={emailSubject} 
                    onChange={e => setEmailSubject(e.target.value)} 
                    placeholder="Nhập tiêu đề email..." 
                    className="w-full outline-none focus:border-teal-200 focus:ring-4 focus:ring-teal-400/10 text-sm font-medium text-slate-700 transition-all shadow-none text-xs font-semibold"
                  />
                </div>
                
                {/* Options toggle */}
                <div className="flex items-center gap-3 text-xs font-semibold">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-600 select-none">
                    <input 
                      type="checkbox" 
                      checked={attachLetters}
                      onChange={e => setAttachLetters(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 w-4.5 h-4.5 cursor-pointer accent-emerald-600"
                    />
                    <span>Tự động đính kèm tệp PDF Thư chúc mừng trúng tuyển cho mỗi bé đạt yêu cầu</span>
                  </label>
                </div>
              </div>

              {/* Target Students list with Checkboxes */}
              <div className="bg-white p-6 rounded-3xl border-2 border-slate-300/80 shadow-none space-y-4 text-left">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] font-black text-slate-400 block">Danh sách học sinh gửi thư ({emailStudents.filter(s => s.checked !== false).length}/{emailStudents.length} học sinh)</span>
                    <span className="text-[10px] text-slate-400 font-semibold mt-0.5 block">Hệ thống sẽ tạo PDF Thư chúc mừng cho các học sinh được chọn</span>
                  </div>
                  <div className="flex gap-2 text-[10px] font-bold">
                    <button 
                      onClick={() => setEmailStudents(prev => prev.map(s => ({ ...s, checked: true })))}
                      className="text-slate-800 hover:text-teal-800 bg-[#48BFE3]/5 px-2.5 py-1 rounded-none border border-slate-300 transition-colors cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button 
                      onClick={() => setEmailStudents(prev => prev.map(s => ({ ...s, checked: false })))}
                      className="text-slate-500 hover:text-slate-700 transition-colors cursor-pointer text-xs font-semibold"
                    >
                      Bỏ chọn tất cả
                    </button>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-none overflow-hidden max-h-[260px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                      <tr className="text-[9px] text-xs font-semibold">
                        <th className="p-2 w-10 text-center border border-white/15 font-semibold">Gửi</th>
                        <th className="p-2 border border-white/15 font-semibold">Mã học sinh</th>
                        <th className="p-2 border border-white/15 font-semibold">Họ và tên</th>
                        <th className="p-2 border border-white/15 font-semibold">Nhóm tuổi</th>
                        <th className="p-2 border border-white/15 font-semibold">Hệ khảo sát</th>
                        <th className="p-2 border border-white/15 font-semibold">Kết quả</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      {emailStudents.map((s, idx) => (
                        <tr 
                          key={s.id} 
                          onClick={() => {
                            setEmailStudents(prev => {
                              const copy = [...prev];
                              copy[idx] = { ...copy[idx], checked: copy[idx].checked === false ? true : false };
                              return copy;
                            });
                          }}
                          className={"hover:bg-slate-50/50 transition-colors cursor-pointer " + (s.checked === false ? "text-slate-400 bg-slate-50/20" : "font-semibold")}
                        >
                          <td className="p-2 text-center border border-slate-200" onClick={e => e.stopPropagation()}>
                            <input 
                              type="checkbox" 
                              checked={s.checked !== false}
                              onChange={e => {
                                setEmailStudents(prev => {
                                  const copy = [...prev];
                                  copy[idx] = { ...copy[idx], checked: e.target.checked };
                                  return copy;
                                });
                              }}
                              className="rounded border-slate-300 text-slate-800 focus:ring-teal-500 w-4 h-4 cursor-pointer"
                            />
                          </td>
                          <td className="p-2 font-mono border border-slate-200">{s.studentCode}</td>
                          <td className="p-2 font-bold text-slate-800 border border-slate-200">{s.fullName}</td>
                          <td className="p-2 border border-slate-200">{s.grade}</td>
                          <td className="p-2 border border-slate-200">{s.surveyFormType || "—"}</td>
                          <td className="p-2 border border-slate-200">
                            <span className="text-[11px] font-black text-slate-800 text-xs font-semibold">
                              {s.admissionResult || "Đạt"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>

            {/* Footer */}
            <div className="p-4 bg-white border-t border-slate-300 flex justify-end items-center gap-3 shrink-0">
              <button 
                onClick={() => setIsEmailModalOpen(false)} 
                className="px-5 py-2.5 rounded-none hover:bg-slate-100 font-bold text-slate-700 text-xs transition-colors cursor-pointer"
              >
                Đóng lại
              </button>
              <button
                onClick={handleSendQuickEmailSubmit}
                disabled={emailSending || emailStudents.filter(s => s.checked !== false).length === 0}
                className="bg-[#0c363f] hover:bg-[#08262c] text-white font-bold text-xs px-6 py-2.5 rounded-none shadow-none hover:shadow-none transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {emailSending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{emailSendingStatus || "Đang gửi..."}</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    Xác nhận & Gửi Email chúc mừng
                  </>
                )}
              </button>
            </div>

          </div>
        </div>
      )}




      {/* PRINT MODAL */}
      {isPrintModalOpen && selectedReportStudent && (
        <div 
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setIsPrintModalOpen(false);
              setMockPreviewStudent(null);
            }
          }}
          className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto no-print-backdrop cursor-pointer"
        >
<style>{`

              /* html2canvas grid/flex gap polyfill */
              .print-page .flex-col > div {
                margin-bottom: 6px !important;
              }
              .print-page .flex-col > div:last-child {
                margin-bottom: 0 !important;
              }
              .print-page .flex-row > div {
                padding-right: 16px !important;
              }
              .print-page .flex-row > div:last-child {
                padding-right: 0 !important;
              }


              .print-watermark {
                    display: block !important;
                    position: absolute !important;
                    top: 22% !important;
                    left: 10% !important;
                    transform: none !important;
                    width: 80% !important;
                    height: auto !important;
                    z-index: 0 !important;
                    pointer-events: none !important;
              }

            /* FORCE EXPLICIT A4 PORTRAIT CONFIGURATION */
            @page { 
              size: A4 portrait; 
              margin: 0mm; 
            }
            
            .print-page::before {
              content: none !important;
              display: none !important;
            }

            /* SCREEN SIMULATION ONLY */
            @media screen {
              /* Anchor scrolling at the top to prevent Chrome Flexbox negative overflow cutoff */
              #print-body-scroll-wrapper {
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                justify-content: flex-start !important;
              }
              
              /* Zoom out the simulated pages so they fit completely on screen without scrolling */
              #print-main-container {
                zoom: 0.65;
                -moz-transform: scale(0.65);
                -moz-transform-origin: top center;
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                gap: 32px !important;
                width: 100% !important;
                margin: 0 auto !important;
              }
              
              #print-letter-area, .print-page {
                width: 210mm !important;
                height: 297mm !important; /* Locked exact physical A4 height on screen! */
                min-height: 297mm !important;
                max-height: 297mm !important;
                margin: 0 auto !important;
                padding: 20mm 20mm 42mm 20mm !important; /* Reserved 35mm bottom zone for absolute footer */
                flex-shrink: 0 !important;
                display: flex !important;
                flex-direction: column !important;
                justify-content: flex-start !important; /* Flex content flows naturally to the reserved zone */
                overflow: hidden !important;
                box-sizing: border-box !important;
                background: white !important;
                font-family: "Times New Roman", Times, serif !important;
                box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1) !important;
                position: relative !important;
              }
              
              /* DEFINITIVE ABSOLUTE FOOTER PINNING FOR PREMIUM PRESENTATION */
              .print-footer, .footer-container {
                position: absolute !important;
                bottom: 12mm !important; left: 20mm !important; right: 20mm !important;
                width: auto !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
                display: block !important;
                z-index: 9999 !important;
              }

              
              /* Sync typographic rendering to match high-fidelity print view on screen */
              .print-page p, #print-letter-area p {
                font-size: 14.5px !important;
                line-height: 1.5 !important;
                text-align: justify !important;
                text-justify: inter-word !important;
              }
              .print-page h2, #print-letter-area h2 {
                font-size: 18pt !important;
                text-align: center !important;
                margin-top: 16px !important;
                margin-bottom: 16px !important;
              }
              .print-page img[alt="Logo"] {
                max-height: 40px !important;
                object-fit: contain !important;
              }
              .print-page img[alt="Signature"] {
                max-height: 64px !important;
                object-fit: contain !important;
              }
              .print-page img[alt="Footer Print"] {
                width: 100% !important;
                max-height: 100px !important;
                object-fit: contain !important;
              }
              .print-page .grid-cols-12 p, .print-page .grid p {
                font-size: 10px !important;
              }
              .print-page .grid-cols-12 .font-bold {
                font-size: 10.5px !important;
              }
            }

            /* PRINT OUTPUT CONSTRAINTS */
            @media print {
              /* ----------------- NATIVE PRINT FIXES ----------------- */
              #print-main-container {
                zoom: 1 !important;
                -moz-transform: none !important;
                transform: none !important;
                display: block !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                position: relative !important;
              }
              
              .print-page, #print-letter-area {
                width: 210mm !important;
                height: 297mm !important;
                min-height: 297mm !important;
                max-height: 297mm !important;
                margin: 0 !important; /* MUST BE 0 to avoid Chrome auto-centering */
                padding: 20mm 20mm 42mm 20mm !important; /* Premium margins reserving 35mm at bottom */
                box-shadow: none !important;
                border: none !important;
                display: flex !important;
                flex-direction: column !important;
                justify-content: flex-start !important;
                position: relative !important;
                background: white !important;
                overflow: hidden !important;
              }
              
              /* Force all footers to anchor to the very bottom of the page */
              .print-footer, .footer-container, .print-page .print-footer, #print-letter-area .print-footer {
                position: absolute !important;
                bottom: 12mm !important; left: 20mm !important; right: 20mm !important;
                width: auto !important;
                margin: 0 !important;
                padding: 0 !important;
                box-sizing: border-box !important;
                background: transparent !important;
                display: block !important;
                z-index: 9999 !important;
                flex-shrink: 0 !important;
              }

              
              .print-page:last-child {
                page-break-after: auto !important;
                break-after: auto !important;
              }


              @page {
                size: A4 portrait;
                margin: 0mm !important;
              }

              /* USER MANDATED HTML/BODY RESET WITH ZERO FIXED HEIGHTS & FIT TO PRINT BOUNDS */
              html, body {
                width: 100% !important;
                height: auto !important;
                 overflow: visible !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: "Times New Roman", Times, serif !important;
                background: white !important;
                overflow: visible !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
              }
              
              /* 1. DISABLE ALL ANIMATIONS AND UNIFY FONT TYPE */
              *, *::before, *::after {
                animation: none !important;
                transition: none !important;
                animation-duration: 0s !important;
                transition-duration: 0s !important;
                box-sizing: border-box !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
                font-family: "Times New Roman", Times, serif !important;
              }
              
              body * {
                visibility: hidden !important;
              }
              
              /* 2. NEUTRALIZE LAYOUT ANCESTORS TO UNBLOCK MULTI-PAGE FLOW & ENFORCE (0,0) ANCHORING */
              html, body, body *:has(.no-print-backdrop) {
                position: static !important;
                margin: 0 !important;
                padding: 0 !important;
                left: 0 !important;
                top: 0 !important;
                width: auto !important;
                transform: none !important;
                overflow: visible !important;
                height: auto !important;
                max-height: none !important;
              }
              
              /* 2. TELEPORT TO TOP TO ENSURE ZERO-OFFSET ANCHORING */
              .no-print-backdrop {
                visibility: visible !important;
                opacity: 1 !important;
                transform: none !important;
                overflow: visible !important;
                max-height: none !important;
                max-width: none !important;
                box-shadow: none !important;
                border: none !important;
                position: absolute !important;
                top: 0 !important;
                left: 0 !important;
                width: 100% !important;
                display: block !important;
                margin: 0 !important;
                padding: 0 !important;
                z-index: 999999999 !important;
                background: transparent !important;
                backdrop-filter: none !important;
              }
              .no-print-backdrop > div {
                visibility: visible !important;
                opacity: 1 !important;
                transform: none !important;
                overflow: visible !important;
                max-height: none !important;
                max-width: none !important;
                box-shadow: none !important;
                border: none !important;
                position: relative !important;
                display: block !important;
                margin: 0 !important;
                padding: 0 !important;
                background: transparent !important;
              }
              
              /* Ensure descendants that ARE NOT manually excluded also become visible */
              #print-main-container, #print-main-container * {
                visibility: visible !important;
              }
              
              /* 4. HIDE THE HEADER CONTROLS MANUALLY */
              .no-print-backdrop .no-print, .no-print-backdrop .no-print * {
                display: none !important;
                visibility: hidden !important;
              }
              
              /* 4.5 UNCLOG WRAPPER ELEMENT HIERARCHIES */
              #print-modal-inner-wrapper {
                display: block !important;
                width: 100% !important;
                max-width: none !important;
                height: auto !important;
                max-height: none !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: visible !important;
                transform: none !important;
                animation: none !important;
                box-shadow: none !important;
                border: none !important;
                background: transparent !important;
              }
              #print-body-scroll-wrapper {
                display: block !important;
                width: 100% !important;
                padding: 0 !important;
                margin: 0 !important;
                max-height: none !important;
                height: auto !important;
                overflow: visible !important;
                background: transparent !important;
                box-shadow: none !important;
              }
              
              /* 5. RESTORE SEQUENTIAL FLOW: STACK MULTIPLE PAGES VERTICALLY WITHOUT OVERLAP */
              #print-main-container {
                position: relative !important;
                display: block !important;
                width: 100% !important;
                height: auto !important;
                margin: 0 !important;
                padding: 0 !important;
                z-index: 999999999 !important;
                background: transparent !important;
                transform: none !important;
              }
              
              .print-page > div {
                flex: none !important;
              }
              
              .print-page > div:first-of-type {
                flex: 1 1 auto !important;
                display: flex !important;
                flex-direction: column !important;
                height: auto !important;
              }


              /* USER MANDATED CONTENT TYPOGRAPHY RULES */
              .print-page p, #print-letter-area p, .print-page .space-y-2\.5 p, .print-page .space-y-3 p, .print-page .space-y-6 p {
                text-align: justify !important;
                text-justify: inter-word !important;
                line-height: 1.45 !important; /* Premium unified line height: 1.45 */
                font-size: 13.5pt !important; /* Standard font size: 13.5pt */
                font-family: "Times New Roman", Times, serif !important;
                word-wrap: break-word !important;
                overflow-wrap: break-word !important;
              }

              
              .print-page h2, #print-letter-area h2 {
                text-align: center !important;
                text-transform: uppercase !important;
                color: #0f172a !important;
                font-family: "Times New Roman", Times, serif !important;
                font-size: 22px !important; /* Stand-out centered title size */
                font-weight: bold !important;
                margin-top: 16px !important;
                margin-bottom: 16px !important;
                letter-spacing: 0.5px !important;
              }
              
              .print-page:last-child {
                page-break-after: avoid !important;
                break-after: auto !important;
              }
              
              /* Guarantee Page 2 starts on a fresh physical sheet during print, WITHOUT blank first page */
              .print-page + .print-page {
                page-break-before: always !important;
                break-before: page !important;
              }
              
              /* Enforce scaling and aesthetics dynamically for elements */
              .print-page img[alt="Logo"] {
                max-height: 40px !important; /* Increased for high clarity */
                object-fit: contain !important;
              }
              
              .print-page img[alt="Signature"] {
                max-height: 64px !important; /* Large balanced signature */
                object-fit: contain !important;
              }
              
              .print-page img[alt="Footer Print"] {
                width: 100% !important;
                max-height: 100px !important; /* Highly legible footer image */
                object-fit: contain !important;
              }
              
              /* Custom styling for nested manual footer text content to make it highly readable */
              .print-page .grid-cols-12 p, .print-page .grid p {
                font-size: 10px !important;
                line-height: 1.4 !important;
              }
              .print-page .grid-cols-12 .font-bold {
                font-size: 10.5px !important;
              }
              
              .no-print {
                display: none !important;
              }
            }
          `}</style>
          
          <div 
            id="print-modal-inner-wrapper" 
            onClick={(e) => e.stopPropagation()}
            className="relative bg-white rounded-3xl shadow-2xl flex flex-col w-[210mm] shrink-0 max-h-[95vh] overflow-hidden animate-in zoom-in-95 duration-200 cursor-default"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200/90 no-print text-xs font-semibold z-10">
              <div className="flex items-center gap-2">
                {isInvitation ? <Mail className="w-5 h-5 text-slate-800"/> : <GraduationCap className="w-5 h-5 text-slate-800"/>}
                <h3 className="text-base font-black text-slate-800">{isInvitation ? "Mẫu Thư mời khảo sát" : isCommitment ? "Bản Cam kết học tập" : "Mẫu Thư Chúc mừng"}</h3>
              </div>
              <div className="flex items-center gap-4">
                <button 
                  id="export-pdf-btn"
                  onClick={async () => {
                    const printArea = document.getElementById('print-main-container');
                    if (!printArea) return;
                    
                    const academicYearStr = selectedReportStudent?.academicYear?.substring(0, 4) || new Date().getFullYear().toString();
                    const monthStr = "T" + String(new Date().getMonth() + 1).padStart(2, '0');
                    const studentName = (selectedReportStudent?.fullName || "").replace(/\s+/g, '_');
                    const prefix = isInvitation ? "Thu_Moi_Khao_Sat" : isCommitment ? "Ban_Cam_Ket" : "Thu_Chuc_Mung";
                    const pdfFileName = prefix + "_" + studentName + ".pdf";
                    
                    const btn = document.getElementById('export-pdf-btn') as HTMLButtonElement | null;
                    if(btn) {
                      btn.innerHTML = '<svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Đang tạo PDF...';
                      btn.disabled = true;
                    }

                                        try {
                      // THE ULTIMATE ROBUST SOLUTION: Native Chrome Print with our pixel-perfect A4 CSS Overrides!
                      // This completely avoids html2pdf.js memory leaks, crashes on modern colors (lab/oklch), CORS issues, and page deformation!
                      const originalTitle = document.title;
                      // Clean up filename for PDF naming
                      document.title = pdfFileName.replace(/\.pdf$/, '');
                      
                      const savedScrollY = window.scrollY;
                      window.scrollTo(0, 0);
                      
                      // Fix Chrome print viewport scroll bug on overflow-y-auto elements
                      const scrollWrapper = document.getElementById('print-body-scroll-wrapper');
                      const savedWrapperScrollTop = scrollWrapper ? scrollWrapper.scrollTop : 0;
                      if (scrollWrapper) {
                        scrollWrapper.scrollTop = 0;
                      }
                      
                      // Allow a microtask for rendering before print
                      setTimeout(() => {
                        window.print();
                        window.scrollTo(0, savedScrollY);
                        if (scrollWrapper) {
                          scrollWrapper.scrollTop = savedWrapperScrollTop;
                        }
                        // Restore original title shortly after
                        setTimeout(() => {
                          document.title = originalTitle;
                        }, 1000);
                      }, 100);
                    } catch (err: any) {
                      alert('Lỗi khi gọi lệnh in: ' + (err.message || err));
                      console.error(err);
                    } finally {
                      if(btn) {
                        btn.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-download w-4 h-4"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/></svg> Xuất File PDF / In';
                        btn.disabled = false;
                      }
                    }
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white text-xs font-black uppercase tracking-wider rounded-xl shadow-md shadow-emerald-600/20 px-4 py-2.5 flex items-center gap-2 transition-all cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Xuất File PDF / In
                </button>
                
                <button type="button"
                  onClick={() => { setIsPrintModalOpen(false); setMockPreviewStudent(null); }}
                  className="w-8 h-8 flex items-center justify-center hover:bg-slate-50 text-slate-500 shadow-none transition-all cursor-pointer text-xs font-semibold"
                >
                  <X className="w-4 h-4 pointer-events-none"/>
                </button>
              </div>
            </div>
            
            {/* Modal Body / Paper Container */}
            <div id="print-body-scroll-wrapper" className="overflow-y-auto p-4 bg-slate-100 flex justify-center max-h-[80vh]">
              <div id="print-main-container" className="block relative bg-slate-200">
                <div 
                  id="print-letter-area" 
                  className="bg-white shadow-none border border-slate-300 relative text-slate-800 text-sm leading-relaxed print-page"
                  style={{ fontFamily: "'Times New Roman', Times, serif", width: "210mm", height: "297mm", padding: "20mm 20mm 42mm 20mm", margin: "0 auto 20px auto", boxSizing: "border-box", display: "flex", flexDirection: "column", justifyContent: "flex-start", overflow: "hidden", position: "relative" }}
              >

                {/* Print Watermark */}
                {studentCampusConfig?.background ? (
                  <img crossOrigin={(studentCampusConfig.background || "").startsWith("data:") ? undefined : "anonymous"} className="print-watermark" src={studentCampusConfig.background} alt="Watermark" style={{ display: "block", position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "110mm", height: "auto", opacity: 0.04, zIndex: 0, pointerEvents: "none" }} />
                ) : (
                  <svg className="print-watermark" style={{ display: "block", position: "absolute", top: "50%", left: "50%", transform: "translate(-50%, -50%)", width: "110mm", height: "auto", opacity: 0.04, zIndex: 0, pointerEvents: "none" }} viewBox="0 0 100 100">
                    <path fill="#48BFE3" d="M10,80 Q50,40 90,20 Q60,50 10,80 Z" />
                    <path fill="#48BFE3" d="M30,80 Q60,55 90,35 Q65,60 30,80 Z" />
                  </svg>
                )}

                {/* Top Logo and Header */}
                <div className="flex flex-col relative z-10 w-full" style={{ display: "flex", flexDirection: "column", flexGrow: 1 }}>

                  <div className="flex flex-col gap-1 border-b pb-2 mb-3">
                    <div className="flex items-center justify-between">
                      {studentCampusConfig?.logo ? (
                        <img crossOrigin={studentCampusConfig.logo?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig.logo} alt="Logo" className="h-12 object-contain" />
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="text-2xl font-black tracking-tight text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>SKY-LINE</span>
                          <svg className="w-6 h-6 text-slate-800" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                          </svg>
                        </div>
                      )}
                    </div>
                    <div className="text-left">
                      <h4 className="font-extrabold text-sm text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>{studentSchoolName || "TRƯỜNG MẦM NON SKY-LINE"}</h4>
                    </div>
                  </div>

                  {/* Letter Title */}
                  <div className="text-center my-4">
                    <h2 className="text-teal-800 uppercase mb-2" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: "18pt", fontWeight: "bold", letterSpacing: "1px" }}>
                      {isInvitation ? (studentCampusConfig?.title || "THƯ MỜI") : isCommitment ? (studentCampusConfig?.title || "BẢN CAM KẾT HỌC TẬP") : (studentCampusConfig?.title || "THƯ CHÚC MỪNG")}
                    </h2>
                  </div>

                  {/* Greeting */}
                  <p className="text-[16px] italic mb-3 text-slate-800">
                    {isInvitation ? (
                      <>Kính gửi Quý Phụ huynh và em <strong className="font-black not-italic text-slate-900">{selectedReportStudent.fullName}</strong>,</>
                    ) : (
                      <>Thân gửi con <strong className="font-black not-italic text-slate-900">{selectedReportStudent.fullName}</strong>,</>
                    )}
                  </p>

                  {/* Body Paragraphs */}
                  {isInvitation ? (
                    <div className="space-y-3 text-justify text-slate-800 font-serif" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: "13.5pt", lineHeight: "1.45", textAlign: "justify" }}>
                      {renderPreschoolTemplate(
                        studentCampusConfig?.content || defaultPreschoolInvitation,
                        {
                          ...selectedReportStudent,
                          signatureName: studentCampusConfig?.directorName || selectedReportStudent?.signatureName || ""
                        }
                      ).split('\n').filter(Boolean).map((para, idx) => {
                        const isList = /^\s*[\d•\-*]+/.test(para);
                        return (
                          <p key={idx} className={isList ? "pl-6 font-semibold text-slate-700 my-1" : ""} style={isList ? {} : { textIndent: "1cm" }}>
                            {para}
                          </p>
                        );
                      })}
                    </div>
                  ) : isCommitment ? (
                    <div className="space-y-3 text-justify text-slate-800 font-serif" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: "13.5pt", lineHeight: "1.45", textAlign: "justify" }}>
                      {renderPreschoolTemplate(
                        studentCampusConfig?.content || defaultPreschoolCommitment,
                        {
                          ...selectedReportStudent,
                          signatureName: studentCampusConfig?.directorName || selectedReportStudent?.signatureName || ""
                        }
                      ).split('\n').filter(Boolean).map((para, idx) => {
                        const isList = /^[\d•\-*]+/.test(para.trim());
                        return (
                          <p key={idx} className={isList ? "pl-6 font-semibold text-slate-700 my-1" : ""} style={isList ? {} : { textIndent: "1cm" }}>
                            {para}
                          </p>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-3 text-justify text-slate-800 font-serif" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: "13.5pt", lineHeight: "1.45", textAlign: "justify" }}>
                      {renderPreschoolTemplate(
                        studentCampusConfig?.content || defaultPreschoolCongratulations,
                        {
                          ...selectedReportStudent,
                          signatureName: studentCampusConfig?.directorName || selectedReportStudent?.signatureName || ""
                        }
                      ).split('\n').filter(Boolean).map((para, idx) => (
                        <p key={idx} className="" style={{ textIndent: "1cm" }}>
                          {para}
                        </p>
                      ))}
                    </div>
                  )}


                                {/* Bottom Signature Area with dynamic spacer */}
                  <div style={{ flex: "1 1 auto", minHeight: "16px", maxHeight: "60px" }} />
                  {isCommitment ? (
                    <div className="grid grid-cols-2 gap-8 mt-auto w-full text-center" style={{ pageBreakInside: "avoid", marginTop: "24px", paddingTop: "12px" }}>
                      <div className="flex flex-col items-center">
                        <p className="font-bold text-slate-700 text-[11pt]">ĐẠI DIỆN GIA ĐÌNH</p>
                        <p className="italic text-[9pt] text-slate-400 mt-1">(Ký và ghi rõ họ tên)</p>
                        <div className="h-[60px] flex items-end justify-center my-2">
                          <span className="text-slate-300 italic text-xs">Ký tên</span>
                        </div>
                      </div>
                      
                      <div className="flex flex-col items-center">
                        <p className="italic text-slate-500 mb-1 text-[11pt]">{formattedLetterDate}</p>
                        <p className="font-bold text-[#0f172a] text-[11pt]">TM. HỘI ĐỒNG TUYỂN SINH</p>
                        <p className="font-bold text-[#475569] text-[9pt] mt-0.5">
                          GIÁM ĐỐC ĐIỀU HÀNH SKY-LINE {campusTitleSuffix}
                        </p>
                        
                        <div className="h-[60px] flex items-center justify-center my-2" style={{ height: "60px" }}>
                          {studentCampusConfig?.signature ? (
                            <img crossOrigin={studentCampusConfig?.signature?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig?.signature} alt="Signature" className="max-h-full object-contain" />
                          ) : (
                            <svg style={{ height: "60px", maxHeight: "60px" }} viewBox="0 0 100 40" width="120">
                              <path d="M10,25 Q30,5 50,20 T90,15 M30,12 Q45,28 60,8" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                          )}
                        </div>
                        
                        <p className="font-bold text-[#1e293b] text-[12pt] mt-0">
                          {studentCampusConfig?.directorName || "Trần Thị Thanh"}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-end mt-auto pr-4" style={{ pageBreakInside: "avoid", marginTop: "24px", paddingTop: "12px" }}>
                      <div className="flex flex-col items-center text-center" style={{ minWidth: "70mm" }}>
                        <p className="italic text-slate-500 mb-1 text-[12pt]">{formattedLetterDate}</p>
                        <p className="font-bold text-[#0f172a] text-[12pt]">TM. HỘI ĐỒNG TUYỂN SINH</p>
                        <p className="font-bold text-[#475569] text-[10pt] mt-0.5">
                          GIÁM ĐỐC ĐIỀU HÀNH SKY-LINE {campusTitleSuffix}
                        </p>
                        
                        <div className="h-[60px] flex items-center justify-center my-2" style={{ height: "60px" }}>
                          {studentCampusConfig?.signature ? (
                            <img crossOrigin={studentCampusConfig?.signature?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig?.signature} alt="Signature" className="max-h-full object-contain" />
                          ) : (
                            <svg style={{ height: "60px", maxHeight: "60px" }} viewBox="0 0 100 40" width="120">
                              <path d="M10,25 Q30,5 50,20 T90,15 M30,12 Q45,28 60,8" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round"/>
                            </svg>
                          )}
                        </div>
                        
                        <p className="font-bold text-[#1e293b] text-[13pt] mt-0">
                          {studentCampusConfig?.directorName || "Trần Thị Thanh"}
                        </p>
                      </div>
                    </div>
                  )}

                                {/* Footer Contact */}
                {studentCampusConfig?.footer ? (
                  <div className="border-t border-slate-300 pt-3 z-10 w-full print-footer" style={{ marginTop: "auto", width: "100%", paddingLeft: "0", paddingRight: "0", boxSizing: "border-box" }}>
                    <img crossOrigin={studentCampusConfig?.footer?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig?.footer} alt="Footer Print" className="w-full" style={{ maxHeight: "100px", objectFit: "contain" }} />
                  </div>
                ) : (
                  <div className="w-full pt-2 z-10 print-footer" style={{ marginTop: "auto", width: "100%", boxSizing: "border-box", fontFamily: "Arial, sans-serif" }}>
                    {/* Dividing brand line */}
                    <div className="flex items-center gap-2 mb-2 w-full">
                      <span className="font-bold text-slate-800 whitespace-nowrap text-[9.5pt] tracking-wide">HỆ THỐNG GIÁO DỤC SKY-LINE</span>
                      <div className="flex-grow border-t border-[#48BFE3]/70 h-0 mt-0.5"></div>
                      <span className="font-semibold text-slate-800 whitespace-nowrap lowercase text-[9pt]">www.skylineschool.edu.vn</span>
                    </div>
                    
                    {/* Information Grid */}
                    <div className="flex flex-row justify-between w-full relative text-[7.5pt] text-slate-500 leading-tight">
                      {/* Column 1 */}
                      <div className="w-[32%] flex flex-col gap-1 text-left">
                        <div>
                          <p className="font-bold text-slate-800 text-[8pt]">SKY-LINE Riverside</p>
                          <p className="mt-0.5">Lô A2.4 Trần Đăng Ninh, Q. Hải Châu, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[8pt]">SKY-LINE Central</p>
                          <p className="mt-0.5">Số 48 Nguyễn Du, Q. Hải Châu, TP. Đà Nẵng</p>
                        </div>
                      </div>
                      
                      {/* Column 2 */}
                      <div className="w-[32%] flex flex-col gap-1 text-left">
                        <div>
                          <p className="font-bold text-slate-800 text-[8pt]">SKY-LINE Global</p>
                          <p className="mt-0.5">Lô A2 Trần Đăng Ninh, Q. Hải Châu, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[8pt]">SKY-LINE Beach</p>
                          <p className="mt-0.5">Số 199 Trần Anh Tông, Q. Thanh Khê, TP. Đà Nẵng</p>
                        </div>
                      </div>
                      
                      {/* Column 3 */}
                      <div className="w-[32%] flex flex-col gap-1 text-left">
                        <div>
                          <p className="font-bold text-slate-800 text-[8pt]">SKY-LINE Hill</p>
                          <p className="mt-0.5">Khối Hà My Đông A, Điện Bàn, Quảng Nam</p>
                        </div>
                        <div className="flex flex-col font-semibold text-slate-700 mt-1">
                          <p>(+84.236) 378 7777</p>
                          <p>(+84.236) 356 8777</p>
                        </div>
                      </div>

                      {/* Brand checkmark vector */}
                      <div className="absolute right-[-4px] top-[-4px] w-[50px] h-[38px] opacity-100 pointer-events-none flex items-center justify-center text-slate-800">
                        <svg viewBox="0 0 120 60" className="w-full h-full fill-current">
                          <path d="M 8 26 C 24 32, 50 52, 62 60 C 78 36, 102 16, 118 3 C 95 16, 76 44, 62 62 C 48 46, 25 32, 8 26 Z" fill="currentColor" />
                        </svg>
                      </div>
                    </div>
                  </div>
                )}


                </div>
                </div>
                {([]) && ([]).length > 0 && (
                  <div 
                    className="bg-white shadow-none border border-slate-300 relative text-slate-800 text-sm leading-relaxed print-page mt-8"
                    style={{ fontFamily: "'Times New Roman', Times, serif", width: "210mm", height: "auto", padding: "12.7mm 15mm 15mm 15mm", margin: "0 auto 20px auto", boxSizing: "border-box", display: "block", overflow: "hidden" }}
                  >
                    <div className="flex flex-col relative z-10 w-full" style={{ flex: "1 1 auto", minHeight: 0, overflow: "hidden" }}>
                {/* Print Watermark */}
                {studentCampusConfig?.background && (
                  <img crossOrigin={(studentCampusConfig.background || "").startsWith("data:") ? undefined : "anonymous"} className="print-watermark" src={studentCampusConfig.background} alt="Watermark" style={{ display: "block", position: "absolute", top: "22%", left: "10%", transform: "none", width: "80%", height: "auto", opacity: 0.45, zIndex: 0, pointerEvents: "none" }} />
                )}
                {/* Top Logo and Header (Synchronized perfectly with Page 1) */}
                      <div className="flex flex-col gap-1 border-b pb-2 mb-3">
                        <div className="flex items-center justify-between">
                          {studentCampusConfig?.logo ? (
                            <img crossOrigin={studentCampusConfig.logo?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig.logo} alt="Logo" className="h-12 object-contain" />
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="text-2xl font-black tracking-tight text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>SKY-LINE</span>
                              <svg className="w-6 h-6 text-slate-800" viewBox="0 0 24 24" fill="currentColor">
                                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="text-left">
                          <h4 className="font-extrabold text-sm text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>{studentSchoolName || "TRƯỜNG MẦM NON SKY-LINE"}</h4>
                        </div>
                      </div>

                      {/* Page Title */}
                      <div className="text-center my-6">
                        <h2 className="text-teal-800 uppercase mb-4" style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: "18pt", fontWeight: "bold", letterSpacing: "1px" }}>
                          DANH MỤC HỒ SƠ NHẬP HỌC
                        </h2>
                      </div>

                      {/* Checklist Table (Redesigned 2-Column, Sharp Dark Borders) */}
                      <div className="mt-4 overflow-hidden border border-slate-950">
                        <table className="w-full border-collapse text-left text-[13px] text-slate-900" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
                          <thead>
                            <tr className="bg-white border-b border-slate-950">
                              <th className="px-3 py-2.5 font-bold border-r border-slate-950 text-center uppercase text-slate-950 w-16" style={{ borderRightWidth: '1px', borderColor: '#000' }}>STT</th>
                              <th className="px-5 py-2.5 font-bold border-r border-slate-950 text-center uppercase text-slate-950" style={{ borderRightWidth: '1px', borderColor: '#000' }}>Tên hồ sơ</th>
                              <th className="p-2 p-2 font-bold text-center text-slate-950 w-32 border border-slate-200">Số lượng</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                            {([]).map((item, idx) => (
                              <tr key={item.id} className="border-b border-slate-950 last:border-b-0">
                                <td className="px-3 py-2.5 border-r border-slate-950 text-center text-slate-900" style={{ borderRightWidth: '1px', borderColor: '#000' }}>{idx + 1}</td>
                                <td className="px-5 py-2.5 border-r border-slate-950 font-medium text-slate-900" style={{ borderRightWidth: '1px', borderColor: '#000' }}>{item.name}</td>
                                <td className="p-2 p-2 text-center text-slate-950 font-bold border border-slate-200">{item.qty}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <p className="mt-8 text-[13px] text-slate-950 font-bold text-left leading-relaxed" style={{ fontFamily: "'Times New Roman', Times, serif" }}>
                        Quý phụ huynh vui lòng bổ sung hồ sơ thiếu (nếu có) trong vòng 10 ngày kể từ ngày nộp Hồ sơ.
                      </p>
                    </div>

                    
                    
                    {/* Footer Contact */}
                    {studentCampusConfig?.footer ? (
                      <div className="border-t border-slate-300 pt-3 z-10 w-full print-footer" style={{ marginTop: "40px", width: "100%", paddingLeft: "15mm", paddingRight: "15mm", boxSizing: "border-box" }}>
                        <img crossOrigin={studentCampusConfig.footer.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig.footer} alt="Footer Print" className="w-full" style={{ maxHeight: "100px", objectFit: "contain" }} />
                      </div>
                    ) : (
                      <div className="w-full pt-1 z-10 print-footer" style={{ marginTop: "40px", width: "100%", paddingLeft: "15mm", paddingRight: "15mm", boxSizing: "border-box", fontFamily: "Arial, sans-serif" }}>
                    {/* High-fidelity Header Title & Line */}
                    <div className="flex items-center gap-2 mb-2.5 w-full">
                      <span className="font-bold text-slate-800 whitespace-nowrap text-[11.5px] tracking-wide">HỆ THỐNG GIÁO DỤC SKY-LINE</span>
                      <div className="flex-grow border-t border-[#48BFE3]/70 h-0 mt-0.5"></div>
                      <span className="font-semibold text-slate-800 whitespace-nowrap lowercase text-[11px]">www.skylineschool.edu.vn</span>
                    </div>
                    
                    {/* Information Grid */}
                    <div className="flex flex-row justify-between w-full relative text-[9px]">
                      {/* Left Column (3 branches) */}
                      <div className="w-[30%] flex flex-col gap-1.5 text-left">
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">SKY-LINE Riverside</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Lô A2.4 Trần Đăng Ninh, P. Hòa Cường, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">SKY-LINE Central</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Số 48 Nguyễn Du, P. Hải Châu, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">SKY-LINE Global</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Lô A2 Trần Đăng Ninh, P. Hòa Cường, TP. Đà Nẵng</p>
                        </div>
                      </div>

                      {/* Middle Column (3 branches) */}
                      <div className="w-[30%] flex flex-col gap-1.5 text-left">
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">SKY-LINE Beach</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Số 199 Trần Anh Tông, P. Thanh Khê, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">SKY-LINE Hill</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Khối Hà My Đông A, P. Điện Bàn Đông, TP. Đà Nẵng</p>
                        </div>
                        <div>
                          <p className="font-bold text-slate-800 text-[9.5px] leading-tight">Trung tâm sống thành công - SLS</p>
                          <p className="text-[#555555] text-[8.5px] leading-tight mt-0.5">Số 48 Nguyễn Du, P. Hải Châu, TP. Đà Nẵng</p>
                        </div>
                      </div>

                      {/* Right Column (Contacts) */}
                      <div className="w-[30%] flex items-center justify-end gap-2 text-right self-center">
                        <div className="w-4.5 h-4.5 rounded-full border border-slate-800 flex items-center justify-center flex-shrink-0 p-[3.5px] scale-[0.85]">
                          <Phone className="w-full h-full text-slate-800" fill="currentColor" />
                        </div>
                        <div className="flex flex-col text-[8.5px] font-semibold text-slate-800 tracking-tight leading-tight">
                          <p>(+84.236) 378 7777</p>
                          <p>(+84.236) 356 8777</p>
                          <p>(+84.236) 378 7779</p>
                          <p>(+84.235) 375 1777</p>
                        </div>
                      </div>
                    </div>

                    {/* The Large Elegant Teal Checkmark Vector positioned absolute over the right corner */}
                    <div className="absolute right-[-5px] top-[2px] w-16 h-12 opacity-100 pointer-events-none flex items-center justify-center text-slate-800">
                      <svg viewBox="0 0 120 60" className="w-full h-full fill-current" style={{ filter: "drop-shadow(0px 1px 1px rgba(0,166,169,0.1))" }}>
                        <path d="M 8 26 C 24 32, 50 52, 62 60 C 78 36, 102 16, 118 3 C 95 16, 76 44, 62 62 C 48 46, 25 32, 8 26 Z" />
                      </svg>
                    </div>
                  </div>
                )}

                {/* PAGE 3+: ASSESSMENT DETAILS (Specific for Child Development Standard) */}
                {selectedReportStudent.scores && selectedReportStudent.scores.map((sc) => {
                  const subject = sc.subject || {};
                  const subName = (subject.name || "").toLowerCase().normalize("NFC");
                  const subCode = (subject.code || "").toLowerCase();
                  const isChildDev = subName.includes("chuẩn phát triển") || subCode.includes("cpt") || subCode.includes("tci");
                  
                  if (!isChildDev) return null;

                  let scoreVals = [];
                  try { if (sc.scores) { const parsed = JSON.parse(sc.scores); scoreVals = Array.isArray(parsed) ? parsed : [parsed]; } } catch { scoreVals = [sc.scores]; }
                  
                  let parsedCols = { scores: [] };
                  try { if (subject.columnNames) { const parsed = JSON.parse(subject.columnNames); parsedCols = { scores: Array.isArray(parsed.scores) ? parsed.scores : [] }; } } catch {}

                  const failedCriteria = scoreVals.map((v, idx) => ["2", "Không đạt", "KHONG_DAT"].includes(String(v ?? "").trim()) ? (parsedCols.scores[idx] || (isChildDev ? [
    "Chỉ số 65. Có thói quen chào hỏi, cảm ơn, xin phép và xưng hô lễ phép với người lớn",
    "Chỉ số 74. Tập trung chú ý thực hiện nhiệm vụ và hoạt động.",
    "Chỉ số 16. Nhận biết về tên gọi, đặc điểm bên ngoài, giới tính, sở thích, điểm mạnh, điểm yếu của bản thân.",
    "Chỉ số 14. Nhận ra tình huống nguy hiểm và biết cách xử lý phù hợp.",
    "Chỉ số 33. Sử dụng lời nói, hành vi lịch sự trong giao tiếp.",
    "Chỉ số 31. Nghe và phản hồi thông tin đơn giản.",
    "Chỉ số 48. Gọi tên các ngày trong tuần theo thứ tự.",
    "Chỉ số 47. Xác định được vị trí (trong, ngoài, trên, dưới, sau, phải, trái) của một vật so với một vật khác.",
    "Chỉ số 51. Phân loại một số sự vật thành nhóm theo đặc điểm chung và gọi tên nhóm.",
    "Chỉ số 45. Xác định một số hình phẳng và hình khối đơn giản trong cuộc sống xung quanh.",
    "Chỉ số 42,43. Tách, gộp số lượng trong phạm vi 10; so sánh, thêm bớt số lượng trong phạm vi 10.",
    "Chỉ số 38. Nhận biết và gọi tên chữ cái trong bảng chữ cái Tiếng Việt.",
    "Chỉ số 41. Bắt chước hành vi “viết”",
    "Chỉ số 9. Thực hiện các việc tự phục vụ không cần sự giúp đỡ.",
    "Chỉ số 60. Thể hiện ý tưởng, cảm xúc của bản thân thông qua hát, vận động theo nhạc.",
    "Chỉ số 61. Tô màu kín, không chờm ra ngoài đường viền các hình có chi tiết nhỏ."
][idx] : ("Tiêu chí " + (idx + 1)))) : null).filter(Boolean);
                  const skippedCriteria = scoreVals.map((v, idx) => ["1", "Không làm", "KHONG_LAM"].includes(String(v ?? "").trim()) ? (parsedCols.scores[idx] || (isChildDev ? [
    "Chỉ số 65. Có thói quen chào hỏi, cảm ơn, xin phép và xưng hô lễ phép với người lớn",
    "Chỉ số 74. Tập trung chú ý thực hiện nhiệm vụ và hoạt động.",
    "Chỉ số 16. Nhận biết về tên gọi, đặc điểm bên ngoài, giới tính, sở thích, điểm mạnh, điểm yếu của bản thân.",
    "Chỉ số 14. Nhận ra tình huống nguy hiểm và biết cách xử lý phù hợp.",
    "Chỉ số 33. Sử dụng lời nói, hành vi lịch sự trong giao tiếp.",
    "Chỉ số 31. Nghe và phản hồi thông tin đơn giản.",
    "Chỉ số 48. Gọi tên các ngày trong tuần theo thứ tự.",
    "Chỉ số 47. Xác định được vị trí (trong, ngoài, trên, dưới, sau, phải, trái) của một vật so với một vật khác.",
    "Chỉ số 51. Phân loại một số sự vật thành nhóm theo đặc điểm chung và gọi tên nhóm.",
    "Chỉ số 45. Xác định một số hình phẳng và hình khối đơn giản trong cuộc sống xung quanh.",
    "Chỉ số 42,43. Tách, gộp số lượng trong phạm vi 10; so sánh, thêm bớt số lượng trong phạm vi 10.",
    "Chỉ số 38. Nhận biết và gọi tên chữ cái trong bảng chữ cái Tiếng Việt.",
    "Chỉ số 41. Bắt chước hành vi “viết”",
    "Chỉ số 9. Thực hiện các việc tự phục vụ không cần sự giúp đỡ.",
    "Chỉ số 60. Thể hiện ý tưởng, cảm xúc của bản thân thông qua hát, vận động theo nhạc.",
    "Chỉ số 61. Tô màu kín, không chờm ra ngoài đường viền các hình có chi tiết nhỏ."
][idx] : ("Tiêu chí " + (idx + 1)))) : null).filter(Boolean);

                  if (failedCriteria.length === 0 && skippedCriteria.length === 0) return null;

                  return (
                    <div 
                      key={"assessment_page_" + sc.id}
                      className="bg-white shadow-none border border-slate-300 relative text-slate-800 text-sm leading-relaxed print-page mt-8"
                      style={{ fontFamily: "'Times New Roman', Times, serif", width: "210mm", height: "auto", padding: "12.7mm 15mm 15mm 15mm", margin: "0 auto 20px auto", boxSizing: "border-box", display: "block", overflow: "hidden" }}
                    >
                      <div className="flex flex-col relative z-10 w-full" style={{ flex: "1 1 auto", minHeight: 0, overflow: "hidden" }}>
                        {/* Print Watermark */}
                        {studentCampusConfig?.background && (
                          <img crossOrigin={(studentCampusConfig.background || "").startsWith("data:") ? undefined : "anonymous"} className="print-watermark" src={studentCampusConfig.background} alt="Watermark" style={{ display: "block", position: "absolute", top: "22%", left: "10%", transform: "none", width: "80%", height: "auto", opacity: 0.45, zIndex: 0, pointerEvents: "none" }} />
                        )}
                        
                        {/* Top Logo and Header */}
                        <div className="flex flex-col gap-1 border-b pb-2 mb-3">
                          <div className="flex items-center justify-between">
                            {studentCampusConfig?.logo ? (
                              <img crossOrigin={studentCampusConfig.logo?.startsWith("data:") ? undefined : "anonymous"} src={studentCampusConfig.logo} alt="Logo" className="h-12 object-contain" />
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <span className="text-2xl font-black tracking-tight text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>SKY-LINE</span>
                                <svg className="w-6 h-6 text-slate-800" viewBox="0 0 24 24" fill="currentColor">
                                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                                </svg>
                              </div>
                            )}
                          </div>
                          <div className="text-left">
                            <h4 className="font-extrabold text-sm text-slate-800" style={{ fontFamily: "Arial, sans-serif" }}>{studentSchoolName || "TRƯỜNG MẦM NON SKY-LINE"}</h4>
                          </div>
                        </div>

                        <div className="text-center my-6">
                          <h2 className="text-teal-800 mb-2" style={{ fontSize: "18pt", fontWeight: "bold", letterSpacing: "1px" }}>CHI TIẾT ĐÁNH GIÁ</h2>
                          <h3 className="text-lg font-bold text-slate-700">{subject.name}</h3>
                        </div>

                        <div className="space-y-8 mt-4">
                          {failedCriteria.length > 0 && (
                            <div className="space-y-3">
                              <h4 className="text-base font-bold text-slate-800 border-b border-rose-200 pb-1 tracking-wide">Các tiêu chí chưa đạt</h4>
                              <ul className="space-y-2 list-none">
                                {failedCriteria.map((name, i) => (
                                  <li key={i} className="flex items-start gap-3 text-[14px]">
                                    <span className="mt-1.5 w-1.5 h-1.5 shrink-0 text-xs font-semibold"></span>
                                    {name}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {skippedCriteria.length > 0 && (
                            <div className="space-y-3">
                              <h4 className="text-base font-bold text-slate-600 border-b border-slate-300 pb-1 tracking-wide">Các tiêu chí chưa thực hiện</h4>
                              <ul className="space-y-2 list-none">
                                {skippedCriteria.map((name, i) => (
                                  <li key={i} className="flex items-start gap-3 text-[14px]">
                                    <span className="mt-1.5 w-1.5 h-1.5 rounded-none bg-slate-400 shrink-0"></span>
                                    {name}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer Contact */}
                      {null ? (
                        <div className="border-t border-slate-300 pt-3 z-10 w-full print-footer" style={{ marginTop: "40px", width: "100%", paddingLeft: "15mm", paddingRight: "15mm", boxSizing: "border-box" }}>
                          <img crossOrigin={({}).footer?.startsWith("data:") ? undefined : "anonymous"} src={({}).footer} alt="Footer Print" className="w-full" style={{ maxHeight: "100px", objectFit: "contain" }} />
                        </div>
                      ) : (
                        <div className="w-full pt-1 z-10 print-footer" style={{ marginTop: "40px", width: "100%", paddingLeft: "15mm", paddingRight: "15mm", boxSizing: "border-box", fontFamily: "Arial, sans-serif" }}>
                          <div className="flex items-center gap-2 mb-2.5 w-full">
                            <span className="font-bold text-slate-800 whitespace-nowrap text-[11.5px] tracking-wide">HỆ THỐNG GIÁO DỤC SKY-LINE</span>
                            <div className="flex-grow border-t border-[#48BFE3]/70 h-0 mt-0.5"></div>
                          </div>
                          <div className="flex flex-row justify-between w-full relative text-[9px]">
                            <div className="w-full text-center">
                              <p className="text-[#555555] text-[8.5px]">www.skylineschool.edu.vn | Hotline: (+84.236) 378 7777</p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        </div>
      </div>
    )}
      {/* Email Modal Overlay */}
                  {/* Modal: Config */}
      <Modal open={cfgModal} onClose={() => setCfgModal(false)} title={editCfg ?"Sửa danh mục":"Thêm danh mục"} footer={<><button onClick={() => setCfgModal(false)} className="flex-1 text-xs font-black text-slate-400">Hủy</button><button onClick={saveCfg} className="flex-1 py-3.5 bg-[#48BFE3] text-white rounded-none text-xs font-black">Lưu</button></>}>
        <div className="space-y-4">
          <Field label="Loại" required><select value={cfgForm.categoryType} onChange={e => setCfgForm({...cfgForm, categoryType: e.target.value})} className={inp}><option value="">-- Chọn loại --</option><option value="criteria">Diện KS</option><option value="system">Hệ KS</option></select></Field>
          <Field label="Mã" required><input value={cfgForm.code} onChange={e => setCfgForm({...cfgForm, code: e.target.value})} disabled={!!editCfg} className={inp} placeholder="TUYEN_MOI" /></Field>
          <Field label="Tên" required><input value={cfgForm.name} onChange={e => setCfgForm({...cfgForm, name: e.target.value})} className={inp} placeholder="Tuyển mới" /></Field>
        </div>
      </Modal>

      {/* Modal: Đánh giá Phát triển trẻ */}
      <Modal
        open={evalModal}
        onClose={() => setEvalModal(false)}
        title={`Phiếu đánh giá phát triển: ${evalStudent?.fullName || ""}`}
        size="xl"
        footer={isAssessmentLocked ? (
          <div className="flex items-center justify-end w-full">
            <button onClick={() => setEvalModal(false)} className="px-5 py-2.5 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-700 font-semibold rounded-xl transition-colors cursor-pointer text-xs">
              Đóng
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 w-full px-6 py-4 bg-[#F8FAFC] border-t border-[#E2E8F0] -mx-6 -mb-6 mt-6 rounded-b-2xl">
            <button
              type="button"
              onClick={() => {
                if (evalStudent?.id) {
                  setEvalModal(false);
                  setWorkflowDrawerStudentId(evalStudent.id);
                }
              }}
              className="px-4 py-2.5 rounded-xl border border-[#008B85] bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 text-[#003B3A] text-xs font-semibold transition-colors cursor-pointer"
            >
              Mở Hồ sơ B1–B13 (Tâm lý BM.09 / Hẹn trải nghiệm / Xuất thư)
            </button>
            <div className="flex items-center gap-2.5">
              <button onClick={() => setEvalModal(false)} className="px-5 py-2.5 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-600 font-semibold rounded-xl transition-colors cursor-pointer text-xs">
                Đóng
              </button>
              <button
                onClick={saveEvaluation}
                disabled={savingEval || devLoading}
                className="px-6 py-2.5 bg-[#003B3A] hover:bg-[#005854] text-white font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer text-xs"
              >
                {savingEval ? "Đang lưu..." : "Lưu đánh giá & phê duyệt"}
              </button>
            </div>
          </div>
        )}
      >
        <div className="space-y-5">
          {isAssessmentLocked && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-5 py-3.5 rounded-2xl flex items-center gap-3.5">
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <p className="text-xs font-bold leading-none">Phiếu đánh giá đã hoàn thành phê duyệt</p>
                <p className="text-xs text-emerald-700 mt-1">Học sinh đã hoàn tất phê duyệt (BGH MN &amp; GĐCS). Phiếu ở trạng thái chỉ đọc để lưu trữ.</p>
              </div>
            </div>
          )}

          {/* Student Profile & Quy chế 2026 Form Mapping Banner */}
          {(() => {
            const rawSys = (evalStudent as any)?.surveySystem || evalStudent?.surveyFormType || "Hệ S";
            const sysLabel = formatPreschoolSystemLabel(rawSys);
            const formSug = suggestPreschoolForm({
              dateOfBirth: evalStudent?.dateOfBirth || null,
              grade: evalStudent?.grade || null,
              surveySystem: rawSys,
            });
            const formDef = PRESCHOOL_FORM_REGISTRY[formSug.suggestedFormCode];
            return (
              <div className="space-y-3">
                <div className="bg-[#F8FAFC] p-5 rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] flex flex-col md:flex-row items-start md:items-center justify-between gap-5">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
                      <Baby className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-[11px] font-semibold text-[#00736E] leading-none mb-1">
                        Biểu mẫu quy chế 2026 · {formSug.suggestedFormCode} (v{formSug.formVersion})
                      </p>
                      <h4 className="text-base font-bold text-[#003B3A] leading-tight">{evalStudent?.fullName}</h4>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5 tabular-nums">
                        <span className="text-[11px] font-semibold text-slate-700 bg-white px-2 py-0.5 rounded-md border border-[#E2E8F0]">
                          {evalStudent?.studentCode}
                        </span>
                        <span className="text-[11px] font-semibold text-[#003B3A] bg-[#F0FDFA] px-2 py-0.5 rounded-md border border-teal-200">
                          {sysLabel}
                        </span>
                        {formDef && (
                          <span className="text-[11px] text-slate-600">{formDef.shortTitle}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-t md:border-t-0 border-[#E2E8F0] pt-3 md:pt-0 w-full md:w-auto text-xs tabular-nums">
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block mb-1">Nhóm tuổi</span>
                      <span className="font-semibold text-[#003B3A] bg-white px-2.5 py-1 rounded-lg border border-[#E2E8F0] inline-block">{evalStudent?.grade || "—"}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block mb-1">Khối lớp</span>
                      <span className="font-semibold text-slate-800 bg-white px-2.5 py-1 rounded-lg border border-[#E2E8F0] inline-block">{getStandardGrade(evalStudent?.grade)}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block mb-1">Cơ sở</span>
                      <span className="font-semibold text-[#00736E] bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200 inline-block">{evalStudent?.admissionCampus || "—"}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block mb-1">GV khảo sát</span>
                      <span className="font-semibold text-slate-700 bg-white px-2.5 py-1 rounded-lg border border-[#E2E8F0] truncate max-w-[140px] inline-block align-bottom" title={assignedTeachers}>{assignedTeachers || "Chưa phân công"}</span>
                    </div>
                    <div>
                      <span className="text-[11px] font-medium text-slate-500 block mb-1">Y tế (B4A)</span>
                      <span className="font-semibold text-[#00736E] bg-white px-2.5 py-1 rounded-lg border border-teal-200 truncate max-w-[140px] inline-block align-bottom" title={evalStudent?.assignedMedicalStaff || "Chưa phân công Tổ Y tế"}>
                        {evalStudent?.assignedMedicalStaff || "Chưa phân công"}
                      </span>
                    </div>
                  </div>
                </div>

                {formSug.isAgeBoundary && formSug.boundaryReason && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span><strong>Mốc tuổi giáp ranh:</strong> {formSug.boundaryReason}</span>
                  </div>
                )}
              </div>
            );
          })()}

          {(() => {
            const isSurveyReadOnly = devTab === "xetDuyet" || isAssessmentLocked;
            return (
              <>
                {devLoading ? (
                  <div className="flex flex-col items-center justify-center py-12 gap-3">
                    <Loader2 className="w-7 h-7 text-[#00A19A] animate-spin" />
                    <span className="text-slate-500 font-semibold text-xs">Đang tải thông tin kết quả khảo sát...</span>
                  </div>
                ) : devAreas.length === 0 ? (
                  <div className="text-center text-slate-500 font-semibold text-xs py-10 bg-slate-50 border border-dashed border-slate-200 rounded-2xl">
                    Chưa cấu hình tiêu chí nào cho nhóm tuổi: {evalStudent?.grade}
                  </div>
                ) : isSurveyReadOnly ? (
                  /* CHẾ ĐỘ XÉT DUYỆT: CHỈ HIỆN THÔNG TIN KẾT QUẢ KHẢO SÁT (CHỈ ĐỌC, KHÔNG HIỆN BẢN CHO SỬA) */
                  <div className="space-y-4">
                    {(() => {
                      const allCriteria = devAreas.flatMap(a => a.criteria || []);
                      const nonPhysicalCriteria = devAreas.flatMap(area => {
                        const isTheChat = area.code === "THE_CHAT" || area.code?.includes("THE_CHAT") || area.name?.toLowerCase().includes("thể chất");
                        return (area.criteria || []).filter(crit => {
                          const isH = isTheChat && (crit.code?.endsWith("_01") || crit.name?.toLowerCase().includes("chiều cao"));
                          const isW = isTheChat && (crit.code?.endsWith("_02") || crit.name?.toLowerCase().includes("cân nặng"));
                          return !isH && !isW;
                        });
                      });
                      const scoredCount = nonPhysicalCriteria.filter(c => studentScores[c.id]?.result).length;
                      const datTotal = nonPhysicalCriteria.filter(c => studentScores[c.id]?.result === "DAT").length;
                      const khongDatTotal = nonPhysicalCriteria.filter(c => studentScores[c.id]?.result === "KHONG_DAT").length;
                      const chuaThTotal = nonPhysicalCriteria.filter(c => studentScores[c.id]?.result === "CHUA_THE_HIEN").length;
                      const pct = scoredCount > 0 ? Math.round((datTotal / scoredCount) * 100) : 0;
                      const bmiVal = calculateBMI();
                      const bmiClass = bmiVal ? getBMIClassification(bmiVal) : null;

                      return (
                        <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-4 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                          <div className="flex items-center gap-2">
                            <span className="w-1.5 h-5 rounded-full bg-[#003B3A]" />
                            <div>
                              <h4 className="text-xs font-bold text-[#003B3A]">Thông tin kết quả khảo sát (chỉ đọc)</h4>
                              <p className="text-[11px] text-slate-500">
                                Tổng {allCriteria.length} tiêu chí · Đã chấm {scoredCount}/{nonPhysicalCriteria.length} tiêu chí phát triển
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              Đạt: {datTotal}/{scoredCount || nonPhysicalCriteria.length} ({pct}%)
                            </span>
                            {chuaThTotal > 0 && (
                              <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                                Chưa thể hiện: {chuaThTotal}
                              </span>
                            )}
                            {khongDatTotal > 0 && (
                              <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-semibold">
                                Không đạt: {khongDatTotal}
                              </span>
                            )}
                            {bmiVal && bmiClass && (
                              <span className={`px-2.5 py-1 rounded-lg border font-semibold ${bmiClass.color}`}>
                                BMI: {bmiVal.toFixed(1)} ({bmiClass.label})
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                      <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
                        <table className="w-full text-left border-collapse">
                          <thead className="bg-[#003B3A] border-b border-[#003B3A] sticky top-0 z-10">
                            <tr className="text-[11px] font-semibold whitespace-nowrap">
                              <th className="py-2.5 px-3 text-white w-[22%]">Lĩnh vực</th>
                              <th className="py-2.5 px-3 text-white w-[42%]">Tiêu chí khảo sát</th>
                              <th className="py-2.5 px-3 text-[#5EEAD4] w-[16%] text-center">Kết quả</th>
                              <th className="py-2.5 px-3 text-teal-100 w-[20%]">Ghi chú quan sát</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                            {devAreas.flatMap(area => {
                              const isTheChat = area.code === "THE_CHAT" || area.code?.includes("THE_CHAT") || area.name?.toLowerCase().includes("thể chất");
                              return (area.criteria || []).map((crit, idx) => {
                                const isHeight = isTheChat && (crit.code?.endsWith("_01") || crit.name?.toLowerCase().includes("chiều cao"));
                                const isWeight = isTheChat && (crit.code?.endsWith("_02") || crit.name?.toLowerCase().includes("cân nặng"));
                                const isPhysical = isHeight || isWeight;
                                const sc = studentScores[crit.id];
                                const rawNote = sc?.note || "";
                                const pipeIdx = rawNote.indexOf("|");
                                const measureVal = pipeIdx >= 0 ? rawNote.substring(0, pipeIdx).trim() : (isPhysical ? rawNote.trim() : "");
                                const obsVal = pipeIdx >= 0 ? rawNote.substring(pipeIdx + 1).trim() : (isPhysical ? "" : rawNote.trim());

                                return (
                                  <tr key={crit.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                                    <td className="py-2.5 px-3 font-semibold text-[#003B3A] align-middle">
                                      {idx === 0 ? area.name : <span className="text-slate-300">↳</span>}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-700 align-middle leading-snug">
                                      <span className="text-slate-400 mr-1.5 font-semibold">{idx + 1}.</span>
                                      {crit.name}
                                    </td>
                                    <td className="py-2.5 px-3 text-center align-middle">
                                      {isPhysical ? (
                                        <span className="inline-flex px-2 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[11px] font-semibold">
                                          {measureVal || "Chưa đo"}
                                        </span>
                                      ) : sc?.result === "DAT" ? (
                                        <span className="inline-flex px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                          Đạt
                                        </span>
                                      ) : sc?.result === "KHONG_DAT" ? (
                                        <span className="inline-flex px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 text-[11px] font-semibold">
                                          Không đạt
                                        </span>
                                      ) : sc?.result === "CHUA_THE_HIEN" ? (
                                        <span className="inline-flex px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[11px] font-semibold">
                                          Chưa thể hiện
                                        </span>
                                      ) : (
                                        <span className="text-[11px] text-slate-400">—</span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-3 text-slate-600 align-middle">
                                      {obsVal || <span className="text-slate-300">—</span>}
                                    </td>
                                  </tr>
                                );
                              });
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Đánh giá chung (chỉ đọc) */}
                    <div className="bg-[#F8FAFC] p-4 rounded-2xl border border-[#E2E8F0] space-y-3">
                      <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-2">
                        <ClipboardList className="w-4 h-4 text-[#003B3A]" />
                        <h4 className="text-xs font-bold text-[#003B3A]">Nhận xét &amp; Đánh giá chung của GV khảo sát</h4>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                        <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                          <span className="block text-[11px] font-semibold text-slate-500 mb-1">Đánh giá chuyên môn</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                            {devProfComment || <span className="text-slate-400 italic">Chưa có nhận xét</span>}
                          </p>
                        </div>
                        <div className="bg-white rounded-xl border border-[#E2E8F0] p-3">
                          <span className="block text-[11px] font-semibold text-slate-500 mb-1">Đánh giá tâm lý</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                            {devPsyComment || <span className="text-slate-400 italic">Chưa có nhận xét</span>}
                          </p>
                        </div>
                        <div className="bg-amber-50/50 rounded-xl border border-amber-200/70 p-3">
                          <span className="block text-[11px] font-semibold text-amber-800 mb-1">Lưu ý quan trọng</span>
                          <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
                            {devNote || <span className="text-slate-400 italic">Không có lưu ý đặc biệt</span>}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-5">
                      {devAreas.map(area => (
                        <div key={area.id} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                          
                          {/* Area Title Bar */}
                          <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                            <div className="flex items-center gap-2.5">
                              <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: area.color || "#00A19A" }} />
                              <h4 className="font-bold text-[#003B3A] text-xs">{area.name}</h4>
                            </div>
                            {(area.code === "THE_CHAT" || area.name?.toLowerCase().includes("thể chất")) && (() => {
                              const bmiVal = calculateBMI();
                              const bmiClass = bmiVal ? getBMIClassification(bmiVal) : null;
                              if (!bmiVal || !bmiClass) return null;
                              return (
                                <div className={`flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold tabular-nums ${bmiClass.color}`}>
                                  <div className={`w-2 h-2 rounded-full ${bmiClass.dot}`} />
                                  <span>BMI: {bmiVal.toFixed(1)} ({bmiClass.label})</span>
                                </div>
                              );
                            })()}
                          </div>

                          {/* Criteria Items List */}
                          <div className="divide-y divide-slate-100 px-6">
                            {area.criteria.map((crit, idx) => {
                              const isTheChat = area.code === "THE_CHAT" || area.code?.includes("THE_CHAT") || area.name?.toLowerCase().includes("thể chất");
                              const isHeight = isTheChat && (crit.code?.endsWith("_01") || crit.name?.toLowerCase().includes("chiều cao"));
                              const isWeight = isTheChat && (crit.code?.endsWith("_02") || crit.name?.toLowerCase().includes("cân nặng"));
                              const isPhysical = isHeight || isWeight;
                              const unit = isHeight ? "cm" : "kg";

                              const rawNote = studentScores[crit.id]?.note || "";
                              const pipeIdx = rawNote.indexOf("|");
                              const rawMeasure = pipeIdx >= 0 ? rawNote.substring(0, pipeIdx) : rawNote;
                              const rawObs = pipeIdx >= 0 ? rawNote.substring(pipeIdx + 1) : "";
                              const parsedNum = parseFloat(rawMeasure.replace(/[^\d.]/g, ""));
                              const numStr = (isPhysical && !isNaN(parsedNum) && parsedNum > 0) ? String(parsedNum) : "";

                              const updatePhysical = (newNum: string, newObs: string) => {
                                let combined = "";
                                if (newNum && newObs) combined = `${newNum} ${unit}|${newObs}`;
                                else if (newNum) combined = `${newNum} ${unit}`;
                                else if (newObs) combined = `|${newObs}`;
                                setStudentScores(prev => ({
                                  ...prev,
                                  [crit.id]: { result: newNum ? "DAT" : (prev[crit.id]?.result || "CHUA_THE_HIEN"), note: combined }
                                }));
                              };

                              const radioOpts = [
                                { key: "CHUA_THE_HIEN", label: "Chưa thể hiện", color: "peer-checked:bg-slate-100 peer-checked:text-slate-700 peer-checked:border-slate-350 border-slate-200 text-slate-500 hover:bg-slate-50/50" },
                                { key: "DAT", label: "Đạt", color: "peer-checked:bg-emerald-500 peer-checked:text-white peer-checked:border-emerald-500 border-slate-200 text-emerald-600 hover:bg-emerald-50/50 hover:text-slate-800 hover:border-emerald-200" },
                                { key: "KHONG_DAT", label: "Không đạt", color: "peer-checked:bg-rose-500 peer-checked:text-white peer-checked:border-rose-500 border-slate-200 text-rose-600 hover:bg-rose-50/50 hover:text-slate-800 hover:border-rose-200" }
                              ];

                              return (
                                <div key={crit.id} className="py-5 flex flex-col gap-3">
                                  
                                  {/* Criterion Row Layout (Responsive flex) */}
                                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                    <p className="text-xs font-bold text-slate-700 flex items-start gap-2.5 leading-relaxed flex-1">
                                      <span className="flex-shrink-0 w-5 h-5 rounded-full bg-slate-100 text-slate-500 text-[10px] font-black flex items-center justify-center border border-slate-200/50">
                                        {idx + 1}
                                      </span>
                                      {crit.name}
                                    </p>

                                    {/* Options choices group — ẩn trên dòng chỉ số đo Y tế B4A (Chiều cao / Cân nặng) */}
                                    {isPhysical ? (
                                      <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-teal-200 text-[#00736E] text-[11px] font-semibold shrink-0">
                                        B4A · Chỉ số Y tế
                                      </span>
                                    ) : (
                                      <div className="flex flex-wrap gap-2 shrink-0 md:self-center">
                                        {radioOpts.map(opt => (
                                          <label key={opt.key} className={`relative flex items-center ${isAssessmentLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
                                            <input
                                              type="radio"
                                              name={`crit-${crit.id}`}
                                              checked={studentScores[crit.id]?.result === opt.key}
                                              onChange={() => setStudentScores(prev => ({
                                                ...prev,
                                                [crit.id]: { result: opt.key, note: prev[crit.id]?.note || "" }
                                              }))}
                                              disabled={isAssessmentLocked}
                                              className="sr-only peer"
                                            />
                                            <span className={`px-3.5 py-1.5 rounded-full border text-[11px] font-semibold transition-all peer-checked:ring-2 peer-checked:ring-slate-500/15 ${opt.color}`}>
                                              {opt.label}
                                            </span>
                                          </label>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {/* Suffix inputs for Thể chất (Chiều cao, Cân nặng, BMI) */}
                                  {isPhysical && (
                                    <div className="flex flex-wrap items-center gap-3 pl-8">
                                      <div className="flex items-center bg-[#F8FAFC] border border-slate-200 rounded-2xl overflow-hidden focus-within:border-[#48BFE3] focus-within:ring-4 focus-within:ring-[#48BFE3]/10 transition-all shadow-xs">
                                        <input
                                          type="number"
                                          step={isHeight ? "1" : "0.1"}
                                          min="0"
                                          max={isHeight ? "250" : "150"}
                                          value={numStr}
                                          onChange={e => updatePhysical(e.target.value, rawObs)}
                                          placeholder={isHeight ? "0" : "0.0"}
                                          disabled={isAssessmentLocked}
                                          className="w-16 text-sm font-black text-slate-800 outline-none bg-transparent text-center px-2 py-2 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none disabled:text-slate-400 disabled:cursor-not-allowed"
                                        />
                                        <div className="text-[10px] font-black text-slate-400 select-none min-w-[36px] text-center bg-slate-100/80 border-l border-slate-200 py-2.5">
                                          {unit}
                                        </div>
                                      </div>

                                      {isWeight && (() => {
                                        const bmiVal = calculateBMI();
                                        const bmiClass = bmiVal ? getBMIClassification(bmiVal) : null;
                                        if (!bmiVal || !bmiClass) {
                                          return (
                                            <div className="flex items-center gap-2 text-[10px] font-bold text-slate-450 bg-[#F8FAFC] px-3 py-2.5 rounded-2xl border border-slate-200/50">
                                              <span className="font-black text-slate-400">BMI:</span>
                                              <span className="font-mono text-slate-450">— (nhập chiều cao trước)</span>
                                            </div>
                                          );
                                        }
                                        return (
                                          <div className={`flex items-center gap-2 px-3.5 py-2 rounded-2xl border font-black animate-in fade-in zoom-in-95 ${bmiClass.color}`}>
                                            <div className={`w-2 h-2 rounded-full animate-pulse flex-shrink-0 ${bmiClass.dot}`} />
                                            <span className="text-[11px]">BMI:</span>
                                            <span className="text-xs font-mono">{bmiVal.toFixed(1)}</span>
                                            <span className="text-[9px] opacity-85">— {bmiClass.label}</span>
                                          </div>
                                        );
                                      })()}
                                    </div>
                                  )}

                                  {/* Observer Observation Note input */}
                                  <div className="pl-8">
                                    <input
                                      type="text"
                                      value={isPhysical ? rawObs : rawNote}
                                      onChange={e => {
                                        if (isPhysical) updatePhysical(numStr, e.target.value);
                                        else setStudentScores(prev => ({
                                          ...prev,
                                          [crit.id]: { result: prev[crit.id]?.result || "CHUA_THE_HIEN", note: e.target.value }
                                        }));
                                      }}
                                      placeholder={isAssessmentLocked ? "Không có ghi chú" : "Nhập ghi chú quan sát..."}
                                      disabled={isAssessmentLocked}
                                      className="w-full text-xs font-semibold outline-none border border-slate-200 focus:border-[#48BFE3] focus:bg-white focus:ring-4 focus:ring-[#48BFE3]/10 rounded-xl px-3 py-2 bg-[#F8FAFC] transition-all disabled:bg-slate-100/50 disabled:cursor-not-allowed disabled:text-slate-450"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* ĐÁNH GIÁ CHUNG CARD */}
                    <div className="bg-slate-50/60 p-6 rounded-3xl border border-slate-200/80 space-y-5">
                      <div className="flex items-center gap-2 border-b border-slate-200/60 pb-3 mb-1">
                        <ClipboardList className="w-4 h-4 text-slate-800" />
                        <h4 className="text-xs font-black text-[#003B3A]">Đánh giá chung</h4>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-black text-slate-500">Đánh giá chuyên môn</label>
                          <textarea
                            value={devProfComment}
                            onChange={e => setDevProfComment(e.target.value)}
                            rows={3}
                            placeholder={isAssessmentLocked ? "Chưa có nhận xét" : "Nhận xét về sự phát triển chuyên môn của trẻ..."}
                            disabled={isAssessmentLocked}
                            className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs font-semibold outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 transition-all resize-none placeholder:text-slate-400 disabled:bg-slate-100/50 disabled:cursor-not-allowed disabled:text-slate-500"
                          />
                        </div>

                        <div className="flex flex-col gap-1.5">
                          <label className="text-[10px] font-black text-slate-500">Đánh giá tâm lý</label>
                          <textarea
                            value={devPsyComment}
                            onChange={e => setDevPsyComment(e.target.value)}
                            rows={3}
                            placeholder={isAssessmentLocked ? "Chưa có nhận xét" : "Nhận xét về trạng thái tâm lý, cảm xúc của trẻ..."}
                            disabled={isAssessmentLocked}
                            className="w-full bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs font-semibold outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 transition-all resize-none placeholder:text-slate-400 disabled:bg-slate-100/50 disabled:cursor-not-allowed disabled:text-slate-500"
                          />
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] font-black text-slate-500 text-slate-800">Lưu ý quan trọng</label>
                        <textarea
                          value={devNote}
                          onChange={e => setDevNote(e.target.value)}
                          rows={2}
                          placeholder={isAssessmentLocked ? "Không có lưu ý đặc biệt" : "Những điểm cần lưu ý đặc biệt..."}
                          disabled={isAssessmentLocked}
                          className="w-full bg-[#FCFBF8] border border-[#F59E0B]/30 focus:border-[#F59E0B] focus:ring-4 focus:ring-[#F59E0B]/10 rounded-2xl px-4 py-3 text-xs font-semibold outline-none transition-all resize-none placeholder:text-slate-400 disabled:bg-slate-100/50 disabled:cursor-not-allowed disabled:text-slate-500 shadow-xs"
                        />
                      </div>
                    </div>
                  </>
                )}
              </>
            );
          })()}

          {/* B6 / B9A: NHÓM TRƯỞNG MẦM NON RÀ SOÁT & ĐỊNH TUYẾN → B10: GĐCS PHÊ DUYỆT */}
          {(() => {
            const userCampuses = campuses.filter(c => currentUser?.campusIds?.includes(c.id));
            const hasCampusMatch = currentUser?.campusIds?.length === 0 || userCampuses.some(c => 
              isPreschoolCampusMatch(evalStudent?.admissionCampus, c.campusCode, c.campusName)
            );

            const canApproveBGH = (isSystemAdmin || isBGHUser) && hasCampusMatch;
            const isBghRoutedToB10 =
              bghApprovalStatus === "DE_XUAT_DAT" ||
              bghApprovalStatus === "DE_XUAT_CHUA_DAT" ||
              bghApprovalStatus === "DAT_MIEN_HOC_THU" ||
              bghApprovalStatus === "DAT" ||
              bghApprovalStatus === "KHONG_DAT" ||
              evalStudent?.probationaryBghStatus === "DAT";
            const canApproveGDCS = (isSystemAdmin || isGDCSUser) && hasCampusMatch && (isBghRoutedToB10 || Boolean(gdcsApprovalStatus));
            const userCampusNames = userCampuses.map(c => c.campusName).join(", ");

            const psyTeachers = (teachers || []).filter((t: any) => {
              const dept = String(t.departmentRel?.name || "").toLowerCase().normalize("NFC");
              const role = String(t.user?.role || "").toUpperCase();
              return dept.includes("tâm lý") || dept.includes("tam ly") || dept.includes("tham vấn") || role === "TAM_LY";
            });
            const otherTeachers = (teachers || []).filter((t: any) => !psyTeachers.includes(t));

            const getCalculatedResult = () => {
              const bgh = bghApprovalStatus || "";
              const gdcs = gdcsApprovalStatus || "";
              if (gdcs === "DAT" || gdcs === "DAT_MIEN_HOC_THU") return "Đạt";
              if (gdcs === "KHONG_DAT") return "Chưa đạt";
              const resolved = resolvePreschoolAdmissionResult({ bghStatus: bgh, gdcsStatus: gdcs });
              if (resolved) return resolved;
              if (bgh === "DE_XUAT_DAT") return "Đề xuất Đạt → Trình B10";
              if (bgh === "DE_XUAT_CHUA_DAT") return "Đề xuất Chưa đạt → B10";
              if (bgh === "CAN_PV_TAM_LY") return "Cần PV tâm lý (B7A)";
              if (bgh === "HEN_TRAI_NGHIEM") return "Hẹn trải nghiệm (B7B)";
              if (bgh === "KHONG_DAT") return "Chưa đạt";
              return "Chưa rà soát";
            };

            const calcRes = getCalculatedResult();

            const getCalcBadge = (res: string) => {
              if (res === "Đạt" || (res === "Đạt - Miễn Học Trải Nghiệm" || res === "Đạt - Miễn Học Thử") || res === "Đề xuất Đạt → Trình B10") {
                return <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-1">✓ {res}</span>;
              }
              if (res === "Hẹn trải nghiệm (B7B)" || (res === "Đạt - Học Trải Nghiệm" || res === "Đạt - Học Thử") || (res === "Học trải nghiệm" || res === "Học thử")) {
                return <span className="text-xs font-bold text-[#00736E] bg-[#F0FDFA] border border-teal-200 rounded-full px-2.5 py-1">{res}</span>;
              }
              if (res === "Cần PV tâm lý (B7A)") {
                return <span className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-1">{res}</span>;
              }
              if (res === "Chưa đạt" || res === "Không đạt" || res === "Đề xuất Chưa đạt → B10") {
                return <span className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 rounded-full px-2.5 py-1">✕ {res}</span>;
              }
              return <span className="text-xs font-semibold text-slate-500 bg-slate-100 border border-slate-200 rounded-full px-2.5 py-1">{res}</span>;
            };

            return (
              <div className="space-y-4">
                {/* MỤC RIÊNG (*): CẦN PV TÂM LÝ (B7A) — ĐỘC LẬP TRÊN PHIẾU */}
                {(() => {
                  const filteredPsyTeachers = evalPsyDeptId
                    ? (teachers || []).filter((t: any) => t.departmentId === evalPsyDeptId || t.departmentRel?.id === evalPsyDeptId)
                    : (psyTeachers.length > 0 ? psyTeachers : (teachers || []));
                  const psyStatus = String(evalStudent?.trialPsychologyStatus || "").toUpperCase();
                  return (
                    <div className={`rounded-2xl border p-4 space-y-3 transition-all ${evalNeedPsyB7A ? "bg-amber-50/70 border-amber-300" : "bg-white border-[#E2E8F0]"}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={evalNeedPsyB7A}
                            disabled={!canApproveBGH || isAssessmentLocked}
                            onChange={(e) => setEvalNeedPsyB7A(e.target.checked)}
                            className="w-4 h-4 rounded accent-amber-600 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-[#003B3A]">
                            <span className="text-rose-600 mr-1">*</span>
                            Cần PV tâm lý (B7A)
                          </span>
                          <span className="text-[11px] font-medium text-slate-500">
                            (Tích chọn khi phát hiện dấu hiệu cần Tổ Tâm lý phỏng vấn &amp; đánh giá)
                          </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            evalNeedPsyB7A
                              ? "bg-amber-100 text-amber-900 border-amber-300"
                              : "bg-emerald-50 text-emerald-700 border-emerald-200"
                          }`}>
                            Trạng thái: {evalNeedPsyB7A ? "Có — Cần PV tâm lý" : "Không — Không cần PV tâm lý"}
                          </span>
                          {evalNeedPsyB7A && (
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                              psyStatus === "COMPLETED" || psyStatus === "EVALUATED"
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : psyStatus === "CONFIRMED"
                                  ? "bg-teal-50 text-[#00736E] border-teal-200"
                                  : evalStudent?.trialPsychologyEmailSentAt
                                    ? "bg-amber-100 text-amber-900 border-amber-300"
                                    : "bg-white text-amber-800 border-amber-200"
                            }`}>
                              {psyStatus === "COMPLETED" || psyStatus === "EVALUATED"
                                ? "✓ GV Tâm lý đã hoàn tất đánh giá"
                                : psyStatus === "CONFIRMED"
                                  ? "✓ GV Tâm lý đã xác nhận tiếp nhận"
                                  : evalStudent?.trialPsychologyEmailSentAt
                                    ? "Đã gửi email tới GV Tâm lý & Tổ trưởng Tổ Tâm lý"
                                    : "Sẽ gửi email ngay cho GV Tâm lý & Tổ trưởng Tổ Tâm lý khi lưu"}
                            </span>
                          )}
                        </div>
                      </div>

                      {evalNeedPsyB7A && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2.5 border-t border-amber-200/80 text-xs">
                          <div>
                            <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                              Tổ chuyên môn (Tổ Tâm lý) <span className="text-rose-600">*</span>
                            </label>
                            <select
                              value={evalPsyDeptId}
                              onChange={(e) => {
                                setEvalPsyDeptId(e.target.value);
                                setEvalPsyTeacherId("");
                              }}
                              disabled={!canApproveBGH || isAssessmentLocked}
                              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                            >
                              <option value="">-- Tự động lọc Tổ Tâm lý --</option>
                              {(departments || []).map((d: any) => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-amber-900 mb-1">
                              Tên GV Tâm lý được phân công <span className="font-normal text-amber-700">(luôn CC Tổ trưởng Tổ Tâm lý)</span>
                            </label>
                            <select
                              value={evalPsyTeacherId}
                              onChange={(e) => setEvalPsyTeacherId(e.target.value)}
                              disabled={!canApproveBGH || isAssessmentLocked}
                              className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                            >
                              <option value="">-- Gửi trực tiếp Tổ trưởng Tổ Tâm lý điều phối ngay --</option>
                              {filteredPsyTeachers.map((t: any) => (
                                <option key={t.id} value={t.user?.id || t.id}>
                                  {t.teacherName} ({t.email || t.user?.email || "Chưa có email"})
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

              <div className="bg-[#F8FAFC] border border-[#E2E8F0] p-5 rounded-2xl space-y-5">
                {/* CẢNH BÁO THIẾU PHIẾU & KHUNG YÊU CẦU BỔ SUNG PHIẾU TRƯỚC KHI DUYỆT */}
                {!isAssessmentLocked && (evalFormCompleteness.isDevIncomplete || supplementPanelOpen) && (
                  <div className="rounded-2xl border border-amber-300 border-l-4 border-l-amber-600 bg-amber-50/80 p-4 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <h5 className="text-xs font-bold text-amber-950">
                            {evalFormCompleteness.isDevIncomplete
                              ? "Phiếu đánh giá chưa hoàn thành — Yêu cầu bổ sung phiếu trước khi Duyệt"
                              : "Yêu cầu bổ sung phiếu đánh giá trước khi Duyệt"}
                          </h5>
                          {evalFormCompleteness.missingItems.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-amber-900 font-medium tabular-nums">
                              {evalFormCompleteness.missingItems.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-amber-900">
                              Gửi email yêu cầu GV khảo sát / Tổ Y tế bổ sung thông tin phiếu đánh giá trước khi thực hiện phê duyệt.
                            </p>
                          )}
                        </div>
                      </div>
                      {(canApproveBGH || isGDCSUser || isSystemAdmin) && !supplementPanelOpen && (
                        <button
                          type="button"
                          onClick={openSupplementPanel}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Yêu cầu bổ sung phiếu
                        </button>
                      )}
                    </div>

                    {supplementPanelOpen && (
                      <div className="bg-white rounded-xl border border-amber-200 p-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                          <span className="font-bold text-[#003B3A]">Gửi email Yêu cầu bổ sung phiếu đánh giá</span>
                          <button
                            type="button"
                            onClick={() => setSupplementPanelOpen(false)}
                            className="text-slate-400 hover:text-slate-600 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          <span className="block text-[11px] font-semibold text-slate-700">Hạng mục yêu cầu bổ sung:</span>
                          <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700">
                            <input
                              type="checkbox"
                              checked={supplementMissingCriteria}
                              onChange={(e) => setSupplementMissingCriteria(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-[#003B3A]"
                            />
                            <span className="tabular-nums">
                              Chấm đủ tiêu chí phát triển B5/B4B (hiện có {evalFormCompleteness.scoredDev}/{evalFormCompleteness.totalDev} tiêu chí)
                            </span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700">
                            <input
                              type="checkbox"
                              checked={supplementMissingComment}
                              onChange={(e) => setSupplementMissingComment(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-[#003B3A]"
                            />
                            <span>Bổ sung nhận xét đánh giá chuyên môn / tâm lý của GV khảo sát</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-[11px] text-slate-700">
                            <input
                              type="checkbox"
                              checked={supplementMissingMedical}
                              onChange={(e) => setSupplementMissingMedical(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-[#003B3A]"
                            />
                            <span>Bổ sung chỉ số đo Y tế Chiều cao / Cân nặng (B4A) — đồng gửi Tổ Y tế</span>
                          </label>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Nội dung ghi chú gửi GV khảo sát / Giáo vụ
                          </label>
                          <textarea
                            rows={2}
                            value={supplementNote}
                            onChange={(e) => setSupplementNote(e.target.value)}
                            placeholder="VD: Đề nghị Cô hoàn thiện chấm đầy đủ 20/20 tiêu chí phát triển và nhận xét chuyên môn trong hôm nay để kịp trình GĐCS phê duyệt..."
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#008B85] px-3 py-2 text-xs outline-none resize-none"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                            Email nhận bổ sung thêm (tùy chọn, phân cách bằng dấu phẩy — hệ thống tự gửi tới GV được phân công &amp; CC KT&amp;ĐBCL)
                          </label>
                          <input
                            type="text"
                            value={supplementExtraEmails}
                            onChange={(e) => setSupplementExtraEmails(e.target.value)}
                            placeholder="VD: giaovien@skylineschool.edu.vn, giaovu@skylineschool.edu.vn"
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#008B85] px-3 py-2 text-xs outline-none"
                          />
                        </div>

                        {Boolean(bghApprovalStatus) && !gdcsApprovalStatus && (
                          <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                            <input
                              type="checkbox"
                              checked={supplementResetBgh}
                              onChange={(e) => setSupplementResetBgh(e.target.checked)}
                              className="w-3.5 h-3.5 rounded accent-amber-600"
                            />
                            <span>Tạm hoàn trả trạng thái đề xuất của BGH về "Chờ bổ sung phiếu" để duyệt lại sau khi GV hoàn thiện</span>
                          </label>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={sendingSupplementReq}
                            onClick={() => setSupplementPanelOpen(false)}
                            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-semibold cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            disabled={sendingSupplementReq}
                            onClick={handleRequestFormSupplement}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                          >
                            {sendingSupplementReq ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                            {sendingSupplementReq ? "Đang gửi yêu cầu..." : "Gửi yêu cầu bổ sung phiếu"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-5 rounded-full bg-[#003B3A]" />
                    <h4 className="text-xs font-bold text-[#003B3A]">
                      B6 / B9A: Nhóm trưởng Mầm non rà soát &amp; định tuyến → B10: GĐCS phê duyệt
                    </h4>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                    {!isAssessmentLocked && (canApproveBGH || isGDCSUser || isSystemAdmin) && !evalFormCompleteness.isDevIncomplete && !supplementPanelOpen && (
                      <button
                        type="button"
                        onClick={openSupplementPanel}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-[11px] font-semibold transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Yêu cầu bổ sung phiếu
                      </button>
                    )}
                    <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-[#E2E8F0]">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {gdcsApprovalStatus ? "Kết luận B10:" : "Định tuyến:"}
                      </span>
                      {getCalcBadge(calcRes)}
                    </div>
                  </div>
                </div>

                <div className={`grid grid-cols-1 ${showBghSection && showGdcsSection ? 'md:grid-cols-2' : 'md:grid-cols-1'} gap-5`}>
                  {/* B6 / B9A: Nhóm trưởng / BGH Mầm non */}
                  {showBghSection && (
                    <div className={`space-y-3.5 bg-white p-5 rounded-2xl border transition-all ${canApproveBGH ? 'border-[#008B85]/30 shadow-2xs' : 'border-slate-200 bg-slate-50/50 opacity-85'}`}>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[#003B3A] text-white text-[10px] font-bold">Bước 1</span>
                          <span className="text-xs font-bold text-[#003B3A]">B6 / B9A · Nhóm trưởng / BGH Mầm non</span>
                          {getStatusBadge(bghApprovalStatus)}
                        </div>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${canApproveBGH ? 'text-[#00736E] bg-[#F0FDFA] border border-teal-200' : 'text-slate-500 bg-slate-100'}`}>
                          {canApproveBGH ? "Quyền định tuyến" : "Chỉ đọc"}
                        </span>
                      </div>

                      {/* Thông tin B5/B4B, Họ tên GV đánh giá & tuyến tự động */}
                      {(() => {
                        const scoreValues = Object.values(studentScores || {});
                        const totalScored = scoreValues.filter((v: any) => v?.result).length;
                        const datCnt = scoreValues.filter((v: any) => v?.result === "DAT").length;
                        const khongDatCnt = scoreValues.filter((v: any) => v?.result === "KHONG_DAT").length;
                        const chuaThCnt = scoreValues.filter((v: any) => v?.result === "CHUA_THE_HIEN").length;
                        const pctDat = totalScored > 0 ? Math.round((datCnt / totalScored) * 100) : 0;
                        const evalTeacherName =
                          (Array.isArray(evalStudent?.assignedTeachers) && evalStudent.assignedTeachers.length > 0
                            ? evalStudent.assignedTeachers.join(", ")
                            : typeof evalStudent?.assignedTeachers === "string" && evalStudent.assignedTeachers.trim()
                              ? evalStudent.assignedTeachers
                              : evalStudent?.assignedTeacherName || evalStudent?.teacherName || assignedTeachers || "") || "Chưa phân công";
                        const autoSkipTrialPsy = !evalNeedPsyB7A && bghApprovalStatus !== "HEN_TRAI_NGHIEM";

                        return (
                          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1.5 text-[11px] tabular-nums">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-slate-600">
                                GV đánh giá (B5/B4B): <strong className="text-[#003B3A]">{evalTeacherName}</strong>
                              </span>
                              {totalScored > 0 ? (
                                <span className="font-semibold text-emerald-700">
                                  {datCnt}/{totalScored} Đạt ({pctDat}%)
                                  {chuaThCnt > 0 ? ` · ${chuaThCnt} Chưa thể hiện` : ""}
                                  {khongDatCnt > 0 ? ` · ${khongDatCnt} Không đạt` : ""}
                                </span>
                              ) : (
                                <span className="text-amber-700 font-medium">Chưa chấm tiêu chí B5/B4B</span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                              <span className="text-slate-600">
                                Cần phỏng vấn tâm lý (B7A):
                              </span>
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-bold border ${
                                evalNeedPsyB7A
                                  ? "bg-amber-50 text-amber-900 border-amber-300"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                              }`}>
                                {evalNeedPsyB7A ? "Có" : "Không"}
                              </span>
                            </div>
                            {autoSkipTrialPsy && (
                              <div className="text-[11px] text-[#00736E] bg-[#F0FDFA] border border-teal-200/80 rounded-lg px-2.5 py-1 font-medium">
                                Không phát sinh Học trải nghiệm &amp; Tâm lý → Tự động bỏ qua, chuyển thẳng sang Bước 2 (GĐCS phê duyệt B10).
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {isBGHUser && !hasCampusMatch && evalStudent?.admissionCampus && (
                        <div className="text-[11px] font-medium text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 leading-relaxed">
                          Cơ sở học sinh: <strong>{evalStudent.admissionCampus}</strong>. Cơ sở của bạn: <strong>{userCampusNames || "Chưa gán"}</strong>.
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {[
                          { status: "DE_XUAT_DAT", label: "Đề xuất Đạt → B10", color: "text-emerald-700 border-emerald-200 hover:bg-emerald-50", activeColor: "bg-emerald-600 text-white border-emerald-600 shadow-2xs" },
                          { status: "DE_XUAT_CHUA_DAT", label: "Đề xuất Chưa đạt → B10", color: "text-rose-700 border-rose-200 hover:bg-rose-50", activeColor: "bg-rose-600 text-white border-rose-600 shadow-2xs" },
                          { status: "HEN_TRAI_NGHIEM", label: "Hẹn trải nghiệm (B7B)", color: "text-[#00736E] border-teal-200 hover:bg-[#F0FDFA]", activeColor: "bg-[#008B85] text-white border-[#008B85] shadow-2xs" }
                        ].map(opt => {
                          const isSelected =
                            bghApprovalStatus === opt.status ||
                            (opt.status === "DE_XUAT_DAT" && (bghApprovalStatus === "DAT_MIEN_HOC_THU" || bghApprovalStatus === "DAT")) ||
                            (opt.status === "HEN_TRAI_NGHIEM" && bghApprovalStatus === "DAT_HOC_THU") ||
                            (opt.status === "DE_XUAT_CHUA_DAT" && bghApprovalStatus === "KHONG_DAT");
                          const isBlockedByIncomplete =
                            evalFormCompleteness.isDevIncomplete &&
                            opt.status !== "HEN_TRAI_NGHIEM" &&
                            !isSelected;
                          return (
                            <button
                              key={opt.status}
                              type="button"
                              disabled={!canApproveBGH || isAssessmentLocked || isBlockedByIncomplete}
                              title={isBlockedByIncomplete ? `Cần chấm đủ ${evalFormCompleteness.totalDev} tiêu chí B5/B4B trước khi định tuyến trình B10` : undefined}
                              onClick={() => setBghApprovalStatus(isSelected ? "" : opt.status)}
                              className={`px-3 py-2.5 rounded-xl border text-xs font-semibold text-center transition-all cursor-pointer ${
                                isSelected ? opt.activeColor : `bg-white ${opt.color}`
                              } ${(!canApproveBGH || isAssessmentLocked || isBlockedByIncomplete) ? 'cursor-not-allowed opacity-50' : ''}`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* Khung bắt buộc chọn Khối, Lớp, Tên GV & Thời gian trải nghiệm khi chọn Hẹn trải nghiệm (B7B) */}
                      {bghApprovalStatus === "HEN_TRAI_NGHIEM" && (() => {
                        const matchedCampusObj = (campuses || []).find((c: any) =>
                          isPreschoolCampusMatch(evalStudent?.admissionCampus, c.campusCode, c.campusName)
                        );
                        const campusClasses = matchedCampusObj
                          ? (classes || []).filter((c: any) => c.campusId === matchedCampusObj.id)
                          : (classes || []);
                        const baseClasses = campusClasses.length > 0 ? campusClasses : (classes || []);
                        const uniqueGrades = Array.from(new Set(baseClasses.map((c: any) => c.grade).filter(Boolean))).sort();
                        const filteredClasses = evalTrialGrade
                          ? baseClasses.filter((c: any) => c.grade === evalTrialGrade)
                          : baseClasses;

                        const minFollowUpIso = addBusinessDays(new Date(), 2).toISOString().slice(0, 16);
                        return (
                          <div className="rounded-xl border border-teal-200 bg-[#F0FDFA] p-3.5 space-y-2.5 text-xs">
                            <div>
                              <div className="font-bold text-[#003B3A]">
                                B7B: Hẹn trải nghiệm kết hợp quan sát tâm lý (≥ 2 ngày làm việc)
                              </div>
                              <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                                Khi chưa thể phỏng vấn tâm lý ngay, tạo <strong>Lần khảo sát mới</strong> trên cùng hồ sơ này (giữ nguyên toàn bộ lịch sử và kết quả các lần trước).
                              </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Khối <span className="text-rose-600">*</span>
                                </label>
                                <select
                                  value={evalTrialGrade}
                                  onChange={(e) => {
                                    setEvalTrialGrade(e.target.value);
                                    setEvalTrialClass("");
                                  }}
                                  disabled={!canApproveBGH || isAssessmentLocked}
                                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                                >
                                  <option value="">-- Chọn Khối --</option>
                                  {uniqueGrades.map((g: any) => (
                                    <option key={g} value={g}>{g}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Lớp trải nghiệm <span className="text-rose-600">*</span>
                                </label>
                                <select
                                  value={evalTrialClass}
                                  onChange={(e) => {
                                    const clsName = e.target.value;
                                    setEvalTrialClass(clsName);
                                    const chosenCls = filteredClasses.find((c: any) => c.className === clsName);
                                    if (chosenCls?.homeroomTeacherId) {
                                      const firstId = String(chosenCls.homeroomTeacherId).split(",")[0].trim();
                                      const hrTeacher = (teachers || []).find((t: any) => t.id === firstId || t.user?.id === firstId);
                                      if (hrTeacher?.teacherName) setEvalTrialTeacher(hrTeacher.teacherName);
                                    }
                                  }}
                                  disabled={!canApproveBGH || isAssessmentLocked}
                                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                                >
                                  <option value="">-- Chọn Lớp --</option>
                                  {evalTrialClass && !filteredClasses.some((c: any) => c.className === evalTrialClass) && (
                                    <option value={evalTrialClass}>{evalTrialClass}</option>
                                  )}
                                  {filteredClasses.map((cl: any) => (
                                    <option key={cl.id} value={cl.className}>{cl.className}</option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Tên GV phụ trách <span className="text-rose-600">*</span>
                                </label>
                                <select
                                  value={evalTrialTeacher}
                                  onChange={(e) => setEvalTrialTeacher(e.target.value)}
                                  disabled={!canApproveBGH || isAssessmentLocked}
                                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85]"
                                >
                                  <option value="">-- Chọn Giáo viên --</option>
                                  {evalTrialTeacher && !(teachers || []).some((t: any) => t.teacherName === evalTrialTeacher) && (
                                    <option value={evalTrialTeacher}>{evalTrialTeacher}</option>
                                  )}
                                  {(teachers || []).map((t: any) => (
                                    <option key={t.id} value={t.teacherName}>
                                      {t.teacherName}{t.departmentRel?.name ? ` (${t.departmentRel.name})` : ""}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                  Thời gian hẹn mới (tối thiểu sau 2 ngày làm việc) <span className="text-rose-600">*</span>
                                </label>
                                <DateTimeInput
                                  min={minFollowUpIso}
                                  value={evalTrialPeriod}
                                  onChange={(e) => setEvalTrialPeriod(e.target.value)}
                                  disabled={!canApproveBGH || isAssessmentLocked}
                                  className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85] tabular-nums"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Ghi chú thống nhất với phụ huynh
                              </label>
                              <textarea
                                rows={2}
                                value={evalTrialParentNote}
                                onChange={(e) => setEvalTrialParentNote(e.target.value)}
                                disabled={!canApproveBGH || isAssessmentLocked}
                                placeholder="Ghi nhận nội dung đã thống nhất với Phụ huynh về thời gian, lớp trải nghiệm & quan sát tâm lý..."
                                className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-[#008B85] resize-none"
                              />
                            </div>
                          </div>
                        );
                      })()}

                      <textarea
                        value={bghApprovalComment}
                        onChange={e => setBghApprovalComment(e.target.value)}
                        disabled={!canApproveBGH || isAssessmentLocked}
                        rows={2}
                        placeholder={canApproveBGH && !isAssessmentLocked ? "Ý kiến rà soát & định tuyến của Nhóm trưởng / BGH Mầm non..." : "Chưa có ý kiến của BGH Mầm non"}
                        className={`w-full border rounded-xl px-3.5 py-2.5 text-xs font-medium outline-none transition-all resize-none placeholder:text-slate-400 ${
                          canApproveBGH && !isAssessmentLocked
                            ? 'bg-slate-50 border-slate-200 focus:border-[#008B85] focus:bg-white' 
                            : 'bg-slate-100/60 border-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      />
                      {bghApprovalUser && (
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-slate-100 tabular-nums">
                          <span>Người rà soát: <strong className="text-slate-700">{bghApprovalUser}</strong></span>
                          {bghApprovalDate && (
                            <span>Thời gian: <strong className="text-slate-700">{new Date(bghApprovalDate).toLocaleString("vi-VN")}</strong></span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* B10: Giám đốc Cơ sở (GĐCS) */}
                  {showGdcsSection && (
                    <div className={`space-y-3.5 bg-white p-5 rounded-2xl border transition-all ${canApproveGDCS ? 'border-[#003B3A]/30 shadow-2xs' : 'border-slate-200 bg-slate-50/50 opacity-85'}`}>
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3 gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full bg-[#00A19A] text-white text-[10px] font-bold">Bước 2</span>
                          <span className="text-xs font-bold text-[#003B3A]">
                            B10 · {getGdcsLabel(evalStudent?.admissionCampus)}
                          </span>
                          {getStatusBadge(gdcsApprovalStatus)}
                        </div>
                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${canApproveGDCS ? 'text-[#003B3A] bg-[#F0FDFA] border border-teal-200' : 'text-slate-500 bg-slate-100'}`}>
                          {canApproveGDCS ? "Quyền phê duyệt" : "Chờ trình B10"}
                        </span>
                      </div>

                      {evalFormCompleteness.isDevIncomplete && (
                        <div className="text-[11px] font-semibold text-amber-900 bg-amber-50 p-2.5 rounded-xl border border-amber-300 leading-relaxed tabular-nums">
                          Tạm khóa phê duyệt B10: Phiếu đánh giá mới chấm <strong>{evalFormCompleteness.scoredDev}/{evalFormCompleteness.totalDev}</strong> tiêu chí B5/B4B. Vui lòng bấm <strong>Yêu cầu bổ sung phiếu</strong> ở trên trước khi duyệt.
                        </div>
                      )}

                      {!canApproveGDCS && !evalFormCompleteness.isDevIncomplete && (
                        <div className="text-[11px] font-medium text-amber-800 bg-amber-50 p-2.5 rounded-xl border border-amber-200 leading-relaxed">
                          GĐCS chỉ phê duyệt B10 sau khi Nhóm trưởng / BGH Mầm non chọn <strong>Đề xuất Đạt → Trình B10</strong>, <strong>Đề xuất Chưa đạt → B10</strong> hoặc hoàn tất kết quả Học trải nghiệm.
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5">
                        {[
                          { status: "DAT", label: "✓ Phê duyệt Đạt", color: "text-emerald-700 border-emerald-200 hover:bg-emerald-50", activeColor: "bg-emerald-600 text-white border-emerald-600 shadow-2xs" },
                          { status: "KHONG_DAT", label: "✕ Phê duyệt Chưa đạt", color: "text-rose-700 border-rose-200 hover:bg-rose-50", activeColor: "bg-rose-600 text-white border-rose-600 shadow-2xs" }
                        ].map(opt => {
                          const isSelected =
                            gdcsApprovalStatus === opt.status ||
                            (opt.status === "DAT" && gdcsApprovalStatus === "DAT_MIEN_HOC_THU");
                          const isGdcsDisabled = !canApproveGDCS || isAssessmentLocked || (evalFormCompleteness.isDevIncomplete && !isSelected);
                          return (
                            <button
                              key={opt.status}
                              type="button"
                              disabled={isGdcsDisabled}
                              title={evalFormCompleteness.isDevIncomplete ? `Cần hoàn thành đủ ${evalFormCompleteness.totalDev} tiêu chí B5/B4B trước khi phê duyệt` : undefined}
                              onClick={() => setGdcsApprovalStatus(isSelected ? "" : opt.status)}
                              className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                                isSelected ? opt.activeColor : `bg-white ${opt.color}`
                              } ${isGdcsDisabled ? 'cursor-not-allowed opacity-50' : ''}`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                      <textarea
                        value={gdcsApprovalComment}
                        onChange={e => setGdcsApprovalComment(e.target.value)}
                        disabled={!canApproveGDCS || isAssessmentLocked}
                        rows={2}
                        placeholder={canApproveGDCS && !isAssessmentLocked ? "Ý kiến phê duyệt B10 của Giám đốc Cơ sở..." : "Chưa có ý kiến phê duyệt của GĐCS"}
                        className={`w-full border rounded-xl px-3.5 py-2.5 text-xs font-medium outline-none transition-all resize-none placeholder:text-slate-400 ${
                          canApproveGDCS && !isAssessmentLocked
                            ? 'bg-slate-50 border-slate-200 focus:border-[#008B85] focus:bg-white' 
                            : 'bg-slate-100/60 border-slate-200 text-slate-500 cursor-not-allowed'
                        }`}
                      />
                      {gdcsApprovalUser && (
                        <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1 pt-2 border-t border-slate-100 tabular-nums">
                          <span>Người duyệt: <strong className="text-slate-700">{gdcsApprovalUser}</strong></span>
                          {gdcsApprovalDate && (
                            <span>Thời gian: <strong className="text-slate-700">{new Date(gdcsApprovalDate).toLocaleString("vi-VN")}</strong></span>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
              </div>
            );
          })()}

          {/* LƯỢC SỬ ĐÁNH GIÁ MẦM NON CARD */}
          {(() => {
            const pastAssessments = historyList.filter((h: any) => h.id !== evalStudent?.id);
            if (pastAssessments.length === 0) return null;
            return (
              <div className="bg-[#EBF5F4]/30 border border-[#48BFE3]/10 p-6 rounded-3xl space-y-4">
                <div className="flex items-center gap-2 pb-3 border-b border-slate-200/60">
                  <ClipboardList className="w-4 h-4 text-teal-600" />
                  <h4 className="text-xs font-black text-teal-800">Lược sử đánh giá mầm non</h4>
                  <span className="text-[10px] font-black text-slate-800 ml-auto bg-teal-50 px-2 py-0.5 rounded-lg">{pastAssessments.length} đợt</span>
                </div>
                {loadingHistory ? (
                  <div className="flex items-center gap-2 text-xs text-slate-400 py-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-800" />
                    <span>Đang tải lược sử...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {pastAssessments.map((histRec: any) => {
                      const isExpanded = expandedHistoryId === histRec.id;
                      return (
                        <div key={histRec.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden hover:border-[#48BFE3]/20 hover:scale-[1.002] transition-all">
                          <div 
                            onClick={() => setExpandedHistoryId(isExpanded ? null : histRec.id)}
                            className="flex flex-col p-4 cursor-pointer gap-2 hover:bg-slate-50/20 transition-all"
                          >
                            <div className="flex items-start justify-between">
                              <h4 className="font-extrabold text-slate-800 text-xs">{histRec.period?.name || "Kỳ khảo sát"}</h4>
                              <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full border ${
                                histRec.devAssessmentResult === "DAT" ? "bg-emerald-50 text-slate-800 border-emerald-200/50" :
                                histRec.devAssessmentResult === "KHONG_DAT" ? "bg-rose-50 text-slate-800 border-rose-200/50" : "bg-teal-50 text-slate-800 border-teal-250/50"
                              }`}>
                                {histRec.devAssessmentResult === "DAT" ? "Đạt" : histRec.devAssessmentResult === "KHONG_DAT" ? "Không Đạt" : histRec.devAssessmentResult === "HOC_THU" ? "Học trải nghiệm" : "Chưa đánh giá"}
                              </span>
                            </div>
                            <p className="text-[10px] font-semibold text-slate-450">
                              Đợt: <span className="font-bold text-slate-600">{histRec.batch?.name || "Khảo sát lẻ"}</span> | 
                              Ngày: <span className="font-bold text-slate-600">{histRec.createdAt ? new Date(histRec.createdAt).toLocaleDateString("vi-VN") : "—"}</span>
                            </p>
                          </div>

                          {isExpanded && (
                            <div className="px-4 pb-4 space-y-3 border-t border-slate-100 pt-3 bg-slate-50/30">
                              {histRec.devProfessionalComment && (
                                <div>
                                  <span className="font-black text-[11px] text-slate-500 block">Đánh giá chuyên môn:</span>
                                  <p className="text-slate-700 text-xs mt-1 italic font-medium">"${histRec.devProfessionalComment}"</p>
                                </div>
                              )}
                              {histRec.devPsychologyComment && (
                                <div>
                                  <span className="font-black text-[11px] text-slate-500 block">Đánh giá tâm lý:</span>
                                  <p className="text-slate-700 text-xs mt-1 italic font-medium">"${histRec.devPsychologyComment}"</p>
                                </div>
                              )}
                              {histRec.devImportantNote && (
                                <div>
                                  <span className="font-black text-[11px] text-[#F59E0B] block">Lưu ý quan trọng:</span>
                                  <p className="text-slate-700 text-xs mt-1 italic font-medium">"${histRec.devImportantNote}"</p>
                                </div>
                              )}
                              {histRec.scores && histRec.scores.length > 0 && (
                                <div className="pt-3 border-t border-slate-200/60">
                                  <span className="font-black text-[11px] text-slate-500 block mb-1.5">Kết quả tiêu chí chi tiết:</span>
                                  <div className="flex gap-4">
                                    <div className="text-[11px] font-extrabold text-slate-800 bg-emerald-50/60 px-2.5 py-1 rounded-xl ">
                                      Đạt: <span className="font-bold">${histRec.scores.filter((s: any) => s.result === "DAT").length}</span>
                                    </div>
                                    <div className="text-[11px] font-extrabold text-slate-800 bg-rose-50/60 px-2.5 py-1 rounded-xl border border-rose-200/50">
                                      ✗ Không đạt: <span className="font-bold">${histRec.scores.filter((s: any) => s.result === "KHONG_DAT").length}</span>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </Modal>

      {/* Modal: Đánh giá Học trải nghiệm */}
      <Modal
        open={probModal}
        onClose={() => setProbModal(false)}
        title={`Đánh giá kết quả Học trải nghiệm: ${probStudent?.fullName || ""}`}
        size="xl"
        footer={
          <div className="flex items-center justify-between w-full gap-3 pt-2">
            <button
              onClick={() => setProbModal(false)}
              className="px-5 py-2.5 text-xs font-bold text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-all cursor-pointer"
            >
              Đóng
            </button>
            <div className="flex items-center gap-2">
              {probStudent && (
                <button
                  onClick={() => printProbationaryAssessment(probStudent)}
                  className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-slate-800 rounded-xl border border-emerald-200/80 text-xs font-extrabold transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Printer className="w-4 h-4" />
                  In Phiếu Đánh Giá
                </button>
              )}
              <button
                onClick={saveProbationary}
                disabled={savingProb || devLoading}
                className="px-6 py-2.5 bg-gradient-to-r from-[#48BFE3] to-teal-600 hover:from-[#009085] hover:to-teal-700 text-white rounded-xl text-xs font-black uppercase tracking-wider shadow-md shadow-teal-500/20 disabled:opacity-50 transition-all flex items-center gap-2 cursor-pointer"
              >
                {savingProb ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {savingProb ? "Đang lưu..." : "Lưu Kết Quả Học Trải Nghiệm"}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* Child Details Card */}
          <div className="bg-gradient-to-r from-teal-50/90 via-emerald-50/60 to-teal-50/90 p-4 rounded-2xl border border-teal-200/70 shadow-sm flex flex-wrap items-center justify-between gap-4 backdrop-blur-sm">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#48BFE3]/10 flex items-center justify-center text-slate-800">
                <Baby className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[10px] font-black text-slate-400">Học sinh Mầm Non</p>
                <p className="text-base font-black text-slate-800">{probStudent?.fullName}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="bg-white/80 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-slate-200/80 shadow-2xs">
                <p className="text-[11px] font-black text-slate-400">Mã bé</p>
                <p className="text-xs font-black text-slate-800 font-mono">{probStudent?.studentCode}</p>
              </div>
              <div className="bg-teal-50/80 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-teal-200/60 shadow-2xs">
                <p className="text-[11px] font-black text-teal-700">Nhóm tuổi</p>
                <p className="text-xs font-black text-teal-800">{probStudent?.grade}</p>
              </div>
              <div className="bg-teal-50/80 backdrop-blur-sm px-3 py-1.5 rounded-xl border border-teal-200/60 shadow-2xs">
                <p className="text-[11px] font-black text-teal-700">Cơ sở</p>
                <p className="text-xs font-black text-teal-800">{probStudent?.admissionCampus || "—"}</p>
              </div>
            </div>
          </div>

          {/* Probationary Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/60 p-4 rounded-2xl border border-slate-200/80 text-xs font-semibold">
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1">
                <Clock className="w-3 h-3 text-teal-600" /> Thời gian học trải nghiệm
              </label>
              <input
                type="text"
                value={probPeriod}
                onChange={e => setProbPeriod(e.target.value)}
                placeholder="Ví dụ: 20/05/2026 ~ 03/06/2026"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 bg-white transition-all shadow-2xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1">
                <GraduationCap className="w-3 h-3 text-teal-800" /> Lớp học trải nghiệm
              </label>
              <input
                type="text"
                value={probClass}
                onChange={e => setProbClass(e.target.value)}
                placeholder="Ví dụ: Jerry 1"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 bg-white transition-all shadow-2xs"
              />
            </div>
            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1">
                <Users className="w-3 h-3 text-teal-800" /> Giáo viên học trải nghiệm
              </label>
              <input
                type="text"
                value={probTeacher}
                onChange={e => setProbTeacher(e.target.value)}
                placeholder="Ví dụ: Cô Mai, Cô Hằng"
                className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-xs font-semibold outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 bg-white transition-all shadow-2xs"
              />
            </div>
          </div>

          {/* Criteria & Rating Table */}
          {devLoading ? (
            <div className="flex flex-col items-center justify-center p-12 gap-2 bg-slate-50/50 rounded-2xl border border-slate-200/80">
              <Loader2 className="w-6 h-6 text-slate-800 animate-spin" />
              <span className="text-slate-800 font-bold text-xs">Đang tải tiêu chí đánh giá học trải nghiệm...</span>
            </div>
          ) : devAreas.length === 0 ? (
            <div className="text-center text-slate-400 font-bold text-xs p-8 bg-slate-50/50 rounded-2xl border border-slate-200/80">
              Chưa cấu hình tiêu chí nào cho nhóm tuổi: <span className="text-teal-800 font-black">{probStudent?.grade}</span>
            </div>
          ) : (
            <div className="space-y-4">
              {devAreas.map(area => (
                <div key={area.id} className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden transition-all">
                  <div className="flex items-center gap-2.5 px-4 py-3 bg-slate-50/80 border-b border-slate-200/80">
                    <div className="w-3 h-3 rounded-full shadow-2xs" style={{ backgroundColor: area.color || "#48BFE3" }} />
                    <h4 className="font-black text-slate-800 text-xs">{area.name}</h4>
                  </div>
                  
                  <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left table-fixed border-collapse">
                      <thead className="bg-[#003B3A] border-b text-white border-[#003B3A]">
                        <tr className="text-[11px] font-semibold whitespace-nowrap">
                          <th className="p-3 text-[10px] w-[40%] font-semibold">Tiêu chí đánh giá</th>
                          <th className="p-3 text-[10px] text-center w-[15%] font-semibold">Chưa thể hiện</th>
                          <th className="p-3 text-[10px] text-center w-[15%] font-semibold">Bắt đầu thể hiện</th>
                          <th className="p-3 text-[10px] text-center w-[15%] font-semibold">Thể hiện tốt</th>
                          <th className="p-3 text-[10px] w-[15%] font-semibold">Ghi chú</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {area.criteria?.map(crit => {
                          const currentScore = probScores[crit.id] || { result: "", note: "" };
                          
                          const setScoreResult = (res) => {
                            setProbScores({
                              ...probScores,
                              [crit.id]: { ...currentScore, result: res }
                            });
                          };

                          const setScoreNote = (noteText) => {
                            setProbScores({
                              ...probScores,
                              [crit.id]: { ...currentScore, note: noteText }
                            });
                          };

                          return (
                            <tr key={crit.id} className="hover:bg-teal-50/20 transition-colors text-xs font-semibold">
                              <td className="p-3 text-slate-700 text-xs font-medium whitespace-normal leading-relaxed">{crit.name}</td>
                              <td className="p-2 text-center align-middle">
                                <button
                                  type="button"
                                  onClick={() => setScoreResult(currentScore.result === "CHUA_THE_HIEN" ? "" : "CHUA_THE_HIEN")}
                                  className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 mx-auto ${
                                    currentScore.result === "CHUA_THE_HIEN"
                                      ? "bg-amber-500 text-white border-amber-600 shadow-sm shadow-amber-500/30 scale-[1.03]"
                                      : "border-amber-200 bg-amber-50/40 text-slate-800 hover:bg-amber-100/80"
                                  }`}
                                >
                                  {currentScore.result === "CHUA_THE_HIEN" && <CheckCircle2 className="w-3 h-3 text-white" />}
                                  Chưa thể hiện
                                </button>
                              </td>
                              <td className="p-2 text-center align-middle">
                                <button
                                  type="button"
                                  onClick={() => setScoreResult(currentScore.result === "BAT_DAU_THE_HIEN" ? "" : "BAT_DAU_THE_HIEN")}
                                  className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 mx-auto ${
                                    currentScore.result === "BAT_DAU_THE_HIEN"
                                      ? "bg-[#003B3A] text-white border-teal-200 shadow-sm shadow-teal-600/30 scale-[1.03]"
                                      : "border-teal-200 bg-teal-50/40 text-teal-800 hover:bg-teal-100/80"
                                  }`}
                                >
                                  {currentScore.result === "BAT_DAU_THE_HIEN" && <CheckCircle2 className="w-3 h-3 text-white" />}
                                  Bắt đầu thể hiện
                                </button>
                              </td>
                              <td className="p-2 text-center align-middle">
                                <button
                                  type="button"
                                  onClick={() => setScoreResult(currentScore.result === "THE_HIEN_TOT" ? "" : "THE_HIEN_TOT")}
                                  className={`px-2.5 py-1.5 rounded-xl border text-[10px] font-extrabold transition-all cursor-pointer flex items-center justify-center gap-1 mx-auto ${
                                    currentScore.result === "THE_HIEN_TOT"
                                      ? "bg-emerald-600 text-white border-emerald-700 shadow-sm shadow-emerald-600/30 scale-[1.03]"
                                      : "border-emerald-200 bg-emerald-50/40 text-slate-800 hover:bg-emerald-100/80"
                                  }`}
                                >
                                  {currentScore.result === "THE_HIEN_TOT" && <CheckCircle2 className="w-3 h-3 text-white" />}
                                  Thể hiện tốt
                                </button>
                              </td>
                              <td className="p-2 align-middle">
                                <input
                                  type="text"
                                  value={currentScore.note || ""}
                                  onChange={e => setScoreNote(e.target.value)}
                                  placeholder="Ghi chú quan sát..."
                                  className="w-full px-3 py-1.5 border border-slate-200 rounded-xl text-xs font-normal outline-none focus:border-[#48BFE3] focus:ring-2 focus:ring-[#48BFE3]/10 bg-white"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Probationary Final Results */}
          <div className="bg-slate-50/70 p-5 rounded-2xl border border-slate-200/80 space-y-5 text-xs font-semibold">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-500" /> Kết luận sau thời gian học trải nghiệm
                </h4>
                <p className="text-[11px] font-medium text-slate-400 mt-0.5">Quyết định kết quả thực nghiệm học tập thử của bé</p>
              </div>
              <div className="flex gap-2">
                {[
                  { status: "DAT", label: "ĐẠT - ĐỦ ĐIỀU KIỆN", activeBg: "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/20", inactiveBg: "bg-emerald-50/70 text-slate-800 border-emerald-200 hover:bg-emerald-100" },
                  { status: "CHUA_DAT", label: "CHƯA ĐẠT", activeBg: "bg-rose-600 text-white border-rose-700 shadow-md shadow-rose-600/20", inactiveBg: "bg-rose-50/70 text-slate-800 border-rose-200 hover:bg-rose-100" }
                ].map(opt => (
                  <button
                    key={opt.status}
                    type="button"
                    onClick={() => setProbResult(probResult === opt.status ? "" : opt.status)}
                    className={`px-4 py-2.5 rounded-xl border text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                      probResult === opt.status ? opt.activeBg : `${opt.inactiveBg} hover:scale-[1.02]`
                    }`}
                  >
                    {probResult === opt.status && <CheckCircle2 className="w-4 h-4" />}
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 mb-1.5">Ý kiến / Ghi chú thêm của Giáo viên</label>
              <textarea
                value={probComment}
                onChange={e => setProbComment(e.target.value)}
                placeholder="Nhập ý kiến đánh giá chung, lý do đạt/chưa đạt hoặc hướng phát triển..."
                rows={3}
                className="w-full px-4 py-3 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 bg-white transition-all shadow-2xs"
              />
            </div>

            {/* BGH MN Trial Approval Section */}
            {(() => {
              const userCampuses = campuses.filter((c: any) => currentUser?.campusIds?.includes(c.id));
              const hasCampusMatch = currentUser?.campusIds?.length === 0 || userCampuses.some((c: any) => 
                isPreschoolCampusMatch(probStudent?.admissionCampus, c.campusCode, c.campusName)
              );
              const canApproveBGH = (isSystemAdmin || isBGHUser) && hasCampusMatch;

              return (
                <div className="pt-4 border-t border-slate-200/80 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-black text-slate-800 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-teal-600" /> PHÊ DUYỆT CỦA BGH MẦM NON
                      </h4>
                      <p className="text-[10px] font-medium text-slate-400 mt-0.5">Trạng thái phê duyệt kết quả học trải nghiệm của BGH</p>
                    </div>
                    <div className="flex gap-2">
                      {[
                        { status: "DAT", label: "ĐẠT", activeBg: "bg-emerald-600 text-white border-emerald-700 shadow-md shadow-emerald-600/20", inactiveBg: "bg-emerald-50/70 text-slate-800 border-emerald-200 hover:bg-emerald-100" },
                        { status: "KHONG_DAT", label: "KHÔNG ĐẠT", activeBg: "bg-rose-600 text-white border-rose-700 shadow-md shadow-rose-600/20", inactiveBg: "bg-rose-50/70 text-slate-800 border-rose-200 hover:bg-rose-100" },
                        { status: "Y_KIEN_KHAC", label: "Ý KIÊN KHÁC", activeBg: "bg-amber-500 text-white border-amber-600 shadow-md shadow-amber-500/20", inactiveBg: "bg-amber-50/70 text-slate-800 border-amber-200 hover:bg-amber-100" }
                      ].map(opt => (
                        <button
                          key={opt.status}
                          type="button"
                          disabled={!canApproveBGH}
                          onClick={() => setProbBghStatus(probBghStatus === opt.status ? "" : opt.status)}
                          className={`px-3.5 py-2 rounded-xl border text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                            probBghStatus === opt.status ? opt.activeBg : opt.inactiveBg
                          } ${!canApproveBGH ? 'opacity-50 cursor-not-allowed' : 'hover:scale-[1.02]'}`}
                        >
                          {probBghStatus === opt.status && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black text-slate-500 mb-1.5">Ý kiến phê duyệt của BGH</label>
                    <textarea
                      value={probBghComment}
                      onChange={e => setProbBghComment(e.target.value)}
                      placeholder={canApproveBGH ? "Nhập ý kiến phê duyệt của Ban Giám Hiệu..." : "Chưa có ý kiến phê duyệt của BGH"}
                      disabled={!canApproveBGH}
                      rows={2}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:border-[#48BFE3] focus:ring-4 focus:ring-[#48BFE3]/10 bg-white transition-all disabled:bg-slate-100/60 disabled:text-slate-500 disabled:cursor-not-allowed shadow-2xs"
                    />
                  </div>

                  {probBghUser && (
                    <div className="text-[10px] text-slate-600 font-semibold bg-white p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                      <span className="flex items-center gap-1">👤 Người duyệt: <strong className="text-slate-800">{probBghUser}</strong></span>
                      {probBghDate && (
                        <span className="flex items-center gap-1">📅 Ngày duyệt: <strong className="text-slate-800">{new Date(probBghDate).toLocaleString("vi-VN")}</strong></span>
                      )}
                    </div>
                  )}

                  {/* Teacher Evaluation Logs / Nhật ký đánh giá của Giáo viên */}
                  <div className="space-y-2 pt-2 border-t border-slate-200/60">
                    <label className="block text-[10px] font-black text-slate-500">Nhật ký Đánh giá của Giáo viên</label>
                    {(() => {
                      let logs = [];
                      if (probTeacherLog) {
                        try { logs = JSON.parse(probTeacherLog); } catch (e) {}
                      }
                      if (logs.length === 0) {
                        return <p className="text-[11px] text-slate-400 font-medium italic">Chưa có nhật ký đánh giá.</p>;
                      }
                      return (
                        <div className="space-y-2 max-h-40 overflow-y-auto border border-slate-200 p-3 bg-white rounded-xl divide-y divide-slate-100">
                          {logs.map((log, idx) => (
                            <div key={idx} className="pt-2 first:pt-0 text-[11px] text-slate-650 leading-relaxed font-semibold">
                              <div className="flex justify-between items-center text-slate-400">
                                <span>👤 <strong className="text-slate-700">{log.user}</strong></span>
                                <span>{log.date ? new Date(log.date).toLocaleString("vi-VN") : ""}</span>
                              </div>
                              <div className="mt-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider ${
                                    log.result === "DAT" ? "bg-emerald-50 text-slate-800 border border-emerald-200" : "bg-rose-50 text-slate-800 border border-rose-200"
                                  }`}>
                                    {log.result === "DAT" ? "ĐẠT" : log.result === "CHUA_DAT" ? "CHƯA ĐẠT" : "CHƯA XÁC ĐỊNH"}
                                  </span>
                                  {log.class && <span className="text-slate-400 text-[10px]">Lớp: {log.class}</span>}
                                  {log.teacher && <span className="text-slate-400 text-[10px]">GV: {log.teacher}</span>}
                                </div>
                                {log.comment && <div className="mt-1 text-slate-500 italic">"{log.comment}"</div>}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Audit Logs / Nhật ký phê duyệt */}
                  <div className="space-y-2 pt-2 border-t border-slate-200/60">
                    <label className="block text-[10px] font-black text-slate-500">Nhật ký phê duyệt BGH</label>
                    {(() => {
                      let logs = [];
                      if (probBghLog) {
                        try { logs = JSON.parse(probBghLog); } catch (e) {}
                      }
                      if (logs.length === 0) {
                        return <p className="text-[11px] text-slate-400 font-medium italic">Chưa có nhật ký ghi nhận.</p>;
                      }
                      return (
                        <div className="space-y-2 max-h-40 overflow-y-auto border border-slate-200 p-3 bg-white rounded-xl divide-y divide-slate-100">
                          {logs.map((log, idx) => (
                            <div key={idx} className="pt-2 first:pt-0 text-[11px] text-slate-650 leading-relaxed font-semibold">
                              <div className="flex justify-between items-center text-slate-400">
                                <span>👤 <strong className="text-slate-700">{log.user}</strong></span>
                                <span>{log.date ? new Date(log.date).toLocaleString("vi-VN") : ""}</span>
                              </div>
                              <div className="mt-1 flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-[9px] font-black tracking-wider ${
                                  log.status === "DAT" ? "bg-emerald-50 text-slate-800 border border-emerald-200" : log.status === "KHONG_DAT" ? "bg-rose-50 text-slate-800 border border-rose-200" : "bg-amber-50 text-slate-800 border border-amber-200"
                                }`}>
                                  {log.status === "DAT" ? "ĐẠT" : log.status === "KHONG_DAT" ? "KHÔNG ĐẠT" : "Ý KIẾN KHÁC"}
                                </span>
                                {log.comment && <span className="text-slate-500 italic">"{log.comment}"</span>}
                              </div>
                            </div>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </Modal>

      {/* Modal: Phân công & Mẫu phiếu đánh giá Học trải nghiệm (kèm Sàng lọc tâm lý & Kết quả học trải nghiệm) */}
      <Modal
        open={isAssignModalOpen}
        onClose={() => setIsAssignModalOpen(false)}
        title={`Phân công & Phiếu đánh giá Học trải nghiệm: ${assignStudent?.fullName || ""}`}
        size="xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3 w-full">
            <button
              type="button"
              onClick={() => setIsAssignModalOpen(false)}
              className="px-4 py-2 bg-white hover:bg-slate-50 border border-[#E2E8F0] text-slate-600 font-semibold rounded-xl transition-colors cursor-pointer text-xs"
            >
              Đóng
            </button>
            <div className="flex flex-wrap items-center gap-2">
              {assignPsyScreening && assignPsychologistId && (
                <button
                  type="button"
                  onClick={() => saveAssignment(true)}
                  disabled={savingAssignment}
                  className="px-4 py-2 bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer text-xs inline-flex items-center gap-1.5"
                >
                  <Mail className="w-3.5 h-3.5 text-amber-700" />
                  {assignPsyMeta.emailSentAt ? "Lưu & Gửi lại email GV Tâm lý" : "Lưu & Gửi email GV Tâm lý"}
                </button>
              )}
              <button
                type="button"
                onClick={() => saveAssignment(false)}
                disabled={savingAssignment}
                className="px-5 py-2 bg-[#003B3A] hover:bg-[#005854] text-white font-semibold rounded-xl transition-colors disabled:opacity-50 cursor-pointer text-xs inline-flex items-center gap-1.5 shadow-2xs"
              >
                {savingAssignment ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />}
                {savingAssignment ? "Đang lưu..." : "Lưu phân công & Kết quả học trải nghiệm"}
              </button>
            </div>
          </div>
        }
      >
        {(() => {
          const selectedTrialTeacherName =
            teachers.find((t: any) => t.id === assignTeacherId)?.teacherName ||
            assignStudent?.probationaryTeacher ||
            "Chưa chọn GV";
          const selectedPsychologist = teachers.find((t: any) => t.id === assignPsychologistId);
          const selectedPsychologistName =
            selectedPsychologist?.teacherName || assignPsyMeta.psychologistName || "";
          const selectedPsychologistEmail =
            selectedPsychologist?.email || selectedPsychologist?.user?.email || assignPsyMeta.psychologistEmail || "";

          const userCampuses = campuses.filter((c: any) => currentUser?.campusIds?.includes(c.id));
          const hasCampusMatch =
            !currentUser?.campusIds?.length ||
            userCampuses.some((c: any) =>
              isPreschoolCampusMatch(assignStudent?.admissionCampus, c.campusCode, c.campusName)
            );
          const canApproveTrialBgh = (isSystemAdmin || isBGHUser) && hasCampusMatch;

          return (
            <div className="space-y-5">
              {/* Header thông tin bé */}
              <div className="bg-[#F8FAFC] p-4 rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] flex flex-wrap items-center justify-between gap-4 tabular-nums">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
                    <Baby className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold text-[#00736E]">Phiếu phân công &amp; đánh giá Học trải nghiệm Mầm non</p>
                    <h4 className="text-sm font-bold text-[#003B3A]">{assignStudent?.fullName}</h4>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] font-semibold text-slate-700">
                    Mã bé: {assignStudent?.studentCode}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E8F0] font-semibold text-slate-700">
                    {assignStudent?.grade || "Mầm non"}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-200 font-semibold text-[#00736E]">
                    Cơ sở: {assignStudent?.admissionCampus || "—"}
                  </span>
                </div>
              </div>

              {/* Khối 1: Thông tin phân công lớp & GV đánh giá học trải nghiệm */}
              <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 space-y-4">
                <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-2.5">
                  <h4 className="text-xs font-bold text-[#003B3A]">1. Thông tin phân công học trải nghiệm</h4>
                  <span className="text-[11px] text-slate-500">Chọn lớp học trải nghiệm &amp; GV đánh giá trực tiếp</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <Field label="Cơ sở" required>
                    <select
                      value={assignCampusId}
                      onChange={e => {
                        setAssignCampusId(e.target.value);
                        setAssignClassId("");
                        setAssignTeacherId("");
                      }}
                      className={inp}
                    >
                      <option value="">-- Chọn Cơ sở --</option>
                      {filteredCampuses.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.campusName}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Khối">
                    <select
                      value={assignGrade}
                      onChange={e => {
                        setAssignGrade(e.target.value);
                        setAssignClassId("");
                        setAssignTeacherId("");
                      }}
                      className={inp}
                    >
                      <option value="">-- Tất cả Khối --</option>
                      {uniquePreschoolClassGrades.map((g: string) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Lớp học trải nghiệm" required>
                    <select
                      value={assignClassId}
                      onChange={e => handleAssignClassChange(e.target.value)}
                      disabled={!assignCampusId}
                      className={`${inp} disabled:opacity-50`}
                    >
                      <option value="">-- Chọn Lớp --</option>
                      {filteredClassesForAssign.map((c: any) => (
                        <option key={c.id} value={c.id}>{c.className}</option>
                      ))}
                    </select>
                  </Field>

                  <Field label="GV đánh giá học trải nghiệm" required>
                    <select
                      value={assignTeacherId}
                      onChange={e => setAssignTeacherId(e.target.value)}
                      className={inp}
                    >
                      <option value="">-- Chọn Giáo viên --</option>
                      {teachers.map((t: any) => (
                        <option key={t.id} value={t.id}>
                          {t.teacherName} ({t.campus?.campusCode || "N/A"})
                        </option>
                      ))}
                    </select>
                  </Field>

                  <Field label="Thời gian học trải nghiệm">
                    <input
                      type="text"
                      value={assignPeriod}
                      onChange={e => setAssignPeriod(e.target.value)}
                      placeholder="VD: 25/11 ~ 02/12/2026"
                      className={inp}
                    />
                  </Field>
                </div>

                {/* Khối Sàng lọc tâm lý */}
                <div
                  className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                    assignPsyScreening
                      ? "bg-amber-50/70 border-amber-300"
                      : "bg-[#F8FAFC] border-[#E2E8F0]"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={assignPsyScreening}
                        onChange={e => setAssignPsyScreening(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 accent-[#003B3A] cursor-pointer"
                      />
                      <span className="text-xs font-bold text-[#003B3A]">
                        Sàng lọc tâm lý (trẻ có dấu hiệu / vấn đề tâm lý cần GV Tâm lý đánh giá)
                      </span>
                    </label>
                    {assignPsyScreening && assignPsyMeta.status && (
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          assignPsyMeta.status === "EVALUATED"
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : assignPsyMeta.status === "CONFIRMED"
                              ? "bg-teal-50 text-[#00736E] border-teal-200"
                              : "bg-amber-100/80 text-amber-900 border-amber-300"
                        }`}
                      >
                        {assignPsyMeta.status === "EVALUATED"
                          ? "GV Tâm lý đã hoàn thành đánh giá"
                          : assignPsyMeta.status === "CONFIRMED"
                            ? "GV Tâm lý đã xác nhận tiếp nhận"
                            : "Đã gửi email · Chờ GV Tâm lý xác nhận"}
                      </span>
                    )}
                  </div>

                  {assignPsyScreening && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                      <Field label="Chọn GV Tâm lý đánh giá" required>
                        <select
                          value={assignPsychologistId}
                          onChange={e => setAssignPsychologistId(e.target.value)}
                          className={inp}
                        >
                          <option value="">-- Chọn GV Tâm lý --</option>
                          {psychologistTeachers.primary.length > 0 && (
                            <optgroup label="Chuyên viên / GV Tâm lý">
                              {psychologistTeachers.primary.map((t: any) => (
                                <option key={t.id} value={t.id}>
                                  {t.teacherName}
                                  {t.email || t.user?.email ? ` (${t.email || t.user?.email})` : ""}
                                </option>
                              ))}
                            </optgroup>
                          )}
                          <optgroup label="Giáo viên / Chuyên viên khác">
                            {psychologistTeachers.others.map((t: any) => (
                              <option key={t.id} value={t.id}>
                                {t.teacherName} ({t.campus?.campusCode || "N/A"})
                                {t.email || t.user?.email ? ` — ${t.email || t.user?.email}` : ""}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </Field>

                      <div className="flex flex-col justify-end space-y-1.5">
                        <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                          <input
                            type="checkbox"
                            checked={assignSendPsyEmail}
                            onChange={e => setAssignSendPsyEmail(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 accent-[#008B85] cursor-pointer"
                          />
                          <span>Tự động gửi email yêu cầu GV Tâm lý đánh giá &amp; phản hồi xác nhận</span>
                        </label>
                        {selectedPsychologistEmail ? (
                          <p className="text-[11px] text-[#00736E]">
                            Email nhận: <strong>{selectedPsychologistEmail}</strong>
                            {assignPsyMeta.emailSentAt && (
                              <span className="text-slate-500 ml-2">
                                (Đã gửi lúc {new Date(assignPsyMeta.emailSentAt).toLocaleString("vi-VN")})
                              </span>
                            )}
                          </p>
                        ) : assignPsychologistId ? (
                          <p className="text-[11px] text-rose-600 font-medium">
                            Cảnh báo: GV Tâm lý được chọn chưa có địa chỉ email trong hồ sơ nhân sự.
                          </p>
                        ) : null}
                      </div>

                      {(assignPsyMeta.confirmedAt || assignPsyMeta.feedback || assignPsyMeta.conclusion) && (
                        <div className="md:col-span-2 rounded-xl bg-white border border-teal-200 p-3 text-xs space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#003B3A]">
                              Phản hồi xác nhận từ GV Tâm lý ({selectedPsychologistName || "GV Tâm lý"})
                            </span>
                            {assignPsyMeta.confirmedAt && (
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                Lúc {new Date(assignPsyMeta.confirmedAt).toLocaleString("vi-VN")}
                              </span>
                            )}
                          </div>
                          {assignPsyMeta.conclusion && (
                            <p className="text-xs text-slate-700">
                              Kết luận sàng lọc:{" "}
                              <strong className="text-[#00736E]">
                                {assignPsyMeta.conclusion === "BINH_THUONG"
                                  ? "Phát triển tâm lý bình thường"
                                  : assignPsyMeta.conclusion === "CAN_THEO_DOI"
                                    ? "Cần theo dõi thêm trong quá trình học trải nghiệm"
                                    : assignPsyMeta.conclusion === "CAN_CAN_THIEP"
                                      ? "Cần hỗ trợ / can thiệp chuyên sâu"
                                      : assignPsyMeta.conclusion}
                              </strong>
                            </p>
                          )}
                          {assignPsyMeta.feedback && (
                            <p className="text-xs text-slate-600 italic">"{assignPsyMeta.feedback}"</p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Khối 2: Mẫu phiếu đánh giá phát triển (bổ sung cột Học trải nghiệm & GV đánh giá) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#003B3A]">
                    2. Mẫu phiếu đánh giá phát triển (bổ sung cột Học trải nghiệm &amp; GV đánh giá)
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Tick <strong>Sàng lọc tâm lý</strong> tại cột Học trải nghiệm nếu phát hiện dấu hiệu cần GV Tâm lý đánh giá
                  </span>
                </div>

                {assignLoadingForm ? (
                  <div className="flex items-center justify-center gap-2 py-10 bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] text-xs text-slate-500 font-medium">
                    <Loader2 className="w-4 h-4 animate-spin text-[#008B85]" />
                    <span>Đang tải mẫu phiếu đánh giá của bé...</span>
                  </div>
                ) : assignDevAreas.length === 0 ? (
                  <div className="text-center py-8 bg-[#F8FAFC] rounded-2xl border border-dashed border-[#E2E8F0] text-xs text-slate-500">
                    Chưa có cấu hình tiêu chí phiếu đánh giá cho nhóm tuổi: <strong>{assignStudent?.grade}</strong>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {assignDevAreas.map(area => (
                      <div key={area.id} className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8F0]">
                          <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: area.color || "#00A19A" }} />
                            <span className="text-xs font-bold text-[#003B3A]">{area.name}</span>
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {area.criteria?.length || 0} tiêu chí
                          </span>
                        </div>

                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                              <tr className="text-[11px] font-semibold whitespace-nowrap">
                                <th className="py-2.5 px-3 text-white w-[34%]">Tiêu chí đánh giá</th>
                                <th className="py-2.5 px-3 text-teal-100 w-[18%]">KQ khảo sát ban đầu</th>
                                <th className="py-2.5 px-3 text-[#5EEAD4] w-[32%]">Học trải nghiệm</th>
                                <th className="py-2.5 px-3 text-white w-[16%]">GV đánh giá</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                              {(area.criteria || []).map((crit, idx) => {
                                const initSc = assignInitialScores[crit.id];
                                const trialSc = assignTrialScores[crit.id] || { result: "", note: "" };
                                const isPsyFlagged = Boolean(assignPsyCriteriaMap[crit.id]);

                                const initBadge =
                                  initSc?.result === "DAT"
                                    ? { label: "Đạt", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" }
                                    : initSc?.result === "KHONG_DAT"
                                      ? { label: "Không đạt", cls: "bg-rose-50 text-rose-700 border-rose-200" }
                                      : initSc?.result === "CHUA_THE_HIEN"
                                        ? { label: "Chưa thể hiện", cls: "bg-slate-100 text-slate-600 border-slate-200" }
                                        : null;

                                return (
                                  <tr key={crit.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                                    <td className="py-3 px-3 align-top text-slate-800 font-medium leading-relaxed">
                                      <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-bold mr-2 border border-slate-200">
                                        {idx + 1}
                                      </span>
                                      {crit.name}
                                    </td>
                                    <td className="py-3 px-3 align-top">
                                      {initBadge ? (
                                        <div className="space-y-1">
                                          <span className={`inline-flex px-2 py-0.5 rounded-md border text-[10px] font-semibold ${initBadge.cls}`}>
                                            {initBadge.label}
                                          </span>
                                          {initSc?.note && (
                                            <p className="text-[11px] text-slate-500 leading-snug">{initSc.note.replace("|", " · ")}</p>
                                          )}
                                        </div>
                                      ) : (
                                        <span className="text-[11px] text-slate-400">Chưa đánh giá</span>
                                      )}
                                    </td>
                                    <td className="py-3 px-3 align-top space-y-2">
                                      <div className="flex flex-wrap gap-1">
                                        {[
                                          { val: "CHUA_THE_HIEN", label: "Chưa thể hiện", active: "bg-amber-600 text-white border-amber-600", idle: "bg-white text-slate-600 border-slate-200 hover:bg-amber-50" },
                                          { val: "BAT_DAU_THE_HIEN", label: "Bắt đầu thể hiện", active: "bg-[#008B85] text-white border-[#008B85]", idle: "bg-white text-slate-600 border-slate-200 hover:bg-teal-50" },
                                          { val: "THE_HIEN_TOT", label: "Thể hiện tốt", active: "bg-emerald-600 text-white border-emerald-600", idle: "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50" },
                                        ].map(opt => (
                                          <button
                                            key={opt.val}
                                            type="button"
                                            onClick={() =>
                                              setAssignTrialScores(prev => ({
                                                ...prev,
                                                [crit.id]: {
                                                  ...trialSc,
                                                  result: trialSc.result === opt.val ? "" : opt.val,
                                                },
                                              }))
                                            }
                                            className={`px-2 py-1 rounded-lg border text-[10px] font-semibold transition-colors cursor-pointer ${
                                              trialSc.result === opt.val ? opt.active : opt.idle
                                            }`}
                                          >
                                            {opt.label}
                                          </button>
                                        ))}
                                      </div>
                                      <input
                                        type="text"
                                        value={trialSc.note || ""}
                                        onChange={e =>
                                          setAssignTrialScores(prev => ({
                                            ...prev,
                                            [crit.id]: { ...trialSc, note: e.target.value },
                                          }))
                                        }
                                        placeholder="Ghi chú quan sát học trải nghiệm..."
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] bg-white outline-none focus:border-[#008B85]"
                                      />
                                      <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                                        <input
                                          type="checkbox"
                                          checked={isPsyFlagged}
                                          onChange={e => {
                                            const checked = e.target.checked;
                                            setAssignPsyCriteriaMap(prev => ({ ...prev, [crit.id]: checked }));
                                            if (checked) setAssignPsyScreening(true);
                                          }}
                                          className="w-3.5 h-3.5 rounded border-amber-400 accent-amber-600 cursor-pointer"
                                        />
                                        <span className={`text-[11px] font-semibold ${isPsyFlagged ? "text-amber-800" : "text-slate-500"}`}>
                                          Sàng lọc tâm lý
                                        </span>
                                      </label>
                                    </td>
                                    <td className="py-3 px-3 align-top space-y-1">
                                      <div className="text-xs font-semibold text-[#003B3A]">
                                        {selectedTrialTeacherName}
                                      </div>
                                      {isPsyFlagged && (
                                        <div className="inline-flex flex-col px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                                          <span className="font-semibold">GV Tâm lý:</span>
                                          <span>{selectedPsychologistName || "Chưa chọn"}</span>
                                        </div>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Khối 3: Kết quả học trải nghiệm & Kết quả đánh giá học trải nghiệm */}
              <div className="bg-[#F8FAFC] rounded-2xl border border-[#E2E8F0] p-4 space-y-4">
                <h4 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-2">
                  3. Kết quả học trải nghiệm &amp; Kết quả đánh giá học trải nghiệm
                </h4>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Kết quả học trải nghiệm (GV đánh giá) */}
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-800">Kết quả học trải nghiệm (GV đánh giá)</span>
                      <div className="flex gap-1.5">
                        {[
                          { val: "DAT", label: "Đạt", active: "bg-emerald-600 text-white border-emerald-600", idle: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" },
                          { val: "CHUA_DAT", label: "Chưa đạt", active: "bg-rose-600 text-white border-rose-600", idle: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100" },
                        ].map(opt => (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => setAssignTrialResult(assignTrialResult === opt.val ? "" : opt.val)}
                            className={`px-3 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                              assignTrialResult === opt.val ? opt.active : opt.idle
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={assignTrialComment}
                      onChange={e => setAssignTrialComment(e.target.value)}
                      rows={2}
                      placeholder="Nhập nhận xét của giáo viên sau quá trình học trải nghiệm..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-[#008B85] bg-white"
                    />
                  </div>

                  {/* Kết quả đánh giá học trải nghiệm (BGH MN duyệt) */}
                  <div className="bg-white rounded-xl border border-[#E2E8F0] p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#003B3A]">Kết quả đánh giá học trải nghiệm (BGH MN)</span>
                      <div className="flex gap-1.5">
                        {[
                          { val: "DAT", label: "Đạt", active: "bg-emerald-600 text-white border-emerald-600", idle: "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100" },
                          { val: "KHONG_DAT", label: "Không đạt", active: "bg-rose-600 text-white border-rose-600", idle: "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100" },
                          { val: "Y_KIEN_KHAC", label: "Ý kiến khác", active: "bg-amber-600 text-white border-amber-600", idle: "bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100" },
                        ].map(opt => (
                          <button
                            key={opt.val}
                            type="button"
                            disabled={!canApproveTrialBgh}
                            onClick={() => setAssignTrialBghStatus(assignTrialBghStatus === opt.val ? "" : opt.val)}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              assignTrialBghStatus === opt.val ? opt.active : opt.idle
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      value={assignTrialBghComment}
                      onChange={e => setAssignTrialBghComment(e.target.value)}
                      disabled={!canApproveTrialBgh}
                      rows={2}
                      placeholder={canApproveTrialBgh ? "Nhập ý kiến phê duyệt kết quả đánh giá học trải nghiệm của BGH..." : "Chỉ BGH Mầm non mới có quyền phê duyệt"}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-xs outline-none focus:border-[#008B85] bg-white disabled:bg-slate-50 disabled:text-slate-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>
      
      {/* Modal: Criteria */}
      <Modal
        open={criteriaModal}
        onClose={() => setCriteriaModal(false)}
        title={editCriteria ? "Sửa Tiêu Chí" : "Thêm Tiêu Chí mới"}
        footer={(
          <>
            <button onClick={() => setCriteriaModal(false)} className="flex-1 text-xs font-black uppercase text-slate-400">
              Hủy
            </button>
            <button
              onClick={saveCriteria}
              disabled={savingCriteria}
              className="flex-1 py-3.5 bg-[#48BFE3] text-white rounded-none text-xs font-black"
            >
              {savingCriteria ? "Đang lưu..." : "Lưu"}
            </button>
          </>
        )}
      >
        <div className="space-y-4">
          <Field label="Nhóm tuổi" required>
            <select
              value={criteriaForm.ageGroup}
              onChange={e => setCriteriaForm({ ...criteriaForm, ageGroup: e.target.value })}
              className={inp}
            >
              {grades.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Mã Tiêu chí" required>
            <input
              value={criteriaForm.code}
              onChange={e => setCriteriaForm({ ...criteriaForm, code: e.target.value })}
              disabled={!!editCriteria}
              className={inp}
              placeholder="VD: TC_1824_01"
            />
          </Field>
          <Field label="Nội dung Tiêu chí" required>
            <textarea
              value={criteriaForm.name}
              onChange={e => setCriteriaForm({ ...criteriaForm, name: e.target.value })}
              className={inp + " resize-none"}
              rows={3}
              placeholder="Nhập mô tả chi tiết tiêu chí..."
            />
          </Field>
        </div>
      </Modal>

      {/* Modal Xem trước Email yêu cầu phê duyệt trước khi gửi */}
      {approvalPreviewModal.open && (
        <div
          className="fixed inset-0 z-[9995] flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4"
          onClick={() => !approvalPreviewModal.sending && setApprovalPreviewModal((prev) => ({ ...prev, open: false }))}
        >
          <div
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#003B3A] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-medium text-[#5EEAD4]">
                  {approvalPreviewModal.targetRole === "RESULT_NOTIFY"
                    ? "Chế độ xem trước · Tự động gửi sau khi GĐCS phê duyệt B10"
                    : approvalPreviewModal.targetRole === "BGH_RESULT_NOTIFY"
                      ? "Chế độ xem trước · Tự động gửi sau khi BGH / NT Mầm non duyệt B6/B9A"
                      : "Chế độ xem trước · Kiểm tra nội dung & người nhận trước khi gửi"}
                </p>
                <h3 className="text-base font-bold mt-0.5 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#5EEAD4]" />
                  {approvalPreviewModal.targetRole === "RESULT_NOTIFY"
                    ? "Xem trước Email TB kết quả GĐCS duyệt → Giáo vụ, Tư vấn, Nhóm trưởng chuyên môn"
                    : approvalPreviewModal.targetRole === "BGH_RESULT_NOTIFY"
                      ? "Xem trước Email TB kết quả BGH/NT MN duyệt → Khảo thí"
                      : approvalPreviewModal.targetRole === "BGH_MN"
                        ? "Xem trước Email yêu cầu NT Mầm non / BGH duyệt"
                        : "Xem trước Email yêu cầu GĐCS duyệt B10"}
                  {" — "}
                  {approvalPreviewModal.studentName || "Học sinh"}
                  {approvalPreviewModal.studentCode ? ` (${approvalPreviewModal.studentCode})` : ""}
                </h3>
              </div>
              <button
                type="button"
                disabled={approvalPreviewModal.sending}
                onClick={() => setApprovalPreviewModal((prev) => ({ ...prev, open: false }))}
                className="p-1.5 rounded-lg text-teal-100 hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Thanh chuyển đổi 4 mẫu Email khi ở chế độ Xem trước theo đợt */}
            {Array.isArray(approvalPreviewModal.studentIds) && approvalPreviewModal.studentIds.length > 0 && (
              <div className="px-5 py-2.5 bg-[#F0FDFA] border-b border-[#CCFBF1] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { key: "BGH_MN", label: "1. Email đợt → NT MN / BGH" },
                      { key: "BGH_RESULT_NOTIFY", label: "2. TB KQ NT MN/BGH → Khảo thí" },
                      { key: "GDCS", label: "3. Email đợt → GĐCS duyệt B10" },
                      { key: "RESULT_NOTIFY", label: "4. TB KQ GĐCS → Giáo vụ · Tư vấn · NT Chuyên môn" },
                    ] as const
                  ).map((t) => {
                    const active = approvalPreviewModal.targetRole === t.key;
                    const isAutoTab = t.key === "RESULT_NOTIFY" || t.key === "BGH_RESULT_NOTIFY";
                    return (
                      <button
                        key={t.key}
                        type="button"
                        disabled={approvalPreviewModal.loading || approvalPreviewModal.sending}
                        onClick={() =>
                          openBatchEmailPreviewMode(
                            t.key,
                            approvalPreviewModal.resultOutcome || "DAT",
                            isAutoTab ? true : Boolean(approvalPreviewModal.previewOnlyMode),
                            approvalPreviewModal.bghDecision || "DE_XUAT_DAT"
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          active
                            ? "bg-[#003B3A] text-white shadow-2xs"
                            : "bg-white text-slate-600 border border-[#E2E8F0] hover:border-[#00A19A] hover:text-[#003B3A]"
                        }`}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>

                {approvalPreviewModal.targetRole === "BGH_RESULT_NOTIFY" && (
                  <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-lg border border-[#E2E8F0]">
                    {(
                      [
                        { key: "DE_XUAT_DAT", label: "Đề xuất Đạt", cls: "bg-emerald-600 text-white" },
                        { key: "DE_XUAT_CHUA_DAT", label: "Chưa đạt", cls: "bg-rose-600 text-white" },
                        { key: "HEN_TRAI_NGHIEM_BO_SUNG", label: "Hẹn TN (B7B)", cls: "bg-[#008B85] text-white" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => openBatchEmailPreviewMode("BGH_RESULT_NOTIFY", "DAT", true, opt.key)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                          (approvalPreviewModal.bghDecision || "DE_XUAT_DAT") === opt.key
                            ? opt.cls
                            : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {approvalPreviewModal.targetRole === "RESULT_NOTIFY" && (
                  <div className="inline-flex items-center gap-1 bg-white p-0.5 rounded-lg border border-[#E2E8F0]">
                    <button
                      type="button"
                      onClick={() => openBatchEmailPreviewMode("RESULT_NOTIFY", "DAT", true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        (approvalPreviewModal.resultOutcome || "DAT") === "DAT"
                          ? "bg-emerald-600 text-white"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      Mẫu Đạt
                    </button>
                    <button
                      type="button"
                      onClick={() => openBatchEmailPreviewMode("RESULT_NOTIFY", "CHUA_DAT", true)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                        approvalPreviewModal.resultOutcome === "CHUA_DAT"
                          ? "bg-rose-600 text-white"
                          : "text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      Mẫu Chưa đạt
                    </button>
                  </div>
                )}
              </div>
            )}

            {approvalPreviewModal.loading ? (
              <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-slate-600">
                <Loader2 className="w-6 h-6 animate-spin text-[#00A19A]" />
                <span>Đang tạo bản xem trước email và danh sách người nhận...</span>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F8FAFC]">
                <div className="bg-white rounded-xl border border-[#E2E8F0] p-4 space-y-3 text-xs">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tiêu đề Email</label>
                    <input
                      type="text"
                      value={approvalPreviewModal.subject}
                      onChange={(e) => setApprovalPreviewModal((prev) => ({ ...prev, subject: e.target.value }))}
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1.5">
                      Người nhận theo cơ sở {approvalPreviewModal.campus} ({approvalPreviewModal.selectedEmails.length}/{approvalPreviewModal.recipients.length} đã chọn)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {approvalPreviewModal.recipients.map((r) => {
                        const checked = approvalPreviewModal.selectedEmails.includes(r.email);
                        return (
                          <label
                            key={r.email}
                            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border cursor-pointer transition-colors ${
                              checked
                                ? "bg-[#F0FDFA] border-[#00A19A] text-[#003B3A]"
                                : "bg-white border-[#E2E8F0] text-slate-500"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setApprovalPreviewModal((prev) => ({
                                  ...prev,
                                  selectedEmails: e.target.checked
                                    ? [...prev.selectedEmails, r.email]
                                    : prev.selectedEmails.filter((em) => em !== r.email),
                                }));
                              }}
                              className="rounded border-slate-300"
                            />
                            <span className="font-semibold">{r.fullName}</span>
                            <span className="text-[11px] text-slate-500">({r.email} · {r.role})</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Thêm email nhận bổ sung (tùy chọn, cách nhau bằng dấu phẩy)</label>
                    <input
                      type="text"
                      value={approvalPreviewModal.extraEmails}
                      onChange={(e) => setApprovalPreviewModal((prev) => ({ ...prev, extraEmails: e.target.value }))}
                      placeholder="vd: gdcs@skylineschool.edu.vn, bghmn@skylineschool.edu.vn"
                      className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
                  <div className="px-4 py-2 bg-[#003B3A] text-white text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2">
                    <span>Nội dung Email sẽ gửi (bản hiển thị thực tế)</span>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center rounded-lg bg-white/10 p-0.5">
                        <button
                          type="button"
                          onClick={() => setApprovalPreviewModal((prev) => ({ ...prev, viewport: "desktop" }))}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                            (approvalPreviewModal.viewport || "desktop") === "desktop"
                              ? "bg-[#00A19A] text-white"
                              : "text-teal-100 hover:text-white"
                          }`}
                        >
                          Máy tính
                        </button>
                        <button
                          type="button"
                          onClick={() => setApprovalPreviewModal((prev) => ({ ...prev, viewport: "mobile" }))}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                            approvalPreviewModal.viewport === "mobile"
                              ? "bg-[#00A19A] text-white"
                              : "text-teal-100 hover:text-white"
                          }`}
                        >
                          Điện thoại (390px)
                        </button>
                      </div>
                      <span className="text-[#5EEAD4]">Chế độ xem trước — chưa gửi</span>
                    </div>
                  </div>
                  <div className="bg-slate-100/70 flex justify-center p-2">
                    <iframe
                      title="Xem trước email phê duyệt Mầm non"
                      srcDoc={approvalPreviewModal.html}
                      className={`h-[480px] bg-white border border-slate-200 rounded-lg transition-all ${
                        approvalPreviewModal.viewport === "mobile" ? "w-[390px] max-w-full shadow-md" : "w-full"
                      }`}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="px-6 py-4 bg-white border-t border-[#E2E8F0] flex items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500">
                {approvalPreviewModal.targetRole === "RESULT_NOTIFY"
                  ? "Email này được hệ thống tự động gửi ngay khi GĐCS hoàn tất phê duyệt B10."
                  : approvalPreviewModal.targetRole === "BGH_RESULT_NOTIFY"
                    ? "Email này được hệ thống tự động gửi ngay khi BGH / Nhóm trưởng Mầm non xét duyệt B6/B9A."
                    : approvalPreviewModal.previewOnlyMode
                      ? "Đang ở chế độ chỉ xem trước. Bấm nút gửi theo đợt trên thanh Luồng xét duyệt khi đủ điều kiện để gửi thật."
                      : "Vui lòng kiểm tra danh sách người nhận & nội dung trước khi xác nhận gửi."}
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={approvalPreviewModal.sending}
                  onClick={() => setApprovalPreviewModal((prev) => ({ ...prev, open: false }))}
                  className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  {approvalPreviewModal.previewOnlyMode ||
                  approvalPreviewModal.targetRole === "RESULT_NOTIFY" ||
                  approvalPreviewModal.targetRole === "BGH_RESULT_NOTIFY"
                    ? "Đóng"
                    : "Hủy"}
                </button>
                {!approvalPreviewModal.previewOnlyMode &&
                  approvalPreviewModal.targetRole !== "RESULT_NOTIFY" &&
                  approvalPreviewModal.targetRole !== "BGH_RESULT_NOTIFY" && (
                  <button
                    type="button"
                    disabled={approvalPreviewModal.loading || approvalPreviewModal.sending}
                    onClick={confirmSendApprovalNotification}
                    className="px-5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005854] text-white text-xs font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {approvalPreviewModal.sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5 text-[#5EEAD4]" />
                    )}
                    Xác nhận gửi Email
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Drawer Điều phối hồ sơ Mầm non B1–B13 (Tâm lý BM.09, Hẹn trải nghiệm, Xuất thư BM.17/04) */}
      <PreschoolDossierDrawer
        studentId={workflowDrawerStudentId}
        initialTab={workflowDrawerTab}
        singleTabOnly={workflowDrawerSingleTab}
        onClose={() => setWorkflowDrawerStudentId(null)}
        onUpdated={() => {
          fetchStudentSummaries();
        }}
        staffUsers={[]}
      />

      {/* Modal Cấu hình Email BGHMN & GĐCS xét duyệt Mầm non */}
      <PreschoolApprovalEmailConfigModal
        isOpen={isPreschoolEmailConfigOpen}
        onClose={() => setIsPreschoolEmailConfigOpen(false)}
        config={preschoolEmailConfig}
        onSaved={(cfg) => {
          setPreschoolEmailConfig(cfg);
          notify("Đã lưu cấu hình email BGHMN & GĐCS xét duyệt!");
        }}
      />
    </div>
  );
}
