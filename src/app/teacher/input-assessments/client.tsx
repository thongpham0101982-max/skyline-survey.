"use client"
import { notify } from "@/lib/notify";
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import { SkylineBannerOverlay } from "@/components/ui/SkylineBannerOverlay"
/* eslint-disable */
// @ts-nocheck

import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { 
    BookOpen, Users, Save, CheckCircle2, CalendarDays, Layers, X, Clock, 
    SlidersHorizontal, ShieldCheck, GraduationCap, TrendingUp, AlertCircle, 
    Search, ChevronDown, ChevronUp, Sparkles, Filter, Check, RotateCcw, 
    HelpCircle, FileSpreadsheet, ShieldAlert, Award, HeartHandshake, Printer
} from "lucide-react";
import { ResponsiveContainer, ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from "recharts";
import PsychologyAssessmentForm from "./PsychologyAssessmentForm";
import ChildDevStandardForm from "./ChildDevStandardForm";
import ThinkingSkillsForm from "./ThinkingSkillsForm";
import PreschoolEvaluationForm from "./PreschoolEvaluationForm";
import PreschoolPsychologyForm from "./PreschoolPsychologyForm";
import PreschoolHealthForm from "./PreschoolHealthForm";
import DeadlineCountdownBanner from "@/components/shared/DeadlineCountdownBanner";
import ReportExportDrawer from "@/components/testing/ReportExportDrawer";
import { StudentOrientationModal } from "@/components/orientation/StudentOrientationModal";
import { StudentOrientationReportModal } from "@/components/orientation/StudentOrientationReportModal";
import { PvdhOrientationModal } from "@/components/orientation/PvdhOrientationModal";
import { GvcnHandoverDrawer } from "@/components/orientation/GvcnHandoverDrawer";
import { getDefaultPvdhCodeForGrade, BM_SHEET_STATUS_OPTIONS, normalizeK12GradeNumber } from "@/lib/pvdh/constants";
import { parseTeacherSummary } from "@/lib/pvdh/validation";
import { calculateCompositeScore, getColumnMaxScore, parseMaxScores, roundScore } from "@/lib/grading/formula-calculator";

const QUICK_REMARKS = [
    "Tiếp thu bài nhanh, tự tin và hoàn thành tốt yêu cầu.",
    "Nắm vững kiến thức cơ bản, thao tác bài làm cẩn thận.",
    "Tư duy logic nhạy bén, phản xạ tốt trong các tình huống.",
    "Cần rèn luyện thêm kỹ năng tính toán và chú ý trình bày.",
    "Cần tập trung hơn trong giờ học và chủ động tương tác.",
    "Diễn đạt lưu loát, ngôn từ phong phú, phát âm rõ ràng.",
    "Có tiến bộ trong quá trình làm bài, thái độ tích cực.",
    "Cần củng cố thêm các kiến thức nền tảng của môn học."
];

export default function TeacherAssessmentsClient({ user }: { user: any }) {
    const searchParams = useSearchParams();
    const urlType = searchParams.get("type") || "";
    const urlPeriodId = searchParams.get("periodId") || "";
    const urlBatchId = searchParams.get("batchId") || "";
    const urlSubjectId = searchParams.get("subjectId") || "";
    const urlStudentCode = searchParams.get("studentCode") || "";
    const urlStudentId = searchParams.get("studentId") || "";
    const urlAutoOpen = searchParams.get("autoOpen") === "true";

    const [assignments, setAssignments] = useState<any[]>([]);
    const [isMounted, setIsMounted] = useState(false);
    const [activeChartTab, setActiveChartTab] = useState<"grade" | "class">("grade");
    const [isChartCollapsed, setIsChartCollapsed] = useState<boolean>(true);
    const [highlightedStudentCode, setHighlightedStudentCode] = useState<string>("");
    const [orientationTargetStudent, setOrientationTargetStudent] = useState<any | null>(null);
    const [pvdhTargetStudent, setPvdhTargetStudent] = useState<any | null>(null);
    const [pvdhInitialSection, setPvdhInitialSection] = useState<any>("FULL_FORM");
    const [isGvcnHandoverOpen, setIsGvcnHandoverOpen] = useState<boolean>(false);
    const [reportTargetStudent, setReportTargetStudent] = useState<any | null>(null);
    const [activeReportOrientationData, setActiveReportOrientationData] = useState<any | null>(null);
    const [reportInitialViewMode, setReportInitialViewMode] = useState<"ALL" | "PSYCHOLOGY_ONLY">("ALL");

    useEffect(() => {
        setIsMounted(true);
    }, []);

    const [selectedPeriodId, setSelectedPeriodId] = useState<string>("");
    const [selectedBatchId, setSelectedBatchId] = useState<string>("all");
    const [latestBatchInfo, setLatestBatchInfo] = useState<any>(null);
    const [lastAppliedUrlKey, setLastAppliedUrlKey] = useState<string>("");

    // Luôn ưu tiên áp dụng tham số Deep Link từ URL (?type=...&periodId=...&batchId=...&subjectId=...) kể cả khi người dùng bấm từ Chuông thông báo khi đang đứng tại trang
    useEffect(() => {
        if (!Array.isArray(assignments) || assignments.length === 0) return;
        const currentUrlKey = `${urlType}__${urlPeriodId}__${urlBatchId}__${urlSubjectId}`;

        if ((urlPeriodId || urlBatchId || urlSubjectId) && currentUrlKey !== lastAppliedUrlKey) {
            if (urlPeriodId && assignments.some(a => a.periodId === urlPeriodId)) {
                setSelectedPeriodId(urlPeriodId);
                if (urlBatchId && assignments.some(a => a.periodId === urlPeriodId && (a.batchId === urlBatchId || urlBatchId === "all"))) {
                    setSelectedBatchId(urlBatchId);
                } else {
                    const firstBatchAssign = assignments.find(a => a.periodId === urlPeriodId && a.batchId);
                    setSelectedBatchId(firstBatchAssign?.batchId || "all");
                }
                setLastAppliedUrlKey(currentUrlKey);
                return;
            } else if (urlBatchId) {
                const matchedByBatch = assignments.find(a => a.batchId === urlBatchId);
                if (matchedByBatch) {
                    setSelectedPeriodId(matchedByBatch.periodId);
                    setSelectedBatchId(urlBatchId);
                    setLastAppliedUrlKey(currentUrlKey);
                    return;
                }
            }
        }

        const typeFilteredAssignments = urlType === "preschool"
            ? assignments.filter(a => a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation" || a.subjectId === "preschool-psychology" || a.subjectId === "preschool-health")
            : urlType === "general"
                ? assignments.filter(a => !(a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation" || a.subjectId === "preschool-psychology" || a.subjectId === "preschool-health"))
                : assignments;
        const pool = typeFilteredAssignments.length > 0 ? typeFilteredAssignments : assignments;

        if (!selectedPeriodId || (urlType && currentUrlKey !== lastAppliedUrlKey && !pool.some(a => a.periodId === selectedPeriodId))) {
            const allBatchesMap = new Map();
            pool.forEach(a => {
                if (a && a.batch && a.period) {
                    const existing = allBatchesMap.get(a.batchId);
                    const assignTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                    if (!existing || assignTime > (existing.latestAssignTime || 0)) {
                        allBatchesMap.set(a.batchId, {
                            ...a.batch,
                            periodId: a.periodId,
                            periodName: a.period.name,
                            periodCode: a.period.code,
                            latestAssignTime: Math.max(assignTime, existing?.latestAssignTime || 0)
                        });
                    }
                }
            });
            const allBatches = Array.from(allBatchesMap.values());
            
            if (allBatches.length > 0) {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                
                let activeBatch = allBatches.find((b: any) => {
                    if (!b.startDate || !b.endDate) return false;
                    const start = new Date(b.startDate);
                    const end = new Date(b.endDate);
                    start.setHours(0, 0, 0, 0);
                    end.setHours(23, 59, 59, 999);
                    return today >= start && today <= end;
                });
                
                if (!activeBatch) {
                    // Ưu tiên Đợt vừa mới được phân công gần nhất (latestAssignTime) để GV thấy ngay nhiệm vụ mới
                    const sorted = [...allBatches].sort((a: any, b: any) => {
                        if ((b.latestAssignTime || 0) !== (a.latestAssignTime || 0)) {
                            return (b.latestAssignTime || 0) - (a.latestAssignTime || 0);
                        }
                        const todayTime = today.getTime();
                        const dateA = new Date(a.endDate || a.startDate || 0).getTime();
                        const dateB = new Date(b.endDate || b.startDate || 0).getTime();
                        return Math.abs(dateA - todayTime) - Math.abs(dateB - todayTime);
                    });
                    activeBatch = sorted[0];
                }
                
                if (activeBatch) {
                    setSelectedPeriodId(activeBatch.periodId);
                    setSelectedBatchId(activeBatch.id);
                    setLastAppliedUrlKey(currentUrlKey);
                }
            } else if (pool[0]?.periodId) {
                setSelectedPeriodId(pool[0].periodId);
                setSelectedBatchId("all");
                setLastAppliedUrlKey(currentUrlKey);
            }
        }
    }, [assignments, selectedPeriodId, urlType, urlPeriodId, urlBatchId, urlSubjectId, lastAppliedUrlKey]);

    useEffect(() => {
        if (!Array.isArray(assignments) || assignments.length === 0) {
            setLatestBatchInfo(null);
            return;
        }

        const directAssignments = assignments.filter(a => !String(a?.id || "").startsWith("synthesized_"));
        const sourceList = directAssignments.length > 0 ? directAssignments : assignments;

        const allBatchesMap = new Map();
        sourceList.forEach(a => {
            if (a && a.batch && a.period && (!selectedPeriodId || a.periodId === selectedPeriodId)) {
                const existing = allBatchesMap.get(a.batchId);
                const assignTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                if (!existing || assignTime > (existing.latestAssignTime || 0)) {
                    allBatchesMap.set(a.batchId, {
                        ...a.batch,
                        periodId: a.periodId,
                        periodName: a.period.name,
                        periodCode: a.period.code,
                        isPreschool: Boolean(a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation"),
                        latestAssignTime: Math.max(assignTime, existing?.latestAssignTime || 0)
                    });
                }
            }
        });
        const allBatches = Array.from(allBatchesMap.values());
        
        if (allBatches.length > 0) {
            if (selectedBatchId && selectedBatchId !== "all") {
                const selectedBatchObj = allBatches.find((b: any) => b.id === selectedBatchId);
                if (selectedBatchObj) {
                    setLatestBatchInfo(selectedBatchObj);
                    return;
                }
            }

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            
            let targetBatch = allBatches.find((b: any) => {
                if (!b.startDate || !b.endDate) return false;
                const start = new Date(b.startDate);
                const end = new Date(b.endDate);
                start.setHours(0, 0, 0, 0);
                end.setHours(23, 59, 59, 999);
                return today >= start && today <= end;
            });

            if (!targetBatch) {
                const sorted = [...allBatches].sort((a: any, b: any) => (b.latestAssignTime || 0) - (a.latestAssignTime || 0));
                targetBatch = sorted[0];
            }
            
            setLatestBatchInfo(targetBatch || null);
        } else {
            const fallbackAssign = sourceList.find(a => a?.period && (!selectedPeriodId || a.periodId === selectedPeriodId)) || sourceList[0];
            if (fallbackAssign?.period) {
                setLatestBatchInfo({
                    id: null,
                    name: "Tất cả đợt trong kỳ",
                    periodId: fallbackAssign.periodId,
                    periodName: fallbackAssign.period.name,
                    periodCode: fallbackAssign.period.code,
                    isPreschool: Boolean(fallbackAssign.isPreschool || fallbackAssign.subjectId === "preschool" || fallbackAssign.subjectId === "preschool-probation")
                });
            } else {
                setLatestBatchInfo(null);
            }
        }
    }, [assignments, selectedPeriodId, selectedBatchId]);

    const latestBatchStats = useMemo(() => {
        if (!latestBatchInfo || !Array.isArray(assignments)) return [];
        
        const directAssignments = assignments.filter(a => !String(a?.id || "").startsWith("synthesized_"));
        const sourceList = directAssignments.length > 0 ? directAssignments : assignments;

        const batchAssignments = sourceList.filter(a => {
            if (latestBatchInfo.periodId && a.periodId !== latestBatchInfo.periodId) return false;
            if (latestBatchInfo.id) return a.batchId === latestBatchInfo.id;
            return true;
        });
        const groups = new Map();
        
        batchAssignments.forEach(a => {
            const grade = a.grade || (a.isPreschool ? "Mầm non" : "Tất cả khối");
            let system = a.educationSystem || (a.isPreschool ? "Mầm non" : "Tất cả hệ");
            if (a.isPreschool) {
                system = "Mầm non";
            }
            const subLabel = a.subject?.name || "";
            
            const key = grade + "__" + system;
            const count = Number(a.studentCount) || 0;
            
            if (!groups.has(key)) {
                groups.set(key, { grade, system, count, subjects: subLabel ? [subLabel] : [] });
            } else {
                const grp = groups.get(key);
                grp.count = Math.max(grp.count, count);
                if (subLabel && !grp.subjects.includes(subLabel)) {
                    grp.subjects.push(subLabel);
                }
            }
        });
        
        return Array.from(groups.values());
    }, [assignments, latestBatchInfo]);

    const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>("");
    const [selectedGrade, setSelectedGrade] = useState<string>("all");
    const [selectedSystemCode, setSelectedSystemCode] = useState<string>("all");
    const [isUnlockRequestOpen, setIsUnlockRequestOpen] = useState(false);
    const [unlockReason, setUnlockReason] = useState("");
    
    // Psychology Form States
    const [isPsychModalOpen, setIsPsychModalOpen] = useState(false);
    const [activePsychStudent, setActivePsychStudent] = useState<any>(null);
    const [isChildDevModalOpen, setIsChildDevModalOpen] = useState(false);
    const [isPreschoolModalOpen, setIsPreschoolModalOpen] = useState(false);
    const [activePreschoolStudent, setActivePreschoolStudent] = useState<any>(null);
    const [isThinkingSkillsModalOpen, setIsThinkingSkillsModalOpen] = useState(false);
    const [activeThinkingSkillsStudent, setActiveThinkingSkillsStudent] = useState<any>(null);
    const [activeChildDevStudent, setActiveChildDevStudent] = useState<any>(null);
    
    const [students, setStudents] = useState<any[]>([]);
    const [isConfirmingB4, setIsConfirmingB4] = useState(false);
    const [b4ConfirmedByAssignment, setB4ConfirmedByAssignment] = useState<Record<string, { count: number; at: string }>>({});

    const latestBatchTotalStudents = useMemo(() => {
        const sumFromStats = latestBatchStats.reduce((sum, g) => sum + (Number(g.count) || 0), 0);
        if (sumFromStats > 0) return sumFromStats;
        return students.length;
    }, [latestBatchStats, students.length]);
    const [loading, setLoading] = useState(true);
    const [saveStatus, setSaveStatus] = useState<Record<string, string>>({});
    const [stats, setStats] = useState<any>(null);
    const [evaluationTab, setEvaluationTab] = useState<"pending" | "evaluated" | "all">("pending");
    const [currentPage, setCurrentPage] = useState<number>(1);
    const [isExportDrawerOpen, setIsExportDrawerOpen] = useState<boolean>(false);

    // Productivity & Teacher UX states
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [onlyPendingFilter, setOnlyPendingFilter] = useState<boolean>(false);
    const [dirtyStudentIds, setDirtyStudentIds] = useState<Set<string>>(new Set<string>());
    const [isBulkSaving, setIsBulkSaving] = useState<boolean>(false);
    const [quickCommentTarget, setQuickCommentTarget] = useState<{ studentId: string; colIndex: number } | null>(null);

    const [academicYear, setAcademicYear] = useState<string>("");
    const [gradeConfigs, setGradeConfigs] = useState<any[]>([]);
    const [refreshStudentTrigger, setRefreshStudentTrigger] = useState<number>(0);
    const fetchStudents = () => setRefreshStudentTrigger(prev => prev + 1);

    useEffect(() => {
        const handleYearChange = () => {
            const yr = localStorage.getItem("selectedAcademicYear") || "";
            setAcademicYear(yr);
        };
        window.addEventListener("academicYearChanged", handleYearChange);
        handleYearChange();
        return () => window.removeEventListener("academicYearChanged", handleYearChange);
    }, []);

    useEffect(() => {
        fetch(`/api/teacher-assessments?action=getStats&academicYearId=${academicYear || ""}`)
            .then(res => res.json())
            .then(data => {
                if (data && typeof data.total === 'number') {
                    setStats(data);
                } else {
                    setStats(null);
                }
            })
            .catch(() => setStats(null));

        fetch(`/api/teacher-assessments?action=getGradeConfigs&academicYearId=${academicYear || ""}`)
            .then(res => res.json())
            .then(data => {
                if (Array.isArray(data)) {
                    setGradeConfigs(data);
                }
            })
            .catch(err => console.error("Error fetching gradeConfigs in teacher view:", err));
    }, [academicYear]);

    useEffect(() => {
        setLoading(true);
        fetch(`/api/teacher-assessments?action=getAssignments&academicYearId=${academicYear || ""}&_t=${Date.now()}`, { cache: "no-store" })
            .then(res => res.json())
            .then(data => {
                if(Array.isArray(data)) {
                    const activeList = data.filter((a: any) => a?.batch?.status !== "COMPLETED");
                    setAssignments(activeList);
                    const hydratedB4: Record<string, { count: number; at: string }> = {};
                    for (const a of activeList) {
                        if (a?.id && (a.b4Completed || (a.b4ConfirmedCount || 0) > 0)) {
                            hydratedB4[a.id] = {
                                count: Number(a.b4ConfirmedCount || a.studentCount || 0),
                                at: a.b4ConfirmedAt
                                    ? new Date(a.b4ConfirmedAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                                    : "Đã xác nhận",
                            };
                        }
                    }
                    if (Object.keys(hydratedB4).length > 0) {
                        setB4ConfirmedByAssignment((prev) => ({ ...hydratedB4, ...prev }));
                    }
                    setSelectedPeriodId("");
                    setSelectedBatchId("");
                    setSelectedAssignmentId("");
                    setLastAppliedUrlKey("");
                    setStudents([]);
                } else {
                    console.error('API Error:', data);
                    setAssignments([]);
                    setSelectedPeriodId("");
                    setSelectedAssignmentId("");
                    setStudents([]);
                }
                setLoading(false);
            })
            .catch(err => {
                console.error(err);
                setAssignments([]);
                setSelectedPeriodId("");
                setSelectedAssignmentId("");
                setStudents([]);
                setLoading(false);
            });
    }, [academicYear, urlPeriodId, urlBatchId, urlSubjectId]);

    // Filtered lists
    const periods = useMemo(() => {
        if (!Array.isArray(assignments)) return [];
        const pMap = new Map();
        assignments.forEach(a => { if (a && a.period) pMap.set(a.periodId, a.period) });
        return Array.from(pMap.values());
    }, [assignments]);

    const batches = useMemo(() => {
        if (!Array.isArray(assignments)) return [];
        const bMap = new Map();
        assignments.forEach(a => {
            if (a.periodId === selectedPeriodId && a.batch) {
                bMap.set(a.batchId, a.batch);
            }
        });
        return Array.from(bMap.values());
    }, [assignments, selectedPeriodId]);

    const availableAssignments = useMemo(() => {
        if (!Array.isArray(assignments)) return [];
        const filtered = assignments.filter(a => a.periodId === selectedPeriodId && (selectedBatchId === "all" || !a.batchId || a.batchId === selectedBatchId));
        
        // Group by subjectId to consolidate the dropdown
        const unique = new Map();
        filtered.forEach(a => {
            const subNameNormalized = (a.subject?.name || "").toLowerCase().normalize("NFC");
            const subCode = (a.subject?.code || "").toLowerCase();
            const gradeVal = String(a.grade || "").replace("Khối ", "").trim();
            const isChildDev = (subNameNormalized.includes("chuẩn phát triển trẻ em") || subNameNormalized.includes("bộ chuẩn phát triển") || subCode.includes("cpt") || subCode.includes("tci")) && gradeVal === "1";
            
            if (isChildDev) {
                const key = a.subjectId;
                if (!unique.has(key)) {
                    unique.set(key, { ...a, overrideSystemLabel: "", overrideSystemCode: "", grade: "" });
                }
            } else if (a.isPreschoolHealth || a.subjectId === "preschool-health") {
                const key = "preschool-health";
                if (!unique.has(key)) {
                    unique.set(key, { ...a, id: "preschool-health-all", grade: "", overrideSystemLabel: "", subject: { ...a.subject, name: "Kiểm tra thể chất (Y tế Mầm non)" } });
                }
            } else if (a.isPreschoolPsychology || a.subjectId === "preschool-psychology") {
                const key = "preschool-psychology";
                if (!unique.has(key)) {
                    unique.set(key, { ...a, id: "preschool-psychology-all", grade: "", overrideSystemLabel: "", subject: { ...a.subject, name: "Đánh giá Tâm lý Mầm non" } });
                }
            } else if (a.isPreschoolProbation) {
                const key = "preschool-probation";
                if (!unique.has(key)) {
                    unique.set(key, { ...a, id: "preschool-probation-all", grade: "", overrideSystemLabel: "", subject: { ...a.subject, name: "Đánh giá Học trải nghiệm (Mầm non)" } });
                }
            } else if (a.isPreschool) {
                const key = "preschool";
                if (!unique.has(key)) {
                    unique.set(key, { ...a, id: "preschool-all", grade: "", overrideSystemLabel: "", subject: { ...a.subject, name: "Đánh giá Mầm non" } });
                }
            } else {
                const key = a.subjectId;
                if (!unique.has(key)) {
                    unique.set(key, { ...a, overrideSystemLabel: "", overrideSystemCode: "", grade: "" });
                }
            }
        });
        
        return Array.from(unique.values());
    }, [assignments, selectedPeriodId, selectedBatchId]);

    const availableGradeOptions = useMemo(() => {
        if (!selectedAssignmentId || !Array.isArray(assignments)) return [];
        const currentAssign = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
        if (!currentAssign) return [];
        const subjectId = currentAssign.subjectId;
        if (!subjectId || subjectId === "preschool" || currentAssign.isPreschool) return [];
        
        const relatedAssignments = assignments.filter(a =>
            a.subjectId === subjectId &&
            a.periodId === selectedPeriodId &&
            (selectedBatchId === "all" || !a.batchId || a.batchId === selectedBatchId)
        );
        
        const gradeMap = new Map<string, { grade: string; educationSystem: string }>();
        relatedAssignments.forEach(a => {
            const g = (a.grade || "").trim();
            const sys = (a.educationSystem || "").trim();
            if (g) {
                const key = `${g}__${sys}`;
                gradeMap.set(key, { grade: g, educationSystem: sys });
            }
        });
        
        return Array.from(gradeMap.values());
    }, [selectedAssignmentId, assignments, selectedPeriodId, selectedBatchId, availableAssignments]);

    const uniqueGrades = useMemo(() => {
        const grades = new Set<string>();
        availableGradeOptions.forEach(opt => {
            if (opt.grade) grades.add(opt.grade);
        });
        return Array.from(grades).sort((a: string, b: string) => {
            const numA = parseInt(a);
            const numB = parseInt(b);
            if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
            return a.localeCompare(b);
        });
    }, [availableGradeOptions]);

    const uniqueSystems = useMemo(() => {
        const systems = new Set<string>();
        availableGradeOptions.forEach(opt => {
            if (opt.educationSystem) systems.add(opt.educationSystem);
        });
        return Array.from(systems).sort();
    }, [availableGradeOptions]);

    // Reset grade/system when period changes
    useEffect(() => {
        setSelectedGrade("all");
        setSelectedSystemCode("all");
    }, [selectedPeriodId]);

    // Auto-select batch and subject when period changes
    useEffect(() => {
        if (!selectedPeriodId || !Array.isArray(assignments) || assignments.length === 0) return;

        // If URL param specifies batchId, prioritize it!
        if (urlBatchId && assignments.some(a => a.periodId === selectedPeriodId && (a.batchId === urlBatchId || urlBatchId === "all"))) {
            setSelectedBatchId(urlBatchId);
            return;
        }

        const bMap = new Map();
        assignments.forEach(a => {
            if (a.periodId === selectedPeriodId && a.batch) {
                const existing = bMap.get(a.batchId);
                const assignTime = a.createdAt ? new Date(a.createdAt).getTime() : 0;
                if (!existing || assignTime > (existing.latestAssignTime || 0)) {
                    bMap.set(a.batchId, {
                        ...a.batch,
                        latestAssignTime: Math.max(assignTime, existing?.latestAssignTime || 0)
                    });
                }
            }
        });
        const periodBatches = Array.from(bMap.values());

        let targetBatchId = "all";
        if (periodBatches.length > 0) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            
            const activeBatch = periodBatches.find((b: any) => {
                if (!b.startDate || !b.endDate) return false;
                const start = new Date(b.startDate);
                const end = new Date(b.endDate);
                start.setHours(0, 0, 0, 0);
                end.setHours(23, 59, 59, 999);
                return today >= start && today <= end;
            });
            
            if (activeBatch) {
                targetBatchId = activeBatch.id;
            } else {
                const sorted = [...periodBatches].sort((a: any, b: any) => (b.latestAssignTime || 0) - (a.latestAssignTime || 0));
                targetBatchId = sorted[0].id;
            }
        }
        
        setSelectedBatchId(targetBatchId);
    }, [selectedPeriodId, assignments, urlBatchId]);

    // Auto-select assignment (subject) when availableAssignments changes
    useEffect(() => {
        if (availableAssignments.length > 0) {
            if (urlSubjectId) {
                const targetAssign = availableAssignments.find(a => a.subjectId === urlSubjectId || a.id === urlSubjectId);
                if (targetAssign) {
                    setSelectedAssignmentId(targetAssign.id);
                    return;
                }
            }
            const currentObj = availableAssignments.find(a => a.id === selectedAssignmentId);
            const currentMatchesUrlType = currentObj && (
                !urlType ||
                (urlType === "preschool" && Boolean(currentObj.isPreschool || currentObj.subjectId === "preschool" || currentObj.subjectId === "preschool-probation")) ||
                (urlType === "general" && !Boolean(currentObj.isPreschool || currentObj.subjectId === "preschool" || currentObj.subjectId === "preschool-probation"))
            );
            if (!currentObj || !currentMatchesUrlType) {
                const preferred = urlType === "preschool"
                    ? availableAssignments.find(a => a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation")
                    : urlType === "general"
                        ? availableAssignments.find(a => !(a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation"))
                        : null;
                setSelectedAssignmentId((preferred || availableAssignments[0]).id);
            }
        } else {
            setSelectedAssignmentId("");
        }
    }, [availableAssignments, selectedAssignmentId, urlSubjectId, urlType]);

    // Reset tab, search, and page when filters change
    useEffect(() => {
        setEvaluationTab("pending");
        setCurrentPage(1);
        setSearchQuery("");
        setDirtyStudentIds(new Set<string>());
    }, [selectedAssignmentId, selectedBatchId, selectedGrade, selectedSystemCode]);

    useEffect(() => {
        if (availableGradeOptions.length === 1) {
            setSelectedGrade(availableGradeOptions[0].grade);
            setSelectedSystemCode(availableGradeOptions[0].educationSystem || "all");
        } else {
            setSelectedGrade("all");
            setSelectedSystemCode("all");
        }
    }, [selectedAssignmentId, selectedBatchId]);

    useEffect(() => {
        if (!selectedAssignmentId) {
            setStudents([]);
            return;
        }
        const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
        if (!assignment) return;

        setLoading(true);
        const gradeParam = selectedGrade !== "all" ? selectedGrade : "";
        const systemParam = selectedSystemCode !== "all" ? selectedSystemCode : "";
        const batchQueryParam = selectedBatchId === "all" ? "" : selectedBatchId;
        
        fetch(`/api/teacher-assessments?action=getStudents&periodId=${assignment.periodId}&grade=${encodeURIComponent(gradeParam)}&systemCode=${encodeURIComponent(systemParam)}&subjectId=${assignment.subjectId}&batchId=${batchQueryParam}&_t=${Date.now()}`, { cache: "no-store" })
            .then(res => res.json())
            .then(data => {
                if (!Array.isArray(data)) {
                    console.error('API getStudents error:', data);
                    setStudents([]);
                    setLoading(false);
                    return;
                }
                const enriched = data.map((st: any) => {
                    if (st.isPreschool) return st;
                    const sc = st.scores?.[0];
                    let scoreVals = [];
                    let commentVals = [];
                    try {
                        if (sc?.scores) scoreVals = JSON.parse(sc.scores);
                    } catch (e) {
                        console.error("Error parsing scoreVals:", e);
                    }
                    try {
                        if (sc?.comments) commentVals = JSON.parse(sc.comments);
                    } catch (e) {
                        console.error("Error parsing commentVals:", e);
                    }
                    return {
                        ...st,
                        scoreVals,
                        commentVals
                    };
                });
                setStudents(enriched);
                setLoading(false);
            })
            .catch(err => {
                console.error('Fetch students error:', err);
                setStudents([]);
                setLoading(false);
            });
    }, [selectedAssignmentId, assignments, availableAssignments, selectedBatchId, selectedGrade, selectedSystemCode, refreshStudentTrigger]);

    const handleScoreChange = (studentId: string, colIndex: number, val: string) => {
        const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
        if (activeGradeConfig) {
            const maxAllowed = activeGradeConfig.parsedMaxScores?.[colIndex];
            const colType = String(activeGradeConfig.parsedTypes?.[colIndex] || "SCORE_10");
            const colName = activeGradeConfig.parsedNames?.[colIndex] || `Cột ${colIndex + 1}`;
            
            if (colType.startsWith("SCORE_") && maxAllowed !== undefined && !isNaN(Number(maxAllowed))) {
                const numVal = parseFloat(val);
                if (!isNaN(numVal) && numVal > Number(maxAllowed)) {
                    notify(`Điểm [${colName}] tối đa là ${maxAllowed} đ!`);
                    val = String(maxAllowed);
                }
            }
        } else if (assignment) {
            const subName = (assignment.subject?.name || "").toLowerCase();
            const numVal = parseFloat(val);
            if (!isNaN(numVal)) {
                const student = students.find(s => s.id === studentId);
                const isGrade1 = student && String(student.grade || "").toLowerCase().replace("khối", "").replace("khoi", "").trim() === "1";
                
                if (subName.includes("vấn đáp")) {
                    const maxScore = 10;
                    if (numVal > maxScore) {
                        notify(`Điểm Tiếng Anh (vấn đáp) tối đa là ${maxScore} đ!`);
                        val = String(maxScore);
                    }
                } else if (subName.includes("viết")) {
                    if (isGrade1) {
                        notify("Khối 1 không có bài thi Tiếng Anh (viết)!");
                        val = "";
                    } else if (numVal > 10) {
                        notify("Điểm Tiếng Anh (viết) tối đa là 10 đ!");
                        val = "10";
                    }
                }
            }
        }
        setDirtyStudentIds(prev => new Set(prev).add(studentId));
        setStudents(prev => prev.map(st => {
            if (st.id === studentId) {
                const newScores = [...(st.scoreVals || [])];
                newScores[colIndex] = val;
                return { ...st, scoreVals: newScores };
            }
            return st;
        }));
    };

    const handleCommentChange = (studentId: string, colIndex: number, val: string) => {
        setDirtyStudentIds(prev => new Set(prev).add(studentId));
        setStudents(prev => prev.map(st => {
            if (st.id === studentId) {
                const newComments = [...(st.commentVals || [])];
                newComments[colIndex] = val;
                return { ...st, commentVals: newComments };
            }
            return st;
        }));
    };

    const saveStudentScore = async (st: any, customScores?: any[], customComments?: any[], options?: { keepOpen?: boolean }) => {
        const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
        if (!assignment) {
            if (customScores) throw new Error("Không tìm thấy thông tin phân công môn học để lưu kết quả.");
            return;
        }

        setSaveStatus(prev => ({ ...prev, [st.id]: "saving" }));
        
        try {
            const finalScores = customScores || st.scoreVals || [];
            const finalComments = customComments || st.commentVals || [];
            const payload = {
                studentId: st.id,
                subjectId: assignment.subjectId,
                scores: finalScores,
                comments: finalComments
            };

            const res = await fetch("/api/teacher-assessments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            if (res.ok) {
                setSaveStatus(prev => ({ ...prev, [st.id]: "saved" }));
                setDirtyStudentIds(prev => {
                    const next = new Set(prev);
                    next.delete(st.id);
                    return next;
                });

                const serializedScores = JSON.stringify(finalScores);
                const serializedComments = JSON.stringify(finalComments);
                const applyUpdatedStudent = (s: any) => {
                    let updatedScoresArr: any[];
                    if (Array.isArray(s.scores) && s.scores.length > 0) {
                        const hasMatchingSubject = s.scores.some((sc: any) => sc.subjectId === assignment.subjectId);
                        if (hasMatchingSubject) {
                            updatedScoresArr = s.scores.map((sc: any) =>
                                sc.subjectId === assignment.subjectId
                                    ? { ...sc, scores: serializedScores, comments: serializedComments }
                                    : sc
                            );
                        } else if (s.scores.length === 1 && !s.scores[0]?.subjectId) {
                            updatedScoresArr = [{ ...s.scores[0], subjectId: assignment.subjectId, scores: serializedScores, comments: serializedComments }];
                        } else {
                            updatedScoresArr = [...s.scores, { id: "temp", subjectId: assignment.subjectId, scores: serializedScores, comments: serializedComments }];
                        }
                    } else {
                        updatedScoresArr = [{ id: "temp", subjectId: assignment.subjectId, scores: serializedScores, comments: serializedComments }];
                    }
                    return {
                        ...s,
                        scoreVals: finalScores,
                        commentVals: finalComments,
                        scores: updatedScoresArr
                    };
                };

                setStudents(prev => prev.map(s => s.id === st.id ? applyUpdatedStudent(s) : s));
                setActivePsychStudent((prev: any) => prev && prev.id === st.id ? applyUpdatedStudent(prev) : prev);

                setTimeout(() => setSaveStatus(prev => ({ ...prev, [st.id]: "" })), 2500);
                
                if (customScores && !options?.keepOpen) {
                    setIsPsychModalOpen(false);
                }
            } else {
                const errData = await res.json().catch(() => ({}));
                setSaveStatus(prev => ({ ...prev, [st.id]: "error" }));
                const errMsg = "Có lỗi khi lưu kết quả: " + (errData?.error || res.statusText);
                if (customScores) throw new Error(errMsg);
            }
        } catch (err: any) {
            console.error('saveStudentScore error:', err);
            setSaveStatus(prev => ({ ...prev, [st.id]: "error" }));
            if (customScores) {
                throw err instanceof Error ? err : new Error("Có lỗi kết nối khi lưu kết quả!");
            }
        }
    };

    const handleBulkSave = async () => {
        if (dirtyStudentIds.size === 0) return;
        setIsBulkSaving(true);
        try {
            const studentList = students.filter(s => dirtyStudentIds.has(s.id));
            for (const st of studentList) {
                await saveStudentScore(st);
            }
            setDirtyStudentIds(new Set<string>());
        } catch (err) {
            console.error("Bulk save error:", err);
            notify("Đã xảy ra lỗi trong quá trình lưu dữ liệu hàng loạt.");
        } finally {
            setIsBulkSaving(false);
        }
    };

    const currentAssignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);

    // Dynamic Grade Config resolved from DB
    const activeGradeConfig = useMemo(() => {
        if (!currentAssignment || !Array.isArray(gradeConfigs) || gradeConfigs.length === 0) return null;
        const subId = currentAssignment.subjectId;
        if (!subId || currentAssignment.isPreschool) return null;

        const rawG = String(selectedGrade !== "all" ? selectedGrade : (currentAssignment.grade || "")).trim();
        const gClean = rawG.replace("Khối", "").trim();
        const sysClean = String(selectedSystemCode !== "all" ? selectedSystemCode : (currentAssignment.educationSystem || "")).trim();
        const pId = currentAssignment.periodId;
        const pMeta = `${currentAssignment.period?.code || ""} ${currentAssignment.period?.name || ""}`.toLowerCase();
        const inferredMilestone =
            pMeta.includes("hk2") || pMeta.includes("học kỳ 2") || pMeta.includes("hoc ky 2")
                ? "HK2"
                : pMeta.includes("hk1") || pMeta.includes("học kỳ 1") || pMeta.includes("hoc ky 1")
                    ? "HK1"
                    : "DAU_NAM";

        const candidates = gradeConfigs.filter(c => c.subjectId === subId);
        if (candidates.length === 0) return null;

        let bestMatch: any = null;
        let bestScore = -1;

        for (const c of candidates) {
            let score = 0;
            const cGrade = String(c.grade || "").replace("Khối", "").trim();
            const cSys = String(c.educationSystemCode || c.educationSystemId || "").trim();
            const cSysRaw = String(c.educationSystemId || "").trim();
            const cPeriod = String(c.periodId || "").trim();

            if (cPeriod === pId) score += 6;
            else if (cPeriod === inferredMilestone) score += 4;
            else if (cPeriod === "ALL" || !cPeriod) score += 1;
            else continue;

            if (cGrade === gClean && gClean !== "") score += 4;
            else if (cGrade === "ALL" || !cGrade) score += 1;
            else if (gClean !== "") continue;

            if (sysClean !== "" && (cSys.toLowerCase() === sysClean.toLowerCase() || cSysRaw.toLowerCase() === sysClean.toLowerCase())) score += 3;
            else if (cSys === "ALL" || !cSys || cSysRaw === "ALL") score += 1;
            else if (sysClean !== "") continue;

            if (score > bestScore) {
                bestScore = score;
                bestMatch = c;
            }
        }

        if (!bestMatch) return null;

        let names: string[] = [];
        let types: string[] = [];
        let maxScores: number[] = [];
        let weights: number[] = [];

        try {
            names = typeof bestMatch.columnNames === "string" ? JSON.parse(bestMatch.columnNames || "[]") : (bestMatch.columnNames || []);
        } catch(e) {}
        try {
            types = typeof bestMatch.columnTypes === "string" ? JSON.parse(bestMatch.columnTypes || "[]") : (bestMatch.columnTypes || []);
        } catch(e) {}
        try {
            maxScores = typeof bestMatch.columnMaxScores === "string" ? JSON.parse(bestMatch.columnMaxScores || "[]") : (bestMatch.columnMaxScores || []);
        } catch(e) {}
        try {
            weights = typeof bestMatch.weights === "string" ? JSON.parse(bestMatch.weights || "[]") : (bestMatch.weights || []);
        } catch(e) {}

        const colCount = bestMatch.columnCount || names.length || 1;
        while (names.length < colCount) names.push(`Cột ${names.length + 1}`);
        while (types.length < colCount) types.push("SCORE_10");
        while (maxScores.length < colCount) maxScores.push(10);
        while (weights.length < colCount) weights.push(1);

        return {
            ...bestMatch,
            columnCount: colCount,
            parsedNames: names,
            parsedTypes: types,
            parsedMaxScores: maxScores,
            parsedWeights: weights,
            hasComposite: Boolean(bestMatch.hasCompositeColumn),
            compositeColumnName: bestMatch.compositeColumnName || "Tổng điểm",
            hasRemark: bestMatch.hasRemarkColumn !== false && bestMatch.hasRemarkColumn !== 0
        };
    }, [currentAssignment, gradeConfigs, selectedGrade, selectedSystemCode]);
    
    const subName = (currentAssignment?.subject?.name || "").toLowerCase();
    const subCode = (currentAssignment?.subject?.code || "").toLowerCase();
    const subNameNormalized = subName.normalize("NFC");
    const gradeVal = String(currentAssignment?.grade || "").replace("Khối ", "").trim();
    const isPsychSubject = subName.includes("tâm lý") || subCode.includes("tly");
    const isOrientationSubject = subName.includes("định hướng") || subCode.includes("pdhdv") || subCode.includes("pvdh") || subName.includes("phỏng vấn định hướng");
    const isPreschoolSubject = currentAssignment?.isPreschool || currentAssignment?.subjectId === "preschool" || currentAssignment?.subjectId === "preschool-probation" || currentAssignment?.isPreschoolProbation;
    const isPreschoolProbationSubject = currentAssignment?.isPreschoolProbation || currentAssignment?.subjectId === "preschool-probation" || subName.includes("học thử") || subCode.includes("probation");
    const isChildDevSubject = (subNameNormalized.includes("chuẩn phát triển trẻ em") || subNameNormalized.includes("bộ chuẩn phát triển") || subCode.includes("cpt") || subCode.includes("tci")) && (gradeVal === "1" || gradeVal === "Tất cả" || gradeVal === "" || gradeVal === "");
    const isThinkingSkillsSubject = (subNameNormalized.includes("năng lực tư duy") || subCode.includes("nltd")) && (gradeVal === "1" || gradeVal === "Tất cả");
    const hideComments = activeGradeConfig ? !activeGradeConfig.hasRemark : (["toa", "tvi", "nva"].some(c => subCode.includes(c)) || ["toán", "tiếng việt", "ngữ văn"].some(s => subNameNormalized.includes(s)));

    const isEnglishAssignment = subName.includes("tiếng anh") || subCode.includes("eng") || subCode.includes("esl");
    const relatedEnglishAssignments = isEnglishAssignment ? availableAssignments.filter(a => 
        (a.subject?.name?.toLowerCase().includes("tiếng anh") || a.subject?.code?.toLowerCase().includes("eng") || a.subject?.code?.toLowerCase().includes("esl")) &&
        a.grade === currentAssignment.grade &&
        a.educationSystem === currentAssignment.educationSystem &&
        a.batchId === currentAssignment.batchId &&
        a.periodId === currentAssignment.periodId
    ).sort((a,b) => (a.subject?.name || "").localeCompare(b.subject?.name || "")) : [];
  
    const fetchAssignments = () => {
        fetch("/api/teacher-assessments?action=getAssignments")
            .then(res => res.json())
            .then(data => {
                if(Array.isArray(data)) setAssignments(data);
                else setAssignments([]);
            });
    };


    const handleUnlockRequestSubmit = async () => {
        if (!unlockReason.trim()) { notify("Vui lòng nhập lý do."); return; }
        const r = await fetch("/api/teacher-assessments", { 
            method: "PUT", 
            headers: { "Content-Type": "application/json" }, 
            body: JSON.stringify({
                action: "requestUnlock",
                assignmentId: selectedAssignmentId,
                reason: unlockReason,
                periodId: currentAssignment?.periodId,
                batchId: currentAssignment?.batchId ?? null,
                subjectId: currentAssignment?.subjectId,
                grade: currentAssignment?.grade,
                educationSystem: currentAssignment?.educationSystem,
                userId: currentAssignment?.userId,
                isPreschool: Boolean(currentAssignment?.isPreschool)
            }) 
        });
        if (r.ok) {
            const updatedRecord = await r.json().catch(() => null);
            setIsUnlockRequestOpen(false);
            setUnlockReason("");
            if (updatedRecord?.id && updatedRecord.id !== selectedAssignmentId) {
                setSelectedAssignmentId(updatedRecord.id);
            }
            fetchAssignments();
            notify("Đã gửi yêu cầu mở khóa thành công!");
        } else {
            const errData = await r.json().catch(() => ({}));
            notify("Lỗi: " + (errData?.error || r.statusText));
        }
    };

    const isPeriodLocked = currentAssignment?.period ? currentAssignment.period.status !== "ACTIVE" : false;
    const isBatchLocked = currentAssignment?.batch ? (currentAssignment.batch.status === "LOCKED" || currentAssignment.batch.status === "CLOSED") : false;
    const isLocked = currentAssignment ? (isPeriodLocked || isBatchLocked) && currentAssignment.unlockRequestStatus !== "APPROVED" : false;

    const isStudentSaved = (st: any) => {
        const isCustomSubject = isPsychSubject || isChildDevSubject || isThinkingSkillsSubject || isPreschoolSubject;
        if (isCustomSubject) {
            if (isPreschoolSubject) return st.scoredCount > 0;
            if (isThinkingSkillsSubject) return st.scoreVals?.length >= 1;
            if (isChildDevSubject) {
                if (st.tciRecord) {
                    return st.tciRecord.signatureStatus === "SIGNED" && st.tciRecord.evaluationStatus === "COMPLETED";
                }
                return Array.isArray(st.scoreVals) && st.scoreVals.filter((v: any) => v !== "" && v !== null && v !== undefined).length >= 16;
            }
            if (isPsychSubject) return st.scoreVals?.length >= 7;
            return false;
        }
        if (isOrientationSubject) {
            const pStatus = st.pvdhRecord?.workflowStatus;
            if (pStatus) {
                return ["COMPLETED", "SUBMITTED", "VERIFIED_LOCKED"].includes(pStatus);
            }
            return Boolean(st.orientationRecord?.id);
        }
        return (st.scores && st.scores.length > 0) || saveStatus[st.id] === "saved";
    };

    // Overall class statistics (before search filtering)
    const totalClassStudents = students.length;
    const totalEvaluatedStudents = useMemo(() => {
        return students.filter(st => isStudentSaved(st)).length;
    }, [students, isPsychSubject, isChildDevSubject, isThinkingSkillsSubject, isPreschoolSubject, saveStatus]);
    const totalPendingStudents = totalClassStudents - totalEvaluatedStudents;
    const completionPercentage = totalClassStudents > 0 ? Math.round((totalEvaluatedStudents / totalClassStudents) * 100) : 0;

    // Filter students by search term & pending toggle
    const searchedStudents = useMemo(() => {
        if (!students || students.length === 0) return [];
        const base = onlyPendingFilter ? students.filter(st => !isStudentSaved(st)) : students;
        if (!searchQuery.trim()) return base;
        const q = searchQuery.toLowerCase().trim();
        return base.filter(st => 
            (st.fullName || "").toLowerCase().includes(q) ||
            (st.studentCode || "").toLowerCase().includes(q) ||
            (st.className || "").toLowerCase().includes(q)
        );
    }, [students, searchQuery, onlyPendingFilter, isPsychSubject, isChildDevSubject, isThinkingSkillsSubject, isPreschoolSubject, saveStatus]);

    const pendingStudents = useMemo(() => {
        return searchedStudents.filter(st => !isStudentSaved(st));
    }, [searchedStudents, isPsychSubject, isChildDevSubject, isThinkingSkillsSubject, isPreschoolSubject, saveStatus]);

    const evaluatedStudents = useMemo(() => {
        return searchedStudents.filter(st => isStudentSaved(st));
    }, [searchedStudents, isPsychSubject, isChildDevSubject, isThinkingSkillsSubject, isPreschoolSubject, saveStatus]);

    const currentTabStudents = useMemo(() => {
        if (evaluationTab === "all") return searchedStudents;
        return evaluationTab === "pending" ? pendingStudents : evaluatedStudents;
    }, [evaluationTab, searchedStudents, pendingStudents, evaluatedStudents]);

    const totalPages = Math.ceil(currentTabStudents.length / 10) || 1;
    const safeCurrentPage = Math.max(1, Math.min(currentPage, totalPages));
    const paginatedStudents = useMemo(() => {
        const start = (safeCurrentPage - 1) * 10;
        return currentTabStudents.slice(start, start + 10);
    }, [currentTabStudents, safeCurrentPage]);

    // Handle Auto-Scroll, Page Switching & Modal Opening for Deep Link from Email
    useEffect(() => {
        if (!urlStudentCode && !urlStudentId) return;
        if (!Array.isArray(students) || students.length === 0) return;

        const targetIndex = searchedStudents.findIndex((s: any) => 
            (urlStudentCode && (s.studentCode === urlStudentCode || String(s.studentCode).toLowerCase() === urlStudentCode.toLowerCase())) ||
            (urlStudentId && s.id === urlStudentId)
        );

        if (targetIndex >= 0) {
            const target = searchedStudents[targetIndex];
            if (evaluationTab !== "all") {
                setEvaluationTab("all");
            }
            const targetPage = Math.floor(targetIndex / 10) + 1;
            setCurrentPage(targetPage);
            setHighlightedStudentCode(target.studentCode);

            setTimeout(() => {
                const el = document.getElementById(`student-row-${target.studentCode || target.id}`);
                if (el) {
                    el.scrollIntoView({ behavior: "smooth", block: "center" });
                }
            }, 350);

            if (urlAutoOpen) {
                if (isPsychSubject) {
                    setActivePsychStudent(target);
                    setIsPsychModalOpen(true);
                } else if (isThinkingSkillsSubject) {
                    setActiveThinkingSkillsStudent(target);
                    setIsThinkingSkillsModalOpen(true);
                } else if (isChildDevSubject) {
                    setActiveChildDevStudent(target);
                    setIsChildDevModalOpen(true);
                } else if (isPreschoolSubject) {
                    setActivePreschoolStudent(target);
                    setIsPreschoolModalOpen(true);
                } else if (isOrientationSubject) {
                    setPvdhInitialSection("FULL_FORM");
                    setPvdhTargetStudent(target);
                }
            }
        }
    }, [students, searchedStudents, urlStudentCode, urlStudentId, urlAutoOpen, isPsychSubject, isThinkingSkillsSubject, isChildDevSubject, isPreschoolSubject, evaluationTab]);

    const gradeChartData = useMemo(() => {
        if (!stats?.grades) return [];
        return Object.entries(stats.grades)
            .sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }))
            .map(([grade, count]) => ({ grade, count }));
    }, [stats]);

    const classChartData = useMemo(() => {
        if (!students || students.length === 0) return [];
        const classMap: Record<string, { className: string, total: number, evaluated: number, pending: number }> = {};
        
        students.forEach(st => {
            let cls = st.className;
            if (!cls || cls.trim() === "") {
                const gradePart = st.grade ? `Khối ${st.grade}` : "K.Rõ";
                const sysPart = st.surveyFormType || "Hệ Khác";
                cls = `${gradePart} - ${sysPart}`;
            }
            
            if (!classMap[cls]) {
                classMap[cls] = { className: cls, total: 0, evaluated: 0, pending: 0 };
            }
            classMap[cls].total++;
            if (isStudentSaved(st)) {
                classMap[cls].evaluated++;
            } else {
                classMap[cls].pending++;
            }
        });
        
        return Object.values(classMap).sort((a, b) => a.className.localeCompare(b.className, undefined, { numeric: true }));
    }, [students]);

    if (loading && assignments.length === 0) {
        return (
            <div className="min-h-[400px] flex flex-col items-center justify-center gap-3 text-slate-500">
                <div className="w-8 h-8 border-3 border-[#00A19A] border-t-transparent rounded-full animate-spin" />
                <span className="text-xs font-bold text-[#005854]">Đang tải dữ liệu phân công khảo sát...</span>
            </div>
        );
    }

    return (
        <div className="p-0 sm:p-2 md:p-6 max-w-[1440px] mx-auto space-y-4 md:space-y-6">
            
            {/* 1. Header Banner & Context */}
            <div className="relative overflow-hidden bg-gradient-to-r from-[#003B3A] via-[#005B58] to-[#48BFE3] rounded-3xl p-5 md:p-6 text-white shadow-xl">
                <SkylineBannerOverlay />
                
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <div className="hidden sm:flex w-12 h-12 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 text-teal-100 items-center justify-center shadow-inner shrink-0">
                            <GraduationCap className="w-7 h-7 text-white" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="text-[11px] font-semibold text-[#CCFBF1] bg-white/12 px-2 py-0.5 rounded-md border border-white/15">
                                    {isOrientationSubject ? "Phỏng vấn định hướng học sinh" : "Khảo sát đầu vào · Nhập kết quả"}
                                </span>
                                {academicYear && !/^(cm|cl)[a-z0-9]{15,}$/i.test(String(academicYear).trim()) && (
                                    <span className="text-[10px] font-bold text-teal-100/80 bg-teal-900/40 px-2 py-0.5 rounded-md">
                                        Niên khóa {academicYear}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-xl md:text-2xl font-black tracking-tight text-white">
                                {isPreschoolSubject || (urlType === "preschool" && !currentAssignment) || (assignments.length > 0 && assignments.every(a => a.isPreschool))
                                    ? "Khảo sát & Định hướng Mầm non"
                                    : isOrientationSubject
                                      ? "Phiếu phỏng vấn định hướng học sinh và trao đổi với phụ huynh (BM.KTĐBCL.31–42)"
                                      : currentAssignment?.subject?.name
                                        ? `${currentAssignment.subject.code ? `${currentAssignment.subject.code} – ` : ""}${currentAssignment.subject.name}`
                                        : "Nhập kết quả theo phân công"}
                            </h1>
                            <div className="flex items-center gap-2 mt-2 flex-wrap text-xs tabular-nums">
                                <span className="text-teal-100/90 font-medium">Giáo viên phụ trách:</span>
                                <span className="font-extrabold text-white bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-lg backdrop-blur-sm">
                                    {user?.fullName || user?.name || "Giáo viên"}
                                </span>
                                {(() => {
                                    const totalAssignedAll = (assignments || []).reduce(
                                        (sum, a) => sum + Number(a?.studentCount ?? (Array.isArray(a?.students) ? a.students.length : 0)),
                                        0
                                    );
                                    const totalCompletedAll = (assignments || []).reduce(
                                        (sum, a) => sum + Number(a?.completedCount ?? 0),
                                        0
                                    );
                                    const effectiveTotal = totalAssignedAll > 0 ? totalAssignedAll : totalClassStudents;
                                    const effectiveCompleted = totalAssignedAll > 0 ? Math.max(totalCompletedAll, totalEvaluatedStudents) : totalEvaluatedStudents;
                                    if (effectiveTotal <= 0) return null;
                                    const isAllDone = effectiveCompleted >= effectiveTotal;
                                    return (
                                        <>
                                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-white/15 border border-white/20 text-teal-50 text-[11px] font-semibold">
                                                <Users className="w-3.5 h-3.5 text-[#5EEAD4]" />
                                                <span>Đã gán phân công: <strong className="text-white font-extrabold">{effectiveTotal} HS</strong></span>
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg border text-[11px] font-bold ${
                                                    isAllDone
                                                        ? "bg-emerald-500/30 border-emerald-300/50 text-white"
                                                        : "bg-amber-400/20 border-amber-300/40 text-amber-100"
                                                }`}
                                            >
                                                <CheckCircle2 className={`w-3.5 h-3.5 ${isAllDone ? "text-[#5EEAD4]" : "text-amber-200"}`} />
                                                <span>Hoàn thành: <strong className="text-white font-extrabold">{effectiveCompleted}/{effectiveTotal} HS</strong></span>
                                            </span>
                                        </>
                                    );
                                })()}
                                {["ADMIN", "BGH_MN", "BGH MN", "BGH"].includes(user?.role) && (
                                    <a 
                                        href="/admin/xet-duyet-ket-qua" 
                                        className="inline-flex items-center gap-1.5 bg-[#008B85] hover:bg-[#00736E] text-white px-3 py-1 rounded-xl text-xs font-bold shadow-md shadow-teal-950/20 transition-all border border-white/20 ml-1 active:scale-95"
                                    >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span>Xét duyệt kết quả (BGH MN)</span>
                                    </a>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Progress Card in Hero */}
                    {students.length > 0 && (
                        <div className="bg-white/10 border border-white/20 rounded-2xl p-3.5 md:p-4 backdrop-blur-md shadow-inner flex flex-col gap-2 w-full lg:w-auto lg:min-w-[300px] tabular-nums">
                            <div className="flex items-center justify-between text-xs font-bold text-teal-100">
                                <span>Tiến độ đợt khảo sát:</span>
                                <span className="text-sm font-black text-white">{completionPercentage}%</span>
                            </div>
                            <div className="w-full h-2.5 bg-black/20 rounded-full overflow-hidden p-0.5">
                                <div 
                                    className="h-full bg-gradient-to-r from-[#5EEAD4] to-emerald-400 rounded-full transition-all duration-700 shadow-sm"
                                    style={{ width: `${completionPercentage}%` }}
                                />
                            </div>
                            <div className="flex items-center justify-between text-[11px] font-semibold text-teal-100/90 pt-1 border-t border-white/10">
                                <span>Đã đánh giá: <strong className="text-white font-black">{totalEvaluatedStudents}</strong>/{totalClassStudents} HS</span>
                                <span>Chưa chấm: <strong className="text-amber-200 font-black">{totalPendingStudents}</strong> HS</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* 1.5. Thanh chuyển nhanh đúng môn & mẫu phiếu được phân công cho GV */}
            {Array.isArray(assignments) && assignments.length > 0 && (() => {
                const grouped = new Map<string, { key: string; label: string; formBadge: string; periodId: string; batchId: string; subjectId: string; count: number; completed: number; isActive: boolean }>();
                for (const a of assignments) {
                    const subjId = String(a?.subjectId || a?.subject?.id || "");
                    const subjName = String(a?.subject?.name || "Khảo sát đầu vào");
                    const formBadge =
                        subjId === "preschool"
                            ? "BM.KTĐBCL.03/08"
                            : subjId === "preschool-health"
                              ? "B4A · Y tế thể chất"
                              : subjId === "preschool-psychology"
                              ? "BM.KTĐBCL.09"
                              : subjId === "preschool-probation"
                                ? "Phiếu Học trải nghiệm"
                                : /TÂM LÝ|TAM LY|PSY/i.test(subjName)
                                  ? "Phiếu Tâm lý K-12"
                                  : /ĐỊNH HƯỚNG|DINH HUONG|PHỎNG VẤN/i.test(subjName)
                                    ? "BM.KTĐBCL.31–42"
                                    : "Phiếu điểm môn";
                    const key = `${subjId}__${subjName}`;
                    const stCount = Number(a?.studentCount ?? (Array.isArray(a?.students) ? a.students.length : 0));
                    const doneCount = Number(a?.completedCount ?? 0);
                    const isActive =
                        currentAssignment &&
                        (String(currentAssignment.subjectId || "") === subjId && String(currentAssignment.subject?.name || "") === subjName);
                    if (!grouped.has(key)) {
                        grouped.set(key, {
                            key,
                            label: subjName,
                            formBadge,
                            periodId: a.periodId || "",
                            batchId: a.batchId || "all",
                            subjectId: subjId,
                            count: stCount,
                            completed: doneCount,
                            isActive: Boolean(isActive),
                        });
                    } else {
                        const ex = grouped.get(key)!;
                        ex.count += stCount;
                        ex.completed += doneCount;
                        if (isActive) ex.isActive = true;
                    }
                }
                const items = Array.from(grouped.values());
                return (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-3 shadow-2xs flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-bold text-[#003B3A] border-l-4 border-[#003B3A] pl-2.5 mr-1 whitespace-nowrap">
                            Phân công của bạn ({items.length} môn/mẫu):
                        </span>
                        {items.map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                onClick={() => {
                                    if (item.periodId) setSelectedPeriodId(item.periodId);
                                    if (item.batchId) setSelectedBatchId(item.batchId);
                                    if (typeof setSelectedSubjectId === "function" && item.subjectId) {
                                        setSelectedSubjectId(item.subjectId);
                                    }
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                                    item.isActive
                                        ? "bg-[#003B3A] text-white shadow-2xs"
                                        : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:border-[#00A19A] hover:text-[#003B3A]"
                                }`}
                            >
                                <span>{item.label}</span>
                                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${item.isActive ? "bg-[#00A19A] text-white" : "bg-white text-[#00736E] border border-[#CCFBF1]"}`}>
                                    {item.formBadge}
                                </span>
                                {item.count > 0 && (
                                    <span className={`text-[10px] font-bold ${item.isActive ? "text-[#5EEAD4]" : "text-slate-600"}`}>
                                        ({item.completed}/{item.count} HS)
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                );
            })()}

            {/* 1.6. Quy trình khảo sát đầu vào Mầm non (B1–B13) & Giai đoạn GV đang thực hiện */}
            {(isPreschoolSubject || (urlType === "preschool" && !currentAssignment) || (assignments.length > 0 && assignments.every(a => a.isPreschool))) && (() => {
                const activeSubjId = String(currentAssignment?.subjectId || currentAssignment?.subject?.id || "");
                const isHealthStage = activeSubjId === "preschool-health";
                const isProbationStage = activeSubjId === "preschool-probation";
                const isPsychStage = activeSubjId === "preschool-psychology";

                const activeStepIndex = isHealthStage
                    ? 1
                    : (isProbationStage || isPsychStage)
                      ? 3
                      : 2;

                const isCurrentStepDone = totalClassStudents > 0 && totalPendingStudents === 0;

                const workflowSteps = [
                    {
                        code: "B1–B3",
                        title: "Tiếp nhận & Hẹn lịch",
                        owner: "Tư vấn · Giáo vụ",
                        detail: "Đăng ký hồ sơ, xếp đợt & hẹn đón trẻ",
                    },
                    {
                        code: "B4A",
                        title: "Y tế & Thể chất",
                        owner: "Tổ Y tế",
                        detail: "Đo chiều cao, cân nặng & sàng lọc sức khỏe",
                    },
                    {
                        code: "B5 / B4B",
                        title: "GV Đánh giá Mầm non",
                        owner: "Giáo viên Mầm non",
                        detail: "Chấm BM.KTĐBCL.03/08 & ký số xác nhận",
                    },
                    {
                        code: "B6–B8",
                        title: isProbationStage
                            ? "Học trải nghiệm (B6/B8)"
                            : isPsychStage
                              ? "Phỏng vấn Tâm lý (B7A)"
                              : "Trải nghiệm & Tâm lý",
                        owner: isProbationStage
                            ? "GV lớp trải nghiệm"
                            : isPsychStage
                              ? "Chuyên viên Tâm lý"
                              : "GV trải nghiệm · Tâm lý",
                        detail: isProbationStage
                            ? "Quan sát học trải nghiệm tại lớp & ký số (B6)"
                            : isPsychStage
                              ? "Phỏng vấn sàng lọc BM.KTĐBCL.09"
                              : "Học thử tại lớp hoặc sàng lọc BM.KTĐBCL.09",
                    },
                    {
                        code: "B9–B10",
                        title: "Xét duyệt BGH & GĐCS",
                        owner: "BGH MN · GĐ Cơ sở",
                        detail: "Rà soát định tuyến (B9A) & phê duyệt (B10)",
                    },
                    {
                        code: "B11–B13",
                        title: "Trả KQ & Lưu hồ sơ",
                        owner: "Tư vấn · Giáo vụ",
                        detail: "Xuất thư BM.KTĐBCL.17/04 & lưu trữ",
                    },
                ];

                const activeStep = workflowSteps[activeStepIndex];

                return (
                    <section className="rounded-2xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden tabular-nums">
                        {/* Header Masthead */}
                        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-[#003B3A] shrink-0" />
                                <div>
                                    <h2 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                                        Quy trình khảo sát đầu vào Mầm non (B1–B13)
                                    </h2>
                                    <p className="text-[11px] text-slate-500">
                                        Theo dõi vị trí công việc của Thầy/Cô trong toàn trình xét tuyển Mầm non
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#003B3A] text-white text-[11px] font-bold shadow-2xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#5EEAD4]" />
                                    <span>Giai đoạn của bạn: {activeStep.code} · {activeStep.title}</span>
                                </span>
                                {totalClassStudents > 0 && (
                                    isCurrentStepDone ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-[#059669] border border-emerald-200 text-[11px] font-bold">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>Đã hoàn thành ({totalEvaluatedStudents}/{totalClassStudents} HS) · Chờ B9–B10</span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-300 text-[11px] font-bold">
                                            <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                                            <span>Đang thực hiện · Còn {totalPendingStudents}/{totalClassStudents} HS</span>
                                        </span>
                                    )
                                )}
                            </div>
                        </div>

                        {/* 6-Step Horizontal Pipeline */}
                        <div className="p-3.5 sm:p-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                                {workflowSteps.map((step, idx) => {
                                    const isPast = idx < activeStepIndex;
                                    const isCurrent = idx === activeStepIndex;
                                    const isNextAfterDone = isCurrentStepDone && idx === activeStepIndex + 1;

                                    return (
                                        <div
                                            key={step.code}
                                            className={`relative rounded-xl p-3 border transition-all flex flex-col justify-between gap-1.5 ${
                                                isCurrent
                                                    ? isCurrentStepDone
                                                        ? "bg-emerald-50/70 border-2 border-[#059669] shadow-xs"
                                                        : "bg-[#F0FDFA] border-2 border-[#00A19A] shadow-xs ring-2 ring-[#00A19A]/15"
                                                    : isPast
                                                      ? "bg-emerald-50/35 border-emerald-200/80"
                                                      : isNextAfterDone
                                                        ? "bg-amber-50/40 border-amber-300 border-dashed"
                                                        : "bg-[#F8FAFC] border-[#E2E8F0]"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-1.5">
                                                <div className="flex items-center gap-1.5">
                                                    <span
                                                        className={`w-5 h-5 rounded-md flex items-center justify-center text-[10.5px] font-bold shrink-0 ${
                                                            isCurrent
                                                                ? isCurrentStepDone
                                                                    ? "bg-[#059669] text-white"
                                                                    : "bg-[#003B3A] text-[#5EEAD4]"
                                                                : isPast
                                                                  ? "bg-[#059669] text-white"
                                                                  : "bg-slate-200 text-slate-600"
                                                        }`}
                                                    >
                                                        {isPast || (isCurrent && isCurrentStepDone) ? (
                                                            <Check className="w-3 h-3" />
                                                        ) : (
                                                            idx + 1
                                                        )}
                                                    </span>
                                                    <span
                                                        className={`text-[11px] font-bold ${
                                                            isCurrent
                                                                ? isCurrentStepDone
                                                                    ? "text-[#059669]"
                                                                    : "text-[#003B3A]"
                                                                : isPast
                                                                  ? "text-emerald-800"
                                                                  : "text-slate-600"
                                                        }`}
                                                    >
                                                        {step.code}
                                                    </span>
                                                </div>

                                                {isCurrent && (
                                                    <span
                                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                                                            isCurrentStepDone
                                                                ? "bg-[#059669] text-white"
                                                                : "bg-[#00A19A] text-white"
                                                        }`}
                                                    >
                                                        {isCurrentStepDone ? "Đã xong" : "Bạn ở đây"}
                                                    </span>
                                                )}
                                                {isPast && (
                                                    <span className="text-[10px] font-semibold text-emerald-700">
                                                        Bước trước
                                                    </span>
                                                )}
                                                {isNextAfterDone && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900">
                                                        Kế tiếp
                                                    </span>
                                                )}
                                            </div>

                                            <div>
                                                <div
                                                    className={`text-xs font-bold leading-snug ${
                                                        isCurrent ? "text-[#003B3A]" : isPast ? "text-slate-800" : "text-slate-700"
                                                    }`}
                                                >
                                                    {step.title}
                                                </div>
                                                <div className="text-[10.5px] font-semibold text-[#00736E] mt-0.5">
                                                    {step.owner}
                                                </div>
                                                <p className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                                                    {step.detail}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                );
            })()}

            {/* 1.7. Quy trình khảo sát đầu vào Phổ thông K-12 & Giai đoạn GV đang thực hiện */}
            {!(isPreschoolSubject || (urlType === "preschool" && !currentAssignment) || (assignments.length > 0 && assignments.every(a => a.isPreschool))) && (() => {
                const isSpecialEvalStage = Boolean(isPsychSubject || isChildDevSubject || isThinkingSkillsSubject);
                const activeStepIndex = isSpecialEvalStage
                    ? 3
                    : isOrientationSubject
                      ? 2
                      : 1;

                const isCurrentStepDone = totalClassStudents > 0 && totalPendingStudents === 0;

                const k12Steps = [
                    {
                        code: "B1",
                        title: "Tiếp nhận & Xếp đợt",
                        owner: "Tư vấn · Giáo vụ",
                        detail: "Tiếp nhận hồ sơ dự tuyển, xếp đợt & phân công GV",
                    },
                    {
                        code: "B2",
                        title: "Khảo sát môn học thuật",
                        owner: "GV Bộ môn",
                        detail: "Chấm điểm & nhận xét bài khảo sát đầu vào theo môn",
                    },
                    {
                        code: "B3",
                        title: "Phỏng vấn Định hướng",
                        owner: "Hội đồng PV · BM.KTĐBCL.31–42",
                        detail: "Phỏng vấn học sinh, trao đổi PHHS & hoàn tất phiếu",
                    },
                    {
                        code: "B4",
                        title: isPsychSubject
                            ? "Sàng lọc Tâm lý"
                            : isChildDevSubject
                              ? "Đánh giá Phát triển (TCI)"
                              : isThinkingSkillsSubject
                                ? "Đánh giá Tư duy"
                                : "Tâm lý & Năng lực đặc thù",
                        owner: "Chuyên viên Tâm lý · TCI",
                        detail: "Đánh giá chuyên sâu tâm lý, tư duy khi có chuyển tuyến",
                    },
                    {
                        code: "B5",
                        title: "Xét duyệt & Trả kết quả",
                        owner: "BGH · GĐCS · Tư vấn",
                        detail: "Tổng hợp kết quả, phê duyệt xét tuyển & xếp lớp",
                    },
                ];

                const activeStep = k12Steps[activeStepIndex];

                return (
                    <section className="rounded-2xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden tabular-nums">
                        {/* Header Masthead */}
                        <div className="px-4 sm:px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5">
                                <span className="w-1 h-5 rounded-full bg-[#003B3A] shrink-0" />
                                <div>
                                    <h2 className="text-xs sm:text-sm font-bold text-[#003B3A]">
                                        Quy trình khảo sát đầu vào Phổ thông K-12 (B1–B5)
                                    </h2>
                                    <p className="text-[11px] text-slate-500">
                                        Theo dõi vị trí công việc của Thầy/Cô trong toàn trình khảo sát &amp; định hướng K-12
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#003B3A] text-white text-[11px] font-bold shadow-2xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-[#5EEAD4]" />
                                    <span>Giai đoạn của bạn: {activeStep.code} · {activeStep.title}</span>
                                </span>
                                {totalClassStudents > 0 && (
                                    isCurrentStepDone ? (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 text-[#059669] border border-emerald-200 text-[11px] font-bold">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>Đã hoàn thành ({totalEvaluatedStudents}/{totalClassStudents} HS) · Chờ B5</span>
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-50 text-amber-900 border border-amber-300 text-[11px] font-bold">
                                            <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                                            <span>Đang thực hiện · Còn {totalPendingStudents}/{totalClassStudents} HS</span>
                                        </span>
                                    )
                                )}
                            </div>
                        </div>

                        {/* 5-Step Horizontal Pipeline */}
                        <div className="p-3.5 sm:p-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                                {k12Steps.map((step, idx) => {
                                    const isPast = idx < activeStepIndex;
                                    const isCurrent = idx === activeStepIndex;
                                    const isNextAfterDone = isCurrentStepDone && idx === activeStepIndex + 1;

                                    return (
                                        <div
                                            key={step.code}
                                            className={`relative rounded-xl p-3 border transition-all flex flex-col justify-between gap-1.5 ${
                                                isCurrent
                                                    ? isCurrentStepDone
                                                        ? "bg-emerald-50/70 border-2 border-[#059669] shadow-xs"
                                                        : "bg-[#F0FDFA] border-2 border-[#00A19A] shadow-xs ring-2 ring-[#00A19A]/15"
                                                    : isPast
                                                      ? "bg-emerald-50/35 border-emerald-200/80"
                                                      : isNextAfterDone
                                                        ? "bg-amber-50/40 border-amber-300 border-dashed"
                                                        : "bg-[#F8FAFC] border-[#E2E8F0]"
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-1.5">
                                                <div className="flex items-center gap-1.5">
                                                    <span
                                                        className={`w-5 h-5 rounded-md flex items-center justify-center text-[10.5px] font-bold shrink-0 ${
                                                            isCurrent
                                                                ? isCurrentStepDone
                                                                    ? "bg-[#059669] text-white"
                                                                    : "bg-[#003B3A] text-[#5EEAD4]"
                                                                : isPast
                                                                  ? "bg-[#059669] text-white"
                                                                  : "bg-slate-200 text-slate-600"
                                                        }`}
                                                    >
                                                        {isPast || (isCurrent && isCurrentStepDone) ? (
                                                            <Check className="w-3 h-3" />
                                                        ) : (
                                                            idx + 1
                                                        )}
                                                    </span>
                                                    <span
                                                        className={`text-[11px] font-bold ${
                                                            isCurrent
                                                                ? isCurrentStepDone
                                                                    ? "text-[#059669]"
                                                                    : "text-[#003B3A]"
                                                                : isPast
                                                                  ? "text-emerald-800"
                                                                  : "text-slate-600"
                                                        }`}
                                                    >
                                                        {step.code}
                                                    </span>
                                                </div>

                                                {isCurrent && (
                                                    <span
                                                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap ${
                                                            isCurrentStepDone
                                                                ? "bg-[#059669] text-white"
                                                                : "bg-[#00A19A] text-white"
                                                        }`}
                                                    >
                                                        {isCurrentStepDone ? "Đã xong" : "Bạn ở đây"}
                                                    </span>
                                                )}
                                                {isPast && (
                                                    <span className="text-[10px] font-semibold text-emerald-700">
                                                        Bước trước
                                                    </span>
                                                )}
                                                {isNextAfterDone && (
                                                    <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-900">
                                                        Kế tiếp
                                                    </span>
                                                )}
                                            </div>

                                            <div>
                                                <div
                                                    className={`text-xs font-bold leading-snug ${
                                                        isCurrent ? "text-[#003B3A]" : isPast ? "text-slate-800" : "text-slate-700"
                                                    }`}
                                                >
                                                    {step.title}
                                                </div>
                                                <div className="text-[10.5px] font-semibold text-[#00736E] mt-0.5">
                                                    {step.owner}
                                                </div>
                                                <p className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                                                    {step.detail}
                                                </p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                );
            })()}

            {/* 2. Notification Banner for Assigned Survey Period, Batch & Student Count */}
            {latestBatchInfo && (
                <div className="relative overflow-hidden p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 border-l-4 border-l-[#003B3A] shadow-sm">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0 shadow-sm mt-0.5">
                                <AlertCircle className="w-5 h-5" />
                            </div>
                            <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-teal-50 text-[#00736E] border border-teal-200 text-[11px] font-bold">
                                        Thông báo phân công • {isPreschoolSubject || latestBatchInfo.isPreschool ? "Khảo sát Mầm non" : isOrientationSubject ? "Phỏng vấn định hướng Phổ thông" : "Khảo sát đầu vào theo phân công"}
                                    </span>
                                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold tabular-nums">
                                        Số lượng: {latestBatchTotalStudents} HS khảo sát
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-700">
                                    <span>
                                        Kỳ khảo sát: <strong className="font-bold text-slate-900">{latestBatchInfo.periodName}</strong>
                                    </span>
                                    <span>
                                        Đợt khảo sát: <strong className="font-bold text-[#00736E]">{latestBatchInfo.name}</strong>
                                    </span>
                                    <span>
                                        Số lượng HS khảo sát: <strong className="font-bold text-slate-900 tabular-nums">{latestBatchTotalStudents} học sinh</strong>
                                    </span>
                                </div>
                            </div>
                        </div>

                        {latestBatchStats && latestBatchStats.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 self-start lg:self-center">
                                <span className="text-[11px] font-bold text-slate-500 mr-1">Chi tiết phân công:</span>
                                {latestBatchStats.map((stat, idx) => (
                                    <span key={idx} className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-50 text-slate-800 text-[11px] font-bold border border-slate-200 tabular-nums">
                                        {stat.grade}{stat.system && stat.system !== stat.grade ? ` (${stat.system})` : ""}{stat.subjects?.length ? ` • ${stat.subjects.join(", ")}` : ""}: <strong className="ml-1 text-[#00736E]">{stat.count} HS</strong>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* 3. Survey Filter Control Panel */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 md:p-6 transition-all duration-300">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#00A19A] flex items-center justify-center">
                            <SlidersHorizontal className="w-4 h-4" />
                        </div>
                        <div>
                            <h2 className="text-sm font-bold text-slate-800">Bộ Lọc Khảo Sát</h2>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Lựa chọn đợt và môn học để tiến hành đánh giá</p>
                        </div>
                    </div>

                    {currentAssignment && (
                        <div className="text-xs font-semibold text-[#00736E] bg-[#F0FDFA] px-3 py-1 rounded-xl border border-teal-100 self-start sm:self-auto">
                            Đang xem: <strong className="font-extrabold text-[#005854]">{currentAssignment?.subject?.name}</strong> {selectedGrade !== "all" ? `(Khối ${selectedGrade})` : ""}
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                    {/* Kỳ Khảo sát */}
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1.5">
                            <CalendarDays className="w-3.5 h-3.5 text-[#00A19A]"/> Kỳ Khảo sát
                        </label>
                        <div className="relative">
                            <select 
                                value={selectedPeriodId} 
                                onChange={e => {
                                    setSelectedPeriodId(e.target.value);
                                    setSelectedBatchId("");
                                    setSelectedAssignmentId("");
                                    setSelectedGrade("all");
                                    setSelectedSystemCode("all");
                                }}
                                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl pl-3.5 pr-8 py-2.5 text-xs outline-none focus:bg-white focus:border-[#00A19A] focus:ring-3 focus:ring-[#00A19A]/15 font-bold text-slate-700 transition-all cursor-pointer"
                            >
                                <option value="">-- Chọn Kỳ khảo sát --</option>
                                {periods.map(p => (
                                    <option key={p.id} value={p.id}>{p.name}</option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>

                    {/* Đợt khảo sát */}
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5 text-[#00A19A]"/> Đợt khảo sát
                        </label>
                        <div className="relative">
                            <select 
                                disabled={!selectedPeriodId || batches.length === 0}
                                value={selectedBatchId} 
                                onChange={e => {
                                    setSelectedBatchId(e.target.value);
                                    setSelectedAssignmentId("");
                                }}
                                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl pl-3.5 pr-8 py-2.5 text-xs outline-none focus:bg-white focus:border-[#00A19A] focus:ring-3 focus:ring-[#00A19A]/15 font-bold text-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <option value="">-- Chọn Đợt khảo sát --</option>
                                {selectedPeriodId && <option value="all">Tất cả các đợt</option>}
                                {batches.map(b => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>

                    {/* Môn Khảo sát */}
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1.5">
                            <BookOpen className="w-3.5 h-3.5 text-[#00A19A]"/> Môn Khảo sát
                        </label>
                        <div className="relative">
                            <select 
                                disabled={!selectedPeriodId}
                                value={selectedAssignmentId} 
                                onChange={e => setSelectedAssignmentId(e.target.value)}
                                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl pl-3.5 pr-8 py-2.5 text-xs outline-none focus:bg-white focus:border-[#00A19A] focus:ring-3 focus:ring-[#00A19A]/15 font-bold text-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <option value="">-- Chọn Môn khảo sát --</option>
                                {availableAssignments.map(a => (
                                    <option key={a.id} value={a.id}>
                                        {a.subject?.name}
                                    </option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>

                    {/* Khối lớp */}
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1.5">
                            <GraduationCap className="w-3.5 h-3.5 text-[#00A19A]"/> Khối lớp
                        </label>
                        <div className="relative">
                            <select
                                disabled={availableGradeOptions.length === 0}
                                value={selectedGrade}
                                onChange={e => setSelectedGrade(e.target.value)}
                                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl pl-3.5 pr-8 py-2.5 text-xs outline-none focus:bg-white focus:border-[#00A19A] focus:ring-3 focus:ring-[#00A19A]/15 font-bold text-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <option value="all">Tất cả các Khối</option>
                                {uniqueGrades.map(g => (
                                    <option key={g} value={g}>Khối {g}</option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>

                    {/* Hệ đào tạo */}
                    <div>
                        <label className="block text-[10px] font-black text-slate-500 mb-1.5 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#00A19A]"/> Hệ đào tạo
                        </label>
                        <div className="relative">
                            <select
                                disabled={availableGradeOptions.length === 0}
                                value={selectedSystemCode}
                                onChange={e => setSelectedSystemCode(e.target.value)}
                                className="w-full bg-slate-50 hover:bg-slate-100/70 border border-slate-200 rounded-xl pl-3.5 pr-8 py-2.5 text-xs outline-none focus:bg-white focus:border-[#00A19A] focus:ring-3 focus:ring-[#00A19A]/15 font-bold text-slate-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                            >
                                <option value="all">Tất cả các Hệ</option>
                                {uniqueSystems.map(sys => (
                                    <option key={sys} value={sys}>Hệ {sys}</option>
                                ))}
                            </select>
                            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                                <ChevronDown className="w-4 h-4" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* English Components Switcher (if applicable) */}
                {currentAssignment && isEnglishAssignment && relatedEnglishAssignments.length > 0 && (
                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-black text-teal-700 uppercase tracking-wider mr-1">Hạng mục Tiếng Anh:</span>
                        {relatedEnglishAssignments.map(a => (
                            <button 
                                key={a.id}
                                onClick={() => setSelectedAssignmentId(a.id)}
                                className={`px-3 py-1.5 rounded-xl font-bold text-xs transition-all flex items-center gap-1.5 cursor-pointer ${
                                    selectedAssignmentId === a.id 
                                        ? 'bg-[#003B3A] text-white shadow-sm shadow-teal-200' 
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-200/80'
                                }`}
                            >
                                <BookOpen className="w-3.5 h-3.5" />
                                <span>{a.subject?.name}</span>
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* 4. Collapsible Analytics Chart */}
            {stats && stats.total > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden transition-all">
                    <button
                        onClick={() => setIsChartCollapsed(!isChartCollapsed)}
                        className="w-full px-6 py-3.5 flex items-center justify-between text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#00A19A] flex items-center justify-center">
                                <TrendingUp className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-xs font-bold text-slate-800">Biểu Đồ Phân Tích Khảo Sát</h3>
                                <p className="text-[10px] text-slate-400 font-semibold">Thống kê số lượng học sinh theo Khối và Lớp</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-bold text-[#00736E]">
                            <span>{isChartCollapsed ? "Mở rộng biểu đồ" : "Thu gọn"}</span>
                            {isChartCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                        </div>
                    </button>

                    {!isChartCollapsed && (
                        <div className="p-6 border-t border-slate-100 flex flex-col gap-4">
                            <div className="flex bg-slate-100 p-1 rounded-xl self-start">
                                <button
                                    onClick={() => setActiveChartTab("grade")}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${activeChartTab === "grade" ? "bg-white text-[#005854] shadow-xs" : "text-slate-500 hover:text-slate-800"}`}
                                >
                                    Phân bổ theo Khối
                                </button>
                                <button
                                    onClick={() => setActiveChartTab("class")}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${activeChartTab === "class" ? "bg-white text-[#005854] shadow-xs" : "text-slate-500 hover:text-slate-800"}`}
                                >
                                    So sánh giữa các Lớp
                                </button>
                            </div>

                            <div className="h-72 w-full text-xs">
                                {!isMounted ? (
                                    <div className="flex items-center justify-center h-full text-slate-400">Đang tải biểu đồ...</div>
                                ) : activeChartTab === "grade" ? (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart data={gradeChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                                            <XAxis dataKey="grade" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} dy={6} />
                                            <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                                            <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '0.75rem', fontSize: '11px', fontWeight: 'bold' }} />
                                            <Bar dataKey="count" name="Sĩ số khảo sát" fill="#00A19A" radius={[8, 8, 0, 0]} barSize={36} />
                                            <Line type="monotone" dataKey="count" name="Đường xu hướng" stroke="#003B3A" strokeWidth={2.5} dot={{ fill: '#003B3A', strokeWidth: 2, r: 4 }} />
                                        </ComposedChart>
                                    </ResponsiveContainer>
                                ) : (
                                    students.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-1">
                                            <Layers className="w-7 h-7 text-slate-300" />
                                            <span className="text-xs font-medium">Vui lòng chọn môn để xem so sánh lớp</span>
                                        </div>
                                    ) : (
                                        <ResponsiveContainer width="100%" height="100%">
                                            <ComposedChart data={classChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                                <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="#f1f5f9" />
                                                <XAxis dataKey="className" stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} dy={6} />
                                                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                                                <Tooltip contentStyle={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '0.75rem', fontSize: '11px', fontWeight: 'bold' }} />
                                                <Legend verticalAlign="top" height={32} iconType="circle" wrapperStyle={{ fontSize: '11px', fontWeight: 'bold' }} />
                                                <Bar dataKey="total" name="Sĩ số" fill="#00A19A" radius={[6, 6, 0, 0]} barSize={22} />
                                                <Bar dataKey="evaluated" name="Đã đánh giá" fill="#10B981" radius={[6, 6, 0, 0]} barSize={16} />
                                                <Line type="monotone" dataKey="total" name="Đường so sánh" stroke="#003B3A" strokeWidth={2.5} dot={{ fill: '#003B3A', r: 3.5 }} />
                                            </ComposedChart>
                                        </ResponsiveContainer>
                                    )
                                )}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* 5. Main Assessment Table Section */}
            {currentAssignment ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden transition-all">
                    
                    {/* Header Bar */}
                    <div className="px-6 py-4.5 bg-gradient-to-r from-teal-50/40 via-white to-slate-50/50 border-b border-slate-200/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-[#00A19A] text-white flex items-center justify-center shadow-sm">
                                <BookOpen className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                    <h3 className="text-sm md:text-base font-extrabold text-slate-800">
                                        Danh Sách Khảo Sát: <span className="text-[#00736E] font-black">{currentAssignment?.subject?.name}</span>
                                    </h3>
                                    {isLocked ? (
                                        <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-black px-2.5 py-0.5 rounded-lg uppercase tracking-wider flex items-center gap-1">
                                            🔒 Đã khóa điểm
                                        </span>
                                    ) : (
                                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-2.5 py-0.5 rounded-lg uppercase tracking-wider flex items-center gap-1">
                                            🔓 Đang mở nhập điểm
                                        </span>
                                    )}
                                </div>
                                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                                    Hệ đào tạo: <strong className="text-slate-700">{currentAssignment?.educationSystem || (currentAssignment?.isPreschool ? "Mầm non" : "HNS")}</strong> | Khối: <strong className="text-slate-700">{selectedGrade !== "all" ? `Khối ${selectedGrade}` : (availableGradeOptions.length > 0 ? availableGradeOptions.map(o => o.grade).join(", ") : (currentAssignment?.isPreschool && currentAssignment?.grade ? currentAssignment.grade : "Tất cả"))}</strong>
                                </p>
                            </div>
                        </div>
                        
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="text-[11px] font-bold border px-3 py-1.5 rounded-xl shadow-2xs bg-[#F0FDFA] text-[#00736E] border-teal-200">
                                {isPsychSubject ? (gradeVal ? `Mẫu Chuyên Biệt Tâm Lý Khối ${gradeVal}` : `Mẫu Đánh Giá Tâm Lý (6 nhóm - 80đ)`) : 
                                 isChildDevSubject ? "Mẫu Chuẩn Phát Triển 16 Chỉ Số (QĐ 4222)" : 
                                 isThinkingSkillsSubject ? "Mẫu Năng Lực Tư Duy 5 Tiêu Chí" : 
                                 activeGradeConfig ? `Cấu hình Form: ${activeGradeConfig.columnCount} cột điểm ${activeGradeConfig.hasComposite ? `(Tổng hợp: ${activeGradeConfig.compositeColumnName})` : ''}` :
                                 `Cấu hình: ${currentAssignment?.subject?.scoreColumns ?? 1} cột điểm, ${currentAssignment?.subject?.commentColumns ?? 1} cột nhận xét`}
                            </span>

                            {dirtyStudentIds.size > 0 && !isLocked && (
                                <button
                                    onClick={handleBulkSave}
                                    disabled={isBulkSaving}
                                    className="bg-gradient-to-r from-[#00A19A] to-[#008B85] hover:from-[#008B85] hover:to-[#00736E] text-white px-4 py-1.5 rounded-xl text-xs font-black shadow-md shadow-teal-900/15 flex items-center gap-2 transition-all active:scale-95 cursor-pointer"
                                >
                                    {isBulkSaving ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                            <span>Đang lưu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Save className="w-3.5 h-3.5" />
                                            <span>Lưu tất cả ({dirtyStudentIds.size})</span>
                                        </>
                                    )}
                                </button>
                            )}

                            {!isChildDevSubject && (
                                <button
                                    type="button"
                                    disabled={isConfirmingB4}
                                    onClick={async () => {
                                        if (!currentAssignment || isConfirmingB4) return;
                                        setIsConfirmingB4(true);
                                        try {
                                            const evaluatedStudents = students.filter((st: any) => {
                                                return isStudentSaved(st) || 
                                                    (st.scores && st.scores.length > 0) || 
                                                    (st.scoreVals && st.scoreVals.some((v: any) => v !== "" && v !== null && v !== undefined)) ||
                                                    Boolean(st.orientationRecord?.psychologyData) ||
                                                    Boolean(st.orientationRecord?.id);
                                            });
                                            if (evaluatedStudents.length === 0) {
                                                notify("Vui lòng nhập điểm/nhận xét cho ít nhất 1 học sinh trước khi xác nhận hoàn thành đánh giá.");
                                                return;
                                            }
                                            const res = await fetch("/api/admin/entrance-progress", {
                                                method: "POST",
                                                headers: { "Content-Type": "application/json" },
                                                body: JSON.stringify({
                                                    action: "CONFIRM",
                                                    targetScope: "STUDENT",
                                                    studentIds: evaluatedStudents.map((st: any) => st.id),
                                                    assignmentId: currentAssignment.id,
                                                    periodId: selectedPeriodId || currentAssignment.periodId,
                                                    batchId: currentAssignment.batchId || null,
                                                    isPreschool: Boolean(currentAssignment?.isPreschool || currentAssignment?.subjectId === "preschool" || currentAssignment?.subjectId === "preschool-probation"),
                                                    stageNumber: 4,
                                                    status: "COMPLETED",
                                                    note: `GV xác nhận hoàn thành đánh giá môn ${currentAssignment?.subject?.name || ""}`,
                                                }),
                                            });
                                            const data = await res.json();
                                            if (res.ok && data.success) {
                                                setB4ConfirmedByAssignment((prev) => ({
                                                    ...prev,
                                                    [currentAssignment.id]: {
                                                        count: evaluatedStudents.length,
                                                        at: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                                                    }
                                                }));
                                                notify(`Đã xác nhận hoàn thành đánh giá (Bước 4) và tự động gán chữ ký điện tử cho ${evaluatedStudents.length} học sinh! Tiến độ nhiệm vụ đã được đồng bộ lên Trung tâm Điều hành.`);
                                                fetchStudents();
                                            } else {
                                                notify(data.error || "Không thể xác nhận hoàn thành đánh giá.");
                                            }
                                        } catch (e: any) {
                                            console.error("Lỗi khi xác nhận hoàn thành đánh giá:", e);
                                            notify("Lỗi khi xác nhận hoàn thành đánh giá: " + (e?.message || "Lỗi kết nối"));
                                        } finally {
                                            setIsConfirmingB4(false);
                                        }
                                    }}
                                    className="text-xs font-bold border border-emerald-600 px-3.5 py-1.5 rounded-xl shadow-2xs bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60 transition-all flex items-center gap-1.5 cursor-pointer"
                                >
                                    <CheckCircle2 className="w-4 h-4 text-white" />
                                    <span>{isConfirmingB4 ? "Đang xác nhận B4..." : "Xác nhận hoàn thành đánh giá (B4)"}</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setIsExportDrawerOpen(true)}
                                className="text-xs font-bold border border-slate-700 px-3.5 py-1.5 rounded-xl shadow-2xs bg-[#003B3A] text-white hover:bg-[#005854] transition-all flex items-center gap-1.5 cursor-pointer"
                                aria-label="Mở báo cáo chuẩn hóa Bộ GD&ĐT và Cambridge"
                            >
                                <FileSpreadsheet className="w-4 h-4 text-[#5EEAD4]" />
                                <span>Xuất Báo Cáo Chuẩn</span>
                            </button>
                        </div>
                    </div>

                    {/* Deadline Ribbon */}
                    {currentAssignment?.batch?.endDate && (
                        <div className="px-6 pt-3">
                            <DeadlineCountdownBanner
                                deadlineDate={currentAssignment.batch.endDate}
                                batchName={currentAssignment.batch.name || "Đợt khảo sát"}
                                pendingCount={totalPendingStudents}
                                totalCount={totalClassStudents}
                                isPendingFiltered={evaluationTab === "pending"}
                                onToggleFilterPending={() => {
                                    setEvaluationTab(evaluationTab === "pending" ? "evaluated" : "pending");
                                    setCurrentPage(1);
                                }}
                            />
                        </div>
                    )}

                    {/* B4 Completion Reminder Banner — nhắc GV bấm Xác nhận hoàn thành đánh giá (B4) sau khi đã điền phiếu/kết quả */}
                    {!isChildDevSubject && currentAssignment && (() => {
                        const eligibleB4Students = students.filter((st: any) =>
                            isStudentSaved(st) ||
                            (st.scores && st.scores.length > 0) ||
                            (st.scoreVals && st.scoreVals.some((v: any) => v !== "" && v !== null && v !== undefined)) ||
                            Boolean(st.orientationRecord?.psychologyData) ||
                            Boolean(st.orientationRecord?.id)
                        );
                        const eligibleCount = eligibleB4Students.length;
                        if (eligibleCount === 0) return null;

                        const b4DoneInfo = b4ConfirmedByAssignment[currentAssignment.id];
                        const isFullyEvaluated = totalClassStudents > 0 && eligibleCount >= totalClassStudents;

                        const triggerB4Confirm = async () => {
                            if (isConfirmingB4) return;
                            setIsConfirmingB4(true);
                            try {
                                const res = await fetch("/api/admin/entrance-progress", {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify({
                                        action: "CONFIRM",
                                        targetScope: "STUDENT",
                                        studentIds: eligibleB4Students.map((st: any) => st.id),
                                        assignmentId: currentAssignment.id,
                                        periodId: selectedPeriodId || currentAssignment.periodId,
                                        batchId: currentAssignment.batchId || null,
                                        isPreschool: Boolean(currentAssignment?.isPreschool || currentAssignment?.subjectId === "preschool" || currentAssignment?.subjectId === "preschool-probation"),
                                        stageNumber: 4,
                                        status: "COMPLETED",
                                        note: `GV xác nhận hoàn thành đánh giá môn ${currentAssignment?.subject?.name || ""}`,
                                    }),
                                });
                                const data = await res.json();
                                if (res.ok && data.success) {
                                    setB4ConfirmedByAssignment((prev) => ({
                                        ...prev,
                                        [currentAssignment.id]: {
                                            count: eligibleB4Students.length,
                                            at: new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })
                                        }
                                    }));
                                    notify(`Đã xác nhận hoàn thành đánh giá (Bước 4) và tự động gán chữ ký điện tử cho ${eligibleB4Students.length} học sinh! Tiến độ nhiệm vụ đã được đồng bộ lên Trung tâm Điều hành.`);
                                    fetchStudents();
                                } else {
                                    notify(data.error || "Không thể xác nhận hoàn thành đánh giá.");
                                }
                            } catch (e: any) {
                                console.error("Lỗi khi xác nhận hoàn thành đánh giá:", e);
                                notify("Lỗi khi xác nhận hoàn thành đánh giá: " + (e?.message || "Lỗi kết nối"));
                            } finally {
                                setIsConfirmingB4(false);
                            }
                        };

                        if (b4DoneInfo && b4DoneInfo.count >= eligibleCount) {
                            return (
                                <div className="px-6 pt-3">
                                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 tabular-nums">
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                                <CheckCircle2 className="w-4 h-4" />
                                            </div>
                                            <div className="text-xs text-emerald-950 font-semibold">
                                                Đã xác nhận hoàn thành đánh giá (B4) cho <strong className="font-extrabold">{b4DoneInfo.count} HS</strong> lúc {b4DoneInfo.at}.
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            disabled={isConfirmingB4}
                                            onClick={triggerB4Confirm}
                                            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-bold bg-white text-emerald-700 hover:bg-emerald-100 border border-emerald-300 transition-colors cursor-pointer self-start sm:self-auto"
                                        >
                                            <span>Xác nhận lại (B4)</span>
                                        </button>
                                    </div>
                                </div>
                            );
                        }

                        return (
                            <div className="px-6 pt-3">
                                <div
                                    className={`rounded-2xl border-2 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs tabular-nums ${
                                        isFullyEvaluated
                                            ? "bg-emerald-50/90 border-emerald-400"
                                            : "bg-amber-50/90 border-amber-300"
                                    }`}
                                >
                                    <div className="flex items-start sm:items-center gap-3">
                                        <div
                                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-2xs ${
                                                isFullyEvaluated
                                                    ? "bg-emerald-600 text-white"
                                                    : "bg-[#D97706] text-white"
                                            }`}
                                        >
                                            <CheckCircle2 className="w-5 h-5" />
                                        </div>
                                        <div>
                                            <div
                                                className={`text-xs font-extrabold ${
                                                    isFullyEvaluated ? "text-emerald-950" : "text-amber-950"
                                                }`}
                                            >
                                                {isFullyEvaluated
                                                    ? `Đã điền xong phiếu / kết quả cho ${eligibleCount}/${totalClassStudents} học sinh — Vui lòng bấm Xác nhận hoàn thành đánh giá (B4)!`
                                                    : `Đã điền phiếu / kết quả cho ${eligibleCount}/${totalClassStudents} học sinh — Nhớ bấm Xác nhận hoàn thành đánh giá (B4) sau khi nhập xong!`}
                                            </div>
                                            <p
                                                className={`text-[11px] mt-0.5 font-medium ${
                                                    isFullyEvaluated ? "text-emerald-800" : "text-amber-800"
                                                }`}
                                            >
                                                Bấm nút bên cạnh để hoàn tất Bước 4, tự động gán chữ ký điện tử và đồng bộ tiến độ lên Trung tâm Điều hành.
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={isConfirmingB4}
                                        onClick={triggerB4Confirm}
                                        className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-white shadow-sm transition-all cursor-pointer shrink-0 disabled:opacity-60 ${
                                            isFullyEvaluated
                                                ? "bg-emerald-600 hover:bg-emerald-700"
                                                : "bg-[#D97706] hover:bg-[#B45309]"
                                        }`}
                                    >
                                        <CheckCircle2 className="w-4 h-4" />
                                        <span>
                                            {isConfirmingB4
                                                ? "Đang xác nhận B4..."
                                                : `Xác nhận hoàn thành đánh giá (B4) (${eligibleCount} HS)`}
                                        </span>
                                    </button>
                                </div>
                            </div>
                        );
                    })()}

                    {/* Toolbar: Tabs & Search Input */}
                    <div className="px-6 py-3.5 bg-slate-50/70 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex bg-slate-200/70 p-1 rounded-xl shadow-inner self-start">
                            <button
                                onClick={() => { setEvaluationTab("pending"); setCurrentPage(1); }}
                                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    evaluationTab === "pending" 
                                        ? "bg-white text-[#00736E] shadow-xs" 
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                <Clock className="w-3.5 h-3.5" />
                                <span>Chờ đánh giá</span>
                                <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                                    evaluationTab === "pending" ? "bg-[#00A19A] text-white" : "bg-slate-300 text-slate-700"
                                }`}>
                                    {totalPendingStudents}
                                </span>
                            </button>
                            <button
                                onClick={() => { setEvaluationTab("evaluated"); setCurrentPage(1); }}
                                className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    evaluationTab === "evaluated" 
                                        ? "bg-white text-emerald-700 shadow-xs" 
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Đã đánh giá</span>
                                <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                                    evaluationTab === "evaluated" ? "bg-emerald-600 text-white" : "bg-slate-300 text-slate-700"
                                }`}>
                                    {totalEvaluatedStudents}
                                </span>
                            </button>
                            <button
                                onClick={() => { setEvaluationTab("all"); setCurrentPage(1); }}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                    evaluationTab === "all" 
                                        ? "bg-white text-slate-800 shadow-xs" 
                                        : "text-slate-600 hover:text-slate-900"
                                }`}
                            >
                                <span>Tất cả ({totalClassStudents})</span>
                            </button>
                        </div>

                        {/* Progress Pill + Pending-Only Filter + Search Input & GVCN Handover Inbox */}
                        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto tabular-nums">
                            {totalClassStudents > 0 && (
                                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-semibold text-slate-700">
                                    <span className="text-[#003B3A]">
                                        Đã chấm <strong className="text-[#00736E]">{totalEvaluatedStudents}/{totalClassStudents}</strong>
                                    </span>
                                    <div className="w-12 h-1.5 rounded-full bg-slate-200 overflow-hidden">
                                        <div
                                            className="h-full bg-[#00A19A] rounded-full transition-all duration-300"
                                            style={{ width: `${completionPercentage}%` }}
                                        />
                                    </div>
                                    <span className="text-[#00736E] font-bold">{completionPercentage}%</span>
                                </div>
                            )}
                            {totalClassStudents > 0 && (
                                <button
                                    type="button"
                                    onClick={() => { setOnlyPendingFilter(prev => !prev); setCurrentPage(1); }}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                        onlyPendingFilter
                                            ? "bg-amber-600 text-white border-amber-600 shadow-2xs"
                                            : "bg-white text-slate-700 border-[#E2E8F0] hover:border-amber-400 hover:bg-amber-50/60"
                                    }`}
                                    title="Lọc nhanh chỉ hiển thị học sinh chưa hoàn thành chấm điểm"
                                >
                                    <span>Chỉ hiện chưa chấm ({totalPendingStudents})</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsGvcnHandoverOpen(true)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F0FDFA] text-[#003B3A] border border-[#E2E8F0] hover:border-[#00A19A] text-xs font-semibold transition-colors cursor-pointer"
                                title="Xem các phiếu phỏng vấn định hướng đã bàn giao cho GVCN"
                            >
                                <HeartHandshake className="w-3.5 h-3.5 text-[#008B85]" />
                                <span>Bàn giao định hướng (GVCN)</span>
                            </button>
                            <div className="relative flex-1 sm:w-72">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => { setSearchQuery(e.target.value); setCurrentPage(1); }}
                                    placeholder="Tìm theo tên hoặc mã HS..."
                                    className="w-full pl-8.5 pr-8 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 text-slate-800 placeholder-slate-400 shadow-2xs"
                                />
                                {searchQuery && (
                                    <button 
                                        onClick={() => { setSearchQuery(""); setCurrentPage(1); }}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {isLocked ? (
                        <div className="p-10 flex flex-col items-center justify-center text-center gap-4 bg-slate-50/50">
                            <div className="w-14 h-14 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center shadow-inner">
                                <ShieldAlert className="w-7 h-7" />
                            </div>
                            <div className="max-w-md">
                                <h3 className="text-sm font-black text-rose-800 uppercase tracking-wide">
                                    Đợt khảo sát đã bị khóa điểm
                                </h3>
                                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                                    Đợt khảo sát này đã chuyển sang trạng thái kết thúc. Để điều chỉnh hoặc nhập bổ sung, thầy/cô vui lòng gửi yêu cầu mở khóa đến Người phụ trách: <strong>{currentAssignment?.period?.assignedUser?.fullName || "Ban Khảo Thí"}</strong>.
                                </p>
                            </div>
                            {currentAssignment?.unlockRequestStatus === "REJECTED" && (
                                <div className="bg-rose-50 text-rose-700 text-xs px-4 py-2 rounded-xl font-bold border border-rose-200">
                                    ❌ Yêu cầu mở khóa của thầy/cô đã bị từ chối.
                                </div>
                            )}
                            {currentAssignment?.unlockRequestStatus === "PENDING" ? (
                                <div className="text-amber-700 text-xs font-black inline-flex items-center gap-2 bg-amber-50 px-4 py-2 rounded-xl border border-amber-200">
                                    <div className="w-3.5 h-3.5 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
                                    Yêu cầu mở khóa đang chờ duyệt...
                                </div>
                            ) : (
                                <button 
                                    onClick={() => setIsUnlockRequestOpen(true)} 
                                    className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2 rounded-xl transition-all shadow-md shadow-rose-600/20 active:scale-95 text-xs cursor-pointer"
                                >
                                    Gửi yêu cầu cấp quyền nhập điểm
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* Table Container */}
                            <div className="overflow-x-auto custom-scrollbar" style={{ maxWidth: "100%", width: "100%" }}>
                                <table className="w-full text-xs text-left border-collapse min-w-max">
                                    {/* Table Head: Solid Opaque Background to Prevent Text Bleed */}
                                    <thead className="bg-[#003B3A] text-white border-b border-[#003B3A]">
                                        <tr className="border-b bg-[#F0FDFA] text-[11px] font-semibold">
                                            {/* STT: Sticky Left with Solid Background */}
                                            <th className="px-3 py-3 w-14 min-w-[56px] text-center font-bold text-[#005854] bg-[#F0FDFA] text-xs md:sticky md:left-0 z-20 shadow-[2px_0_6px_rgba(0,0,0,0.03)]">
                                                STT
                                            </th>
                                            <th className="px-3 py-3 w-28 min-w-[110px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center whitespace-nowrap">
                                                Mã HS KS
                                            </th>
                                            <th className="px-3 py-3 min-w-[170px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-left whitespace-nowrap">
                                                Họ và Tên
                                            </th>
                                            <th className="px-3 py-3 w-16 min-w-[64px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center whitespace-nowrap">
                                                Khối
                                            </th>
                                            <th className="px-3 py-3 w-20 min-w-[72px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center whitespace-nowrap">
                                                Giới tính
                                            </th>
                                            <th className="px-3 py-3 w-28 min-w-[100px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center whitespace-nowrap">
                                                Ngày sinh
                                            </th>
                                            <th className="px-3 py-3 w-24 min-w-[90px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center whitespace-nowrap">
                                                Hệ KS
                                            </th>

                                            {/* Form Column */}
                                            <th className="px-4 py-3 min-w-[260px] font-bold text-[#005854] bg-[#F0FDFA] text-xs text-center">
                                                {isOrientationSubject ? "Phiếu phỏng vấn định hướng (BM.KTĐBCL.31–42)" : isPreschoolProbationSubject ? "Form ĐG Học thử" : (isPsychSubject || isChildDevSubject || isThinkingSkillsSubject || isPreschoolSubject ? "Form khảo sát" : (hideComments ? "Chi tiết điểm" : "Chi tiết điểm & nhận xét"))}
                                            </th>

                                            {/* Specialized Columns */}
                                            {(isChildDevSubject || isThinkingSkillsSubject) && (
                                                <th className="px-4 py-3 font-bold text-[#005854] bg-[#F0FDFA] text-xs text-left min-w-[240px]">
                                                    Nhận xét chung
                                                </th>
                                            )}

                                            {isPsychSubject && (
                                                <>
                                                    <th className="px-4 py-3 font-bold text-[#005854] bg-[#F0FDFA] text-xs text-left min-w-[200px]">
                                                        Kết luận sơ bộ
                                                    </th>
                                                    <th className="px-4 py-3 font-bold text-[#005854] bg-[#F0FDFA] text-xs text-left min-w-[200px]">
                                                        Khuyến nghị (Nếu có)
                                                    </th>
                                                </>
                                            )}

                                            {/* Sticky Right: Action/Status with Solid Background and Left Shadow Barrier */}
                                            {!isChildDevSubject && (
                                                <th className="px-4 py-3 w-36 min-w-[140px] text-center font-bold text-[#005854] bg-[#F0FDFA] text-xs md:sticky md:right-0 z-20 shadow-[-4px_0_8px_rgba(0,0,0,0.06)]">
                                                    Trạng Thái & Lưu
                                                </th>
                                            )}
                                        </tr>
                                    </thead>

                                    <tbody className="divide-y divide-[#E2E8F0]">
                                        {paginatedStudents.map((st, idx) => {
                                            const serialNumber = (safeCurrentPage - 1) * 10 + idx + 1;
                                            const isSaved = isStudentSaved(st);
                                            const isDirty = dirtyStudentIds.has(st.id);
                                            const isHighlighted = highlightedStudentCode === st.studentCode || (urlStudentId && st.id === urlStudentId);

                                            return (
                                                <tr 
                                                    key={st.id} 
                                                    id={`student-row-${st.studentCode || st.id}`}
                                                    className={`transition-all duration-300 group ${isHighlighted ? "bg-amber-100/70 ring-2 ring-amber-500 shadow-md" : "hover:bg-teal-50/25"}`}
                                                >
                                                    {/* Sticky Left: STT */}
                                                    <td className="px-3 py-3 text-center text-slate-600 bg-white md:sticky md:left-0 z-10 font-bold text-xs border-b border-slate-100 shadow-[2px_0_6px_rgba(0,0,0,0.03)] group-hover:bg-[#F0FDFA]/70 transition-colors">
                                                        {serialNumber}
                                                    </td>

                                                    {/* Mã HS KS */}
                                                    <td className="px-3 py-3 text-center border-b border-slate-100">
                                                        <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md text-[11px] border border-slate-200/60">
                                                            {st.studentCode}
                                                        </span>
                                                    </td>

                                                    {/* Họ và Tên */}
                                                    <td className="px-3 py-3 text-left border-b border-slate-100">
                                                        <div className="font-bold text-slate-800 text-xs whitespace-nowrap">
                                                            {st.fullName}
                                                        </div>
                                                        {st.className && (
                                                            <div className="text-[10px] text-slate-400 font-medium">{st.className}</div>
                                                        )}
                                                    </td>

                                                    {/* Khối */}
                                                    <td className="px-3 py-3 text-center border-b border-slate-100">
                                                        <span className="text-xs font-bold text-slate-600 whitespace-nowrap">
                                                            {st.grade || "—"}
                                                        </span>
                                                    </td>

                                                    {/* Giới tính */}
                                                    <td className="px-3 py-3 text-center border-b border-slate-100">
                                                        <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
                                                            {st.gender === "M" || st.gender === "Nam" ? "Nam" : st.gender === "F" || st.gender === "Nữ" ? "Nữ" : st.gender || "—"}
                                                        </span>
                                                    </td>

                                                    {/* Ngày sinh */}
                                                    <td className="px-3 py-3 text-center border-b border-slate-100">
                                                        <span className="text-xs text-slate-500 whitespace-nowrap">
                                                            {st.dateOfBirth ? new Date(st.dateOfBirth).toLocaleDateString("vi-VN") : "—"}
                                                        </span>
                                                    </td>

                                                    {/* Hệ Khảo sát */}
                                                    <td className="px-3 py-3 text-center border-b border-slate-100">
                                                        <span className="text-[11px] font-bold text-amber-800 whitespace-nowrap uppercase bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md">
                                                            {st.surveyFormType || "HNS"}
                                                        </span>
                                                    </td>

                                                    {/* Form / Điểm & Nhận xét */}
                                                    <td className="px-4 py-3 border-b border-slate-100">
                                                        {isPreschoolSubject ? (
                                                            <div className="flex flex-col items-center justify-center gap-1.5">
                                                                <button 
                                                                    onClick={() => { setActivePreschoolStudent(st); setIsPreschoolModalOpen(true); }}
                                                                    className={`px-4 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow-2xs cursor-pointer ${
                                                                        st.scoredCount > 0 
                                                                            ? "bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200" 
                                                                            : "bg-pink-50 hover:bg-pink-600 text-pink-700 hover:text-white border border-pink-200"
                                                                    }`}
                                                                >
                                                                    <BookOpen className="w-3.5 h-3.5" /> 
                                                                    <span>{st.scoredCount > 0 ? "Xem lại Đánh giá" : "Mở Form Đánh giá"}</span>
                                                                </button>
                                                                {st.scoredCount > 0 ? (
                                                                    <span className="text-[10px] font-black text-pink-600 uppercase tracking-wider">
                                                                        Tiến độ: {st.scoredCount}/{st.totalCriteria || 15} tiêu chí
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-[10px] text-slate-400 font-medium">Chưa đánh giá</span>
                                                                )}
                                                            </div>
                                                        ) : isThinkingSkillsSubject ? (
                                                            <div className="flex flex-col items-center justify-center gap-1.5">
                                                                <button 
                                                                    onClick={() => { setActiveThinkingSkillsStudent(st); setIsThinkingSkillsModalOpen(true); }}
                                                                    className={`px-4 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition-all active:scale-95 shadow-2xs cursor-pointer ${
                                                                        st.scoreVals?.length >= 1
                                                                            ? "bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200"
                                                                            : "bg-teal-50 hover:bg-[#00A19A] text-[#00736E] hover:text-white border border-teal-200"
                                                                    }`}
                                                                >
                                                                    <BookOpen className="w-3.5 h-3.5" /> 
                                                                    <span>{st.scoreVals?.length >= 1 ? "Xem lại Đánh giá" : "Mở Form Đánh giá"}</span>
                                                                </button>
                                                                {st.scoreVals?.length >= 1 ? (
                                                                    <div className="flex flex-col items-center gap-0.5">
                                                                        <div className="text-[10px] text-slate-600 flex gap-1 flex-wrap justify-center font-bold">
                                                                            <span className="text-emerald-700">Logic: {st.scoreVals[0] || "-"}</span>
                                                                            <span className="text-slate-300">|</span>
                                                                            <span className="text-teal-700">L.Tưởng: {st.scoreVals[1] || "-"}</span>
                                                                            <span className="text-slate-300">|</span>
                                                                            <span className="text-rose-600">P.Biện: {st.scoreVals[2] || "-"}</span>
                                                                        </div>
                                                                        <span className="text-[10px] font-bold text-sky-700">HT Thử thách: {st.scoreVals[4] || "0"}%</span>
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-[10px] text-slate-400 font-medium">Chưa đánh giá</span>
                                                                )}
                                                            </div>
                                                        ) : isChildDevSubject ? (
                                                            (() => {
                                                                const tciRec = st.tciRecord;
                                                                const countEval = tciRec ? Number(tciRec.countEvaluated || 0) : (st.scoreVals?.filter((v: string) => v && v !== "").length || 0);
                                                                const countDat = tciRec ? Number(tciRec.countDat || 0) : (st.scoreVals?.filter((v: string) => v === "3" || v === "Đạt").length || 0);
                                                                const countKDat = tciRec ? Number(tciRec.countKhongDat || 0) : (st.scoreVals?.filter((v: string) => v === "2" || v === "Không đạt").length || 0);
                                                                const countKLam = tciRec ? Number(tciRec.countKhongLam || 0) : (st.scoreVals?.filter((v: string) => v === "1" || v === "Không làm").length || 0);
                                                                const countChua = Math.max(0, 16 - countEval);
                                                                const isSignedTci = tciRec?.signatureStatus === "SIGNED";
                                                                const isPendingResign = tciRec?.signatureStatus === "PENDING_RESIGN";
                                                                const actionLabel = isSignedTci
                                                                    ? "Xem phiếu"
                                                                    : countEval > 0
                                                                      ? "Tiếp tục"
                                                                      : "Đánh giá";

                                                                return (
                                                                    <div className="flex flex-col items-center justify-center gap-1.5 tabular-nums">
                                                                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                                                                            <button 
                                                                                type="button"
                                                                                onClick={() => { setActiveChildDevStudent(st); setIsChildDevModalOpen(true); }}
                                                                                className={`px-3.5 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                                                                                    isSignedTci
                                                                                        ? "bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white border border-emerald-200"
                                                                                        : countEval > 0
                                                                                          ? "bg-amber-50 hover:bg-amber-600 text-amber-800 hover:text-white border border-amber-300"
                                                                                          : "bg-[#003B3A] hover:bg-[#005250] text-white"
                                                                                }`}
                                                                            >
                                                                                <BookOpen className="w-3.5 h-3.5" /> 
                                                                                <span>{actionLabel}</span>
                                                                            </button>
                                                                            {countEval > 0 && (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        const pId = currentAssignment?.periodId || st.periodId || "ALL";
                                                                                        window.open(`/api/tci/pdf?studentId=${encodeURIComponent(st.id)}&periodId=${encodeURIComponent(pId)}&format=pdf&disposition=attachment`, "_blank");
                                                                                    }}
                                                                                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                                                                                    title="Tải PDF phiếu đánh giá TCI"
                                                                                >
                                                                                    <Printer className="w-3.5 h-3.5 text-[#00736E]" />
                                                                                    <span>Tải PDF</span>
                                                                                </button>
                                                                            )}
                                                                        </div>

                                                                        <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
                                                                            <span className="font-bold text-[#003B3A]">
                                                                                Tiến độ: {countEval}/16
                                                                            </span>
                                                                            <span className="text-slate-300">•</span>
                                                                            {isSignedTci ? (
                                                                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                                                                                    Đã ký
                                                                                </span>
                                                                            ) : isPendingResign ? (
                                                                                <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 font-semibold">
                                                                                    Cần ký lại (v{tciRec?.resultVersion || 2})
                                                                                </span>
                                                                            ) : (
                                                                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                                                                                    Chưa ký
                                                                                </span>
                                                                            )}
                                                                        </div>

                                                                        {countEval > 0 && (
                                                                            <div className="text-[10px] text-slate-600 flex flex-wrap justify-center gap-1.5 font-semibold">
                                                                                <span className="text-emerald-700">Đạt: {countDat}/16</span>
                                                                                <span className="text-slate-300">|</span>
                                                                                <span className="text-rose-600">K.Đạt: {countKDat}/16</span>
                                                                                <span className="text-slate-300">|</span>
                                                                                <span className="text-slate-600">K.Làm: {countKLam}/16</span>
                                                                                {countChua > 0 && (
                                                                                    <>
                                                                                        <span className="text-slate-300">|</span>
                                                                                        <span className="text-amber-700">Chưa ĐG: {countChua}/16</span>
                                                                                    </>
                                                                                )}
                                                                            </div>
                                                                        )}
                                                                        {tciRec?.updatedAt && (
                                                                            <div className="text-[10px] text-slate-400">
                                                                                Cập nhật: {new Date(tciRec.updatedAt).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()
                                                        ) : isOrientationSubject ? (
                                                            (() => {
                                                                const gradeNum = normalizeK12GradeNumber(st.grade) || "1";
                                                                const bmCode = st.pvdhRecord?.templateCode || getDefaultPvdhCodeForGrade(st.grade) || "BM.KTĐBCL.31";
                                                                const bmVer = st.pvdhRecord?.templateVersionCode || `v${st.pvdhRecord?.versionNumber || "1.0"}`;
                                                                const bmSum = parseTeacherSummary(st.pvdhRecord?.teacherSummaryJson);
                                                                const sheetOpt = BM_SHEET_STATUS_OPTIONS.find((o) => o.code === bmSum.sheetStatus);
                                                                const hasLegacyContent = Boolean(
                                                                    st.orientationRecord?.interviewerName ||
                                                                    st.orientationRecord?.interviewData ||
                                                                    st.orientationRecord?.parentInterviewData ||
                                                                    st.orientationRecord?.studentStrengths ||
                                                                    st.orientationRecord?.admissionConsultantNote
                                                                );
                                                                const secBadge = (label: string, status?: string) => {
                                                                    const done = status === "COMPLETED";
                                                                    const draft = status === "IN_PROGRESS" || status === "DRAFT" || Boolean(st.pvdhRecord?.id && status !== "NOT_STARTED");
                                                                    return (
                                                                        <span
                                                                            key={label}
                                                                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums ${
                                                                                done
                                                                                    ? "bg-emerald-50 text-[#059669] border-emerald-200"
                                                                                    : draft
                                                                                      ? "bg-[#F0FDFA] text-[#00736E] border-[#CCFBF1]"
                                                                                      : "bg-slate-50 text-slate-500 border-slate-200"
                                                                            }`}
                                                                        >
                                                                            {done ? "✓ " : ""}{label}
                                                                        </span>
                                                                    );
                                                                };

                                                                return (
                                                                    <div className="flex flex-col items-center justify-center gap-1.5 py-1 tabular-nums">
                                                                        <div className="flex flex-wrap items-center justify-center gap-1">
                                                                            <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-[#5EEAD4] text-[10px] font-bold">
                                                                                {bmCode}
                                                                            </span>
                                                                            <span className="px-2 py-0.5 rounded-md bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] text-[10px] font-semibold">
                                                                                Dành cho khối {gradeNum} • {bmVer}
                                                                            </span>
                                                                            {sheetOpt && (
                                                                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                                                                                    sheetOpt.code === "HOAN_THANH"
                                                                                        ? "bg-emerald-50 text-[#059669] border-emerald-200"
                                                                                        : sheetOpt.code === "CAN_BO_SUNG_THONG_TIN"
                                                                                          ? "bg-amber-50 text-[#D97706] border-amber-200"
                                                                                          : "bg-rose-50 text-[#E11D48] border-rose-200"
                                                                                }`}>
                                                                                    {sheetOpt.label}
                                                                                </span>
                                                                            )}
                                                                            {bmSum.psychInterviewRequested && (
                                                                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-[#D97706] border border-amber-200 text-[10px] font-semibold">
                                                                                    Đề nghị phỏng vấn tâm lí
                                                                                </span>
                                                                            )}
                                                                        </div>

                                                                        <div className="flex flex-wrap items-center justify-center gap-1.5">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setPvdhInitialSection("FULL_FORM");
                                                                                    setPvdhTargetStudent(st);
                                                                                }}
                                                                                className="bg-[#003B3A] hover:bg-[#005250] text-white font-bold py-1.5 px-3 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95 text-xs cursor-pointer"
                                                                            >
                                                                                <HeartHandshake className="w-3.5 h-3.5 text-[#5EEAD4]" />
                                                                                <span>
                                                                                    {st.pvdhRecord?.isLocked
                                                                                        ? `Xem phiếu ${bmCode}`
                                                                                        : st.pvdhRecord?.id
                                                                                          ? `Tiếp tục ${bmCode}`
                                                                                          : `Nhập phiếu ${bmCode}`}
                                                                                </span>
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setPvdhInitialSection("PREVIEW");
                                                                                    setPvdhTargetStudent(st);
                                                                                }}
                                                                                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F0FDFA] text-[#00736E] font-semibold text-xs flex items-center gap-1 cursor-pointer"
                                                                                title={`Xem trước bản in A4 (${bmCode})`}
                                                                            >
                                                                                <Printer className="w-3.5 h-3.5" />
                                                                                <span>Xem trước A4</span>
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    const pId = st.periodId || currentAssignment?.periodId || "";
                                                                                    window.open(`/api/pvdh/pdf?studentId=${encodeURIComponent(st.id)}&periodId=${encodeURIComponent(pId)}&format=pdf&disposition=attachment`, "_blank");
                                                                                }}
                                                                                className="px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                                                                                title={`Tải PDF phiếu ${bmCode}`}
                                                                            >
                                                                                <span>Tải PDF</span>
                                                                            </button>
                                                                        </div>

                                                                        {st.pvdhRecord?.id && (
                                                                            <div className="flex flex-wrap items-center justify-center gap-1">
                                                                                {secBadge("Mục A (HS)", st.pvdhRecord.studentSectionStatus)}
                                                                                {secBadge("Mục B–C (PH)", st.pvdhRecord.parentSectionStatus)}
                                                                                {secBadge("Mục D (GV)", st.pvdhRecord.orientationSectionStatus)}
                                                                            </div>
                                                                        )}

                                                                        {hasLegacyContent && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => setOrientationTargetStudent(st)}
                                                                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#00736E] hover:underline cursor-pointer"
                                                                            >
                                                                                <span>Xem dữ liệu định hướng cũ</span>
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()
                                                        ) : isPsychSubject ? (
                                                            // Specialized Psychology Display
                                                            <div className="flex flex-col items-center justify-center gap-1.5 py-1">
                                                                {st.scoreVals?.length >= 7 ? (
                                                                    <div className="flex flex-col items-center gap-1">
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="font-extrabold text-xs text-[#005854] bg-teal-50 px-2.5 py-0.5 rounded-lg border border-teal-200 shadow-2xs">
                                                                                {st.scoreVals[6] || st.scoreVals[20] || '0'} <span className="text-[9px] text-teal-600 font-bold uppercase">Điểm</span>
                                                                            </span>
                                                                            {(() => {
                                                                                const score = parseFloat(st.scoreVals[6] || st.scoreVals[20] || '0');
                                                                                let level = "Bình thường"; 
                                                                                let badgeColor = "text-emerald-700 bg-emerald-50 border-emerald-200";
                                                                                if (score <= 15) { level = "Bình thường"; badgeColor = "text-emerald-700 bg-emerald-50 border-emerald-200"; }
                                                                                else if (score <= 31) { level = "Dấu hiệu nhẹ"; badgeColor = "text-blue-700 bg-blue-50 border-blue-200"; }
                                                                                else if (score <= 47) { level = "Dấu hiệu vừa"; badgeColor = "text-amber-800 bg-amber-50 border-amber-200"; }
                                                                                else if (score <= 63) { level = "Nguy cơ cao"; badgeColor = "text-amber-800 bg-amber-50 border-amber-200"; }
                                                                                else { level = "Nguy cơ rất cao"; badgeColor = "text-rose-700 bg-rose-50 border-rose-200"; }
                                                                                return (
                                                                                    <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${badgeColor}`}>
                                                                                        {level}
                                                                                    </span>
                                                                                );
                                                                            })()}
                                                                        </div>
                                                                        <button 
                                                                            onClick={() => { setActivePsychStudent(st); setIsPsychModalOpen(true); }}
                                                                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00736E] hover:text-[#005854] hover:underline cursor-pointer"
                                                                        >
                                                                            <BookOpen className="w-3 h-3" />
                                                                            <span>Xem lại & Sửa Form (Khối {st.grade || "5"})</span>
                                                                        </button>
                                                                    </div>
                                                                ) : (
                                                                    <div className="flex flex-col items-center gap-1">
                                                                        <button 
                                                                            onClick={() => { setActivePsychStudent(st); setIsPsychModalOpen(true); }}
                                                                            className="bg-gradient-to-r from-[#00A19A] to-[#008B85] hover:from-[#008B85] hover:to-[#00736E] text-white font-bold py-1.5 px-4 rounded-xl shadow-xs flex items-center gap-1.5 transition-all active:scale-95 text-xs cursor-pointer"
                                                                        >
                                                                            <BookOpen className="w-3.5 h-3.5" /> 
                                                                            <span>Mở Form Khối {st.grade || "5"}</span>
                                                                        </button>
                                                                        <span className="text-[10px] text-amber-700 font-semibold flex items-center gap-1">
                                                                            <Clock className="w-3 h-3" /> Chưa làm bài
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        ) : (
                                                            // General Subjects: Dynamic Inputs based on activeGradeConfig
                                                            <div className="flex flex-wrap gap-3 items-start">
                                                                {(() => {
                                                                    const colCount = activeGradeConfig?.columnCount ?? (currentAssignment?.subject?.scoreColumns ?? 1);
                                                                    const parsedNames = activeGradeConfig?.parsedNames || [];
                                                                    const colType = String(activeGradeConfig?.colType || "SCORE_10");
                                                                    const isGradeType = colType.startsWith("GRADE_");
                                                                    const subNameLower = (currentAssignment?.subject?.name || "").toLowerCase();
                                                                    const isGrade1 = String(st.grade || "").toLowerCase().replace("khối", "").replace("khoi", "").trim() === "1";
                                                                    const isWrittenDisabled = isGrade1 && subNameLower.includes("viết");

                                                                    // Render Score / Rating Columns
                                                                    return (
                                                                        <>
                                                                            {Array.from({ length: colCount }).map((_, colIdx) => {
                                                                                let cName = parsedNames[colIdx] || ("Điểm " + (colIdx + 1));
                                                                                if (!activeGradeConfig && currentAssignment?.subject?.columnNames) {
                                                                                    try {
                                                                                        const p = JSON.parse(currentAssignment.subject.columnNames);
                                                                                        if (p.scores && p.scores[colIdx]) cName = p.scores[colIdx];
                                                                                    } catch(e) {}
                                                                                }

                                                                                const maxScore = activeGradeConfig 
                                                                                    ? (activeGradeConfig.parsedMaxScores?.[colIdx] ?? getColumnMaxScore(activeGradeConfig.parsedTypes?.[colIdx], activeGradeConfig.parsedMaxScores, colIdx))
                                                                                    : 10;
                                                                                
                                                                                let maxScoreBadge = "";
                                                                                if (!isGradeType) {
                                                                                    if (isWrittenDisabled) {
                                                                                        maxScoreBadge = " (K1: Miễn)";
                                                                                    } else {
                                                                                        maxScoreBadge = ` (Max ${maxScore})`;
                                                                                    }
                                                                                }

                                                                                const currentVal = isWrittenDisabled ? "" : (st.scoreVals?.[colIdx] || "");

                                                                                return (
                                                                                    <div key={"sc-input-" + colIdx} className={`flex flex-col gap-1 ${isGradeType ? "min-w-[120px]" : "w-24"} flex-none`}>
                                                                                        <span className="text-[10px] uppercase font-bold text-slate-500 truncate" title={cName + maxScoreBadge}>
                                                                                            {cName}{maxScoreBadge && <span className="text-rose-600 font-bold ml-0.5">{maxScoreBadge}</span>}
                                                                                        </span>

                                                                                        {/* GRADE_SKL: A / B / C / D */}
                                                                                        {colType === "GRADE_SKL" ? (
                                                                                            <div className="flex items-center gap-1 bg-slate-50 p-1 border border-slate-200 rounded-lg">
                                                                                                {["A", "B", "C", "D"].map(lvl => {
                                                                                                    const isSelected = String(currentVal).toUpperCase() === lvl;
                                                                                                    return (
                                                                                                        <button
                                                                                                            key={lvl}
                                                                                                            type="button"
                                                                                                            disabled={isLocked}
                                                                                                            onClick={() => handleScoreChange(st.id, colIdx, isSelected ? "" : lvl)}
                                                                                                            className={`flex-1 py-1 text-xs font-black rounded-md transition-all ${
                                                                                                                isSelected
                                                                                                                    ? lvl === "A" ? "bg-emerald-600 text-white shadow-xs"
                                                                                                                    : lvl === "B" ? "bg-[#00A19A] text-white shadow-xs"
                                                                                                                    : lvl === "C" ? "bg-amber-500 text-white shadow-xs"
                                                                                                                    : "bg-rose-500 text-white shadow-xs"
                                                                                                                    : "text-slate-600 hover:bg-slate-200"
                                                                                                            } ${isLocked ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                                                                                                        >
                                                                                                            {lvl}
                                                                                                        </button>
                                                                                                    );
                                                                                                })}
                                                                                            </div>
                                                                                        ) : colType === "GRADE_CEFR" ? (
                                                                                            /* GRADE_CEFR: A1, A2, B1, B2, C1 */
                                                                                            <select
                                                                                                disabled={isLocked}
                                                                                                value={currentVal}
                                                                                                onChange={e => handleScoreChange(st.id, colIdx, e.target.value)}
                                                                                                className={`w-full border rounded-lg py-1 px-2 font-bold text-xs shadow-2xs outline-none transition-all h-[32px] ${
                                                                                                    isLocked 
                                                                                                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200"
                                                                                                        : "bg-white text-slate-800 border-slate-300 focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/20"
                                                                                                }`}
                                                                                            >
                                                                                                <option value="">-- Chọn --</option>
                                                                                                {["Pre-A1", "A1", "A2", "B1", "B2", "C1", "C2"].map(lvl => (
                                                                                                    <option key={lvl} value={lvl}>{lvl}</option>
                                                                                                ))}
                                                                                            </select>
                                                                                        ) : colType === "GRADE_INTL" ? (
                                                                                            /* GRADE_INTL: E, S, N, U */
                                                                                            <div className="flex items-center gap-1 bg-slate-50 p-1 border border-slate-200 rounded-lg">
                                                                                                {[
                                                                                                    { k: "E", label: "E" },
                                                                                                    { k: "S", label: "S" },
                                                                                                    { k: "N", label: "N" },
                                                                                                    { k: "U", label: "U" }
                                                                                                ].map(item => {
                                                                                                    const isSelected = String(currentVal).toUpperCase() === item.k;
                                                                                                    return (
                                                                                                        <button
                                                                                                            key={item.k}
                                                                                                            type="button"
                                                                                                            disabled={isLocked}
                                                                                                            onClick={() => handleScoreChange(st.id, colIdx, isSelected ? "" : item.k)}
                                                                                                            className={`flex-1 py-1 text-xs font-black rounded-md transition-all ${
                                                                                                                isSelected
                                                                                                                    ? "bg-[#00736E] text-white shadow-xs"
                                                                                                                    : "text-slate-600 hover:bg-slate-200"
                                                                                                            } ${isLocked ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}`}
                                                                                                            title={item.k === "E" ? "Excellent" : item.k === "S" ? "Satisfactory" : item.k === "N" ? "Needs Improvement" : "Unsatisfactory"}
                                                                                                        >
                                                                                                            {item.label}
                                                                                                        </button>
                                                                                                    );
                                                                                                })}
                                                                                            </div>
                                                                                        ) : (
                                                                                            /* Numeric Score Input */
                                                                                            <input 
                                                                                                id={`score-input-${idx}-${colIdx}`}
                                                                                                type="number"
                                                                                                step="any"
                                                                                                min={0}
                                                                                                max={maxScore}
                                                                                                disabled={isWrittenDisabled || isLocked}
                                                                                                placeholder={isWrittenDisabled ? "Miễn" : `0-${maxScore}`}
                                                                                                value={isWrittenDisabled ? "" : currentVal}
                                                                                                onChange={e => handleScoreChange(st.id, colIdx, e.target.value)}
                                                                                                onKeyDown={e => {
                                                                                                    if (e.key === "Enter" || e.key === "ArrowDown") {
                                                                                                        e.preventDefault();
                                                                                                        const nextEl = document.getElementById(`score-input-${idx + 1}-${colIdx}`);
                                                                                                        if (nextEl) nextEl.focus();
                                                                                                    } else if (e.key === "ArrowUp") {
                                                                                                        e.preventDefault();
                                                                                                        const prevEl = document.getElementById(`score-input-${idx - 1}-${colIdx}`);
                                                                                                        if (prevEl) prevEl.focus();
                                                                                                    }
                                                                                                }}
                                                                                                className={`w-full border rounded-lg py-1 text-center font-bold text-xs shadow-2xs outline-none transition-all h-[32px] ${
                                                                                                    isWrittenDisabled 
                                                                                                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200" 
                                                                                                        : isLocked 
                                                                                                        ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200" 
                                                                                                        : "bg-white text-slate-800 border-slate-300 focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/20"
                                                                                                }`}
                                                                                            />
                                                                                        )}
                                                                                    </div>
                                                                                );
                                                                            })}

                                                                            {/* Cột Điểm Tổng Hợp / Điểm Quy Đổi Tự Động (Nếu cấu hình có hasComposite) */}
                                                                            {activeGradeConfig?.hasComposite && (
                                                                                <div className="flex flex-col gap-1 w-24 flex-none">
                                                                                    <span className="text-[10px] uppercase font-bold text-teal-700 truncate" title="Điểm tổng hợp tự động">
                                                                                        {activeGradeConfig.compositeName || "Điểm Tổng"}
                                                                                    </span>
                                                                                    <div className="w-full bg-[#F0FDFA] border border-teal-300 rounded-lg py-1 text-center font-black text-[#005854] shadow-inner h-[32px] text-xs flex items-center justify-center">
                                                                                        {(() => {
                                                                                            const composite = calculateCompositeScore(st.scoreVals || [], activeGradeConfig);
                                                                                            return composite !== null ? composite.toLocaleString("vi-VN", { maximumFractionDigits: 2 }) : "-";
                                                                                        })()}
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </>
                                                                    );
                                                                })()}

                                                                {/* Dynamic Comments / Remarks */}
                                                                {!hideComments && (() => {
                                                                    const showRemark = activeGradeConfig ? activeGradeConfig.hasRemark : true;
                                                                    if (!showRemark) return null;

                                                                    const remarkCount = activeGradeConfig?.remarkColumns || (currentAssignment?.subject?.commentColumns ?? 1);
                                                                    const remarkNames = activeGradeConfig?.remarkNames ? (
                                                                        Array.isArray(activeGradeConfig.remarkNames) 
                                                                            ? activeGradeConfig.remarkNames 
                                                                            : (() => { try { return JSON.parse(activeGradeConfig.remarkNames); } catch(e) { return []; } })()
                                                                    ) : [];

                                                                    return Array.from({ length: remarkCount }).map((_, colIdx) => {
                                                                        let cName = remarkNames[colIdx] || ("Nhận xét " + (colIdx + 1));
                                                                        if (!activeGradeConfig && currentAssignment?.subject?.columnNames) {
                                                                            try {
                                                                                const p = JSON.parse(currentAssignment.subject.columnNames);
                                                                                if (p.comments && p.comments[colIdx]) cName = p.comments[colIdx];
                                                                            } catch(e) {}
                                                                        }
                                                                        const isQuickOpen = quickCommentTarget?.studentId === st.id && quickCommentTarget?.colIndex === colIdx;

                                                                        return (
                                                                            <div key={"cm-input-" + colIdx} className="flex flex-col gap-1 w-full min-w-[200px] flex-1 relative">
                                                                                <div className="flex items-center justify-between">
                                                                                    <span className="text-[10px] uppercase font-bold text-slate-500 truncate" title={cName}>{cName}</span>
                                                                                    {!isLocked && (
                                                                                        <button
                                                                                            type="button"
                                                                                            onClick={() => setQuickCommentTarget(isQuickOpen ? null : { studentId: st.id, colIndex: colIdx })}
                                                                                            className="text-[10px] font-bold text-[#00736E] hover:text-[#005854] flex items-center gap-0.5 cursor-pointer"
                                                                                        >
                                                                                            <Sparkles className="w-3 h-3 text-[#00A19A]" />
                                                                                            <span>Mẫu gợi ý</span>
                                                                                        </button>
                                                                                    )}
                                                                                </div>

                                                                                <textarea 
                                                                                    value={st.commentVals?.[colIdx] || ""}
                                                                                    onChange={e => handleCommentChange(st.id, colIdx, e.target.value)}
                                                                                    disabled={isLocked}
                                                                                    rows={2}
                                                                                    className={`w-full border rounded-lg py-1.5 px-3 text-xs font-medium shadow-2xs outline-none transition-all resize-y min-h-[46px] max-h-[110px] leading-relaxed custom-scrollbar ${
                                                                                        isLocked ? "bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200" : "bg-white text-slate-700 border-slate-300 focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/20 placeholder-slate-400"
                                                                                    }`}
                                                                                    placeholder="Nhập nhận xét..."
                                                                                />

                                                                                {/* Quick Remarks Popover */}
                                                                                {isQuickOpen && (
                                                                                    <div className="absolute top-full left-0 right-0 z-30 mt-1 bg-white border border-teal-200 rounded-xl shadow-xl p-2.5 flex flex-col gap-1 animate-in fade-in zoom-in-95">
                                                                                        <div className="flex items-center justify-between pb-1 border-b border-slate-100 text-[10px] font-bold text-[#005854] uppercase">
                                                                                            <span>Chọn nhận xét nhanh:</span>
                                                                                            <button onClick={() => setQuickCommentTarget(null)} className="text-slate-400 hover:text-slate-600">
                                                                                                <X className="w-3.5 h-3.5" />
                                                                                            </button>
                                                                                        </div>
                                                                                        <div className="max-h-40 overflow-y-auto space-y-1 custom-scrollbar pt-1">
                                                                                            {QUICK_REMARKS.map((remark, rIdx) => (
                                                                                                <button
                                                                                                    key={rIdx}
                                                                                                    onClick={() => {
                                                                                                        handleCommentChange(st.id, colIdx, remark);
                                                                                                        setQuickCommentTarget(null);
                                                                                                    }}
                                                                                                    className="w-full text-left text-xs font-medium text-slate-700 hover:bg-[#F0FDFA] hover:text-[#00736E] px-2 py-1.5 rounded-lg transition-colors cursor-pointer"
                                                                                                >
                                                                                                    • {remark}
                                                                                                </button>
                                                                                            ))}
                                                                                        </div>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    });
                                                                })()}
                                                            </div>
                                                        )}
                                                    </td>

                                                    {/* Nhận xét chung cho Chuẩn phát triển / Tư duy */}
                                                    {(isChildDevSubject || isThinkingSkillsSubject) && (
                                                        <td className="px-4 py-3 text-left align-top max-w-[260px] border-b border-slate-100">
                                                            <div className="text-xs text-slate-700 leading-relaxed font-medium italic bg-slate-50 p-2 rounded-lg border border-slate-200/60 max-h-[90px] overflow-y-auto custom-scrollbar">
                                                                {(() => {
                                                                    if (isChildDevSubject) {
                                                                        const recCmt =
                                                                            st.tciRecord?.generalComment?.trim() ||
                                                                            st.tciRecord?.highlightsComment?.trim() ||
                                                                            st.tciRecord?.supportNeededComment?.trim() ||
                                                                            st.tciRecord?.teacherRecommendation?.trim() ||
                                                                            (Array.isArray(st.commentVals)
                                                                                ? st.commentVals.find(
                                                                                      (c: any) =>
                                                                                          c &&
                                                                                          typeof c === "string" &&
                                                                                          c.trim() !== "" &&
                                                                                          !c.includes('"_tciMeta"') &&
                                                                                          !c.startsWith("Đạt:")
                                                                                  )
                                                                                : "");
                                                                        return recCmt ? `"${recCmt}"` : <span className="text-slate-400 italic">Chưa có nhận xét</span>;
                                                                    }
                                                                    return st.commentVals?.[0] ? `"${st.commentVals[0]}"` : <span className="text-slate-400 italic">Chưa có nhận xét</span>;
                                                                })()}
                                                            </div>
                                                        </td>
                                                    )}

                                                    {/* Kết luận & Khuyến nghị cho Tâm lý (Clean and non-overlapping) */}
                                                    {isPsychSubject && (
                                                        <>
                                                            <td className="px-4 py-3 text-left align-top max-w-[210px] border-b border-slate-100">
                                                                {st.commentVals?.[0] ? (
                                                                    <div className="text-xs text-slate-700 leading-relaxed font-medium bg-slate-50 p-2 rounded-lg border border-slate-200/60 line-clamp-3 hover:line-clamp-none transition-all">
                                                                        {st.commentVals[0]}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-slate-300 text-xs italic">—</span>
                                                                )}
                                                            </td>
                                                            <td className="px-4 py-3 text-left align-top max-w-[210px] border-b border-slate-100">
                                                                {st.commentVals?.[1] ? (
                                                                    <div className="text-xs text-slate-700 leading-relaxed font-medium bg-slate-50 p-2 rounded-lg border border-slate-200/60 line-clamp-3 hover:line-clamp-none transition-all">
                                                                        {st.commentVals[1]}
                                                                    </div>
                                                                ) : (
                                                                    <span className="text-slate-300 text-xs italic">—</span>
                                                                )}
                                                            </td>
                                                        </>
                                                    )}

                                                    {/* Sticky Right: Trạng thái & Xác nhận (Ẩn đối với môn TCI; không hiển thị Phiếu Định Hướng cho GVBM phân công) */}
                                                    {!isChildDevSubject && (
                                                        <td className="px-4 py-3 text-center bg-white md:sticky md:right-0 z-10 border-b border-slate-100 shadow-[-4px_0_8px_rgba(0,0,0,0.06)] group-hover:bg-[#F0FDFA]/70 transition-colors min-w-[175px]">
                                                            <div className="flex flex-col items-stretch gap-1.5">
                                                                {(() => {
                                                                    const isCustomSubject = isPsychSubject || isChildDevSubject || isThinkingSkillsSubject || isPreschoolSubject;

                                                                    if (isCustomSubject) {
                                                                        if (isSaved) {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold w-full">
                                                                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                                                                    <span>Đã hoàn thành</span>
                                                                                </div>
                                                                            );
                                                                        } else {
                                                                            return (
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() => {
                                                                                        if (isPsychSubject) { setActivePsychStudent(st); setIsPsychModalOpen(true); }
                                                                                        else if (isPreschoolSubject) { setActivePreschoolStudent(st); setIsPreschoolModalOpen(true); }
                                                                                        else if (isThinkingSkillsSubject) { setActiveThinkingSkillsStudent(st); setIsThinkingSkillsModalOpen(true); }
                                                                                        else if (isChildDevSubject) { setActiveChildDevStudent(st); setIsChildDevModalOpen(true); }
                                                                                    }}
                                                                                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold w-full transition-colors cursor-pointer"
                                                                                >
                                                                                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                                                                    <span>Chờ điền form</span>
                                                                                </button>
                                                                            );
                                                                        }
                                                                    }

                                                                    if (isOrientationSubject) {
                                                                        const wf = st.pvdhRecord?.workflowStatus;
                                                                        const bmSum = parseTeacherSummary(st.pvdhRecord?.teacherSummaryJson);
                                                                        if (wf === "VERIFIED_LOCKED" || st.pvdhRecord?.isLocked) {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#059669] border border-emerald-200 text-xs font-bold w-full">
                                                                                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>Đã xác nhận</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        if (bmSum.sheetStatus === "CAN_TRAO_DOI_CHUYEN_MON") {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-[#E11D48] border border-rose-200 text-xs font-bold w-full">
                                                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>Cần trao đổi CM</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        if (bmSum.sheetStatus === "CAN_BO_SUNG_THONG_TIN") {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-[#D97706] border border-amber-200 text-xs font-bold w-full">
                                                                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>Cần bổ sung TT</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        if (wf === "COMPLETED" || wf === "SUBMITTED" || bmSum.sheetStatus === "HOAN_THANH") {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-[#059669] border border-emerald-200 text-xs font-bold w-full">
                                                                                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>Hoàn thành</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        if (wf === "RETURNED") {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 text-[#E11D48] border border-rose-200 text-xs font-bold w-full" title={st.pvdhRecord?.returnReason || ""}>
                                                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>Cần bổ sung</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        if (wf === "PARTIAL_COMPLETED" || wf === "DRAFT") {
                                                                            return (
                                                                                <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-xs font-bold w-full">
                                                                                    <Clock className="w-3.5 h-3.5 shrink-0" />
                                                                                    <span>{wf === "PARTIAL_COMPLETED" ? "Hoàn tất 1 phần" : "Bản nháp"}</span>
                                                                                </div>
                                                                            );
                                                                        }
                                                                        return st.orientationRecord?.interviewerName ? (
                                                                            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold w-full">
                                                                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                                                                <span>Đã lưu phiếu cũ</span>
                                                                            </div>
                                                                        ) : (
                                                                            <div className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-[#D97706] border border-amber-200 text-xs font-bold w-full">
                                                                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                                                                <span>Chưa nhập phiếu</span>
                                                                            </div>
                                                                        );
                                                                    }

                                                                    // Regular subjects: Save Button
                                                                    return (
                                                                        <button 
                                                                            type="button"
                                                                            onClick={() => saveStudentScore(st)}
                                                                            disabled={isLocked}
                                                                            className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center w-full gap-1.5 transition-all shadow-2xs cursor-pointer ${
                                                                                isLocked 
                                                                                    ? "bg-slate-200 text-slate-400 cursor-not-allowed border-none" 
                                                                                    : saveStatus[st.id] === "saved" 
                                                                                    ? "bg-emerald-600 text-white" 
                                                                                    : saveStatus[st.id] === "saving" 
                                                                                    ? "bg-slate-200 text-slate-600" 
                                                                                    : isDirty 
                                                                                    ? "bg-[#00A19A] hover:bg-[#008B85] text-white shadow-teal-900/15" 
                                                                                    : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300"
                                                                            }`}
                                                                        >
                                                                            {saveStatus[st.id] === "saved" ? (
                                                                                <>
                                                                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                                                                    <span>Đã lưu</span>
                                                                                </>
                                                                            ) : saveStatus[st.id] === "saving" ? (
                                                                                <>
                                                                                    <div className="w-3 h-3 border-2 border-slate-600 border-t-transparent rounded-full animate-spin" />
                                                                                    <span>Lưu...</span>
                                                                                </>
                                                                            ) : (
                                                                                <>
                                                                                    <Save className="w-3.5 h-3.5" />
                                                                                    <span>{isDirty ? "Lưu điểm" : "Lưu"}</span>
                                                                                </>
                                                                            )}
                                                                        </button>
                                                                    );
                                                                })()}

                                                                {/* Chỉ hiển thị nút Phiếu Đánh giá Tâm lý đối với môn Tâm lý (không hiển thị Phiếu Định Hướng ở GVBM phân công) */}
                                                                {isPsychSubject && (
                                                                    <div className="flex items-center gap-1">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setActivePsychStudent(st);
                                                                                setIsPsychModalOpen(true);
                                                                            }}
                                                                            className={`flex-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 border transition-all cursor-pointer ${
                                                                                st.orientationRecord?.id || st.scoreVals?.length >= 7
                                                                                    ? "bg-teal-50/90 hover:bg-[#003B3A] text-[#003B3A] hover:text-white border-teal-200 shadow-2xs"
                                                                                    : "bg-[#003B3A] hover:bg-[#005250] text-white border-[#003B3A]"
                                                                            }`}
                                                                            title="Mở Phiếu Đánh Giá Tâm Lý Chi Tiết & Ký điện tử"
                                                                        >
                                                                            <HeartHandshake className="w-3 h-3 shrink-0" />
                                                                            <span className="truncate">
                                                                                {st.orientationRecord?.id || st.scoreVals?.length >= 7 ? "Phiếu Đánh giá Tâm lý (đã lưu)" : "Phiếu Đánh giá Tâm lý"}
                                                                            </span>
                                                                            {Boolean(
                                                                                st.orientationRecord?.psychologyData && String(st.orientationRecord.psychologyData).includes('"isSigned":true')
                                                                            ) && (
                                                                                <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded-full bg-emerald-600 text-white text-[9px] font-extrabold shrink-0 shadow-2xs ml-0.5">
                                                                                    <ShieldCheck className="w-2.5 h-2.5 text-white" />
                                                                                    <span>Đã ký</span>
                                                                                </span>
                                                                            )}
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setReportTargetStudent(st);
                                                                                setActiveReportOrientationData(st.orientationRecord || null);
                                                                                setReportInitialViewMode("PSYCHOLOGY_ONLY");
                                                                            }}
                                                                            className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-teal-50 text-slate-700 hover:text-[#003B3A] text-[11px] font-bold flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                                                            title="Xem & In Phiếu Đánh Giá Tâm Lý A4"
                                                                        >
                                                                            <Printer className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                    )}
                                                </tr>
                                            );
                                        })}

                                        {paginatedStudents.length === 0 && !loading && (
                                            <tr>
                                                <td colSpan={12} className="px-6 py-14 text-center text-slate-400 bg-slate-50/50">
                                                    <div className="flex flex-col items-center justify-center gap-2">
                                                        <Users className="w-9 h-9 text-slate-300" />
                                                        <span className="text-xs font-bold text-slate-600">
                                                            {searchQuery 
                                                                ? `Không tìm thấy học sinh nào khớp với từ khóa "${searchQuery}"`
                                                                : evaluationTab === "pending" 
                                                                ? "Tất cả học sinh trong danh sách đã được đánh giá hoàn thành!" 
                                                                : "Chưa có học sinh nào được đánh giá trong danh mục này."
                                                            }
                                                        </span>
                                                        {searchQuery && (
                                                            <button 
                                                                onClick={() => setSearchQuery("")} 
                                                                className="text-xs font-bold text-[#00736E] hover:underline mt-1 cursor-pointer"
                                                            >
                                                                Xóa bộ lọc tìm kiếm
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>

                            {/* Pagination Bar */}
                            {totalPages > 1 && (
                                <div className="px-6 py-4 bg-slate-50/60 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
                                    <div className="text-xs text-slate-500 font-semibold">
                                        Hiển thị <span className="font-bold text-slate-700">{(safeCurrentPage - 1) * 10 + 1}</span> - <span className="font-bold text-slate-700">{Math.min(safeCurrentPage * 10, currentTabStudents.length)}</span> trên tổng số <span className="font-bold text-slate-700">{currentTabStudents.length}</span> học sinh
                                    </div>
                                    
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            disabled={safeCurrentPage === 1}
                                            onClick={() => setCurrentPage(1)}
                                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                                            title="Trang đầu"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M11 19l-7-7 7-7m8 14l-7-7 7-7"></path></svg>
                                        </button>
                                        
                                        <button
                                            disabled={safeCurrentPage === 1}
                                            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                                            title="Trang trước"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7"></path></svg>
                                        </button>
                                        
                                        {(() => {
                                            const pages = [];
                                            const maxVisible = 5;
                                            let start = Math.max(1, safeCurrentPage - Math.floor(maxVisible / 2));
                                            const end = Math.min(totalPages, start + maxVisible - 1);
                                            if (end - start + 1 < maxVisible) {
                                                start = Math.max(1, end - maxVisible + 1);
                                            }
                                            for (let p = start; p <= end; p++) {
                                                pages.push(p);
                                            }
                                            return pages.map(p => (
                                                <button
                                                    key={p}
                                                    onClick={() => setCurrentPage(p)}
                                                    className={`px-3 py-1 rounded-lg text-xs font-bold border transition-all ${
                                                        p === safeCurrentPage 
                                                            ? "bg-[#00A19A] border-[#00A19A] text-white shadow-2xs" 
                                                            : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-800"
                                                    }`}
                                                >
                                                    {p}
                                                </button>
                                            ));
                                        })()}
                                        
                                        <button
                                            disabled={safeCurrentPage === totalPages}
                                            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                                            title="Trang sau"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 5l7 7-7 7"></path></svg>
                                        </button>
                                        
                                        <button
                                            disabled={safeCurrentPage === totalPages}
                                            onClick={() => setCurrentPage(totalPages)}
                                            className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                                            title="Trang cuối"
                                        >
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 5l7 7-7 7M5 5l7 7-7 7"></path></svg>
                                        </button>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            ) : (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-8 md:p-12 text-center flex flex-col items-center justify-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#00A19A] flex items-center justify-center shadow-xs">
                        <BookOpen className="w-7 h-7" />
                    </div>
                    <h3 className="text-base font-bold text-slate-800">
                        {assignments.length === 0 ? "Chưa có Phân công Khảo sát trong Kỳ này" : "Vui lòng chọn Kỳ và Môn khảo sát"}
                    </h3>
                    <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                        {assignments.length === 0 
                            ? "Hiện tại tài khoản chưa ghi nhận phân công nhập điểm khảo sát nào cho năm học đang chọn. Thầy/Cô vui lòng liên hệ Ban Khảo thí / BGH để được cấu hình phân công."
                            : "Thầy/Cô hãy chọn Kỳ khảo sát, Đợt và Môn học ở bộ lọc phía trên để hiển thị danh sách học sinh cần chấm điểm."}
                    </p>
                </div>
            )}

            {/* Modals & Drawers */}
            {isUnlockRequestOpen && (
                <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm flex justify-center items-center z-50 p-4 animate-in fade-in">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden flex flex-col">
                        <div className="p-5 border-b flex justify-between items-center bg-[#F0FDFA] border-teal-100">
                            <h3 className="font-extrabold text-base text-[#005854]">Yêu Cầu Mở Khóa Form Nhập Điểm</h3>
                            <button onClick={() => setIsUnlockRequestOpen(false)} className="text-slate-400 hover:text-rose-500 cursor-pointer">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-2">Lý do xin mở khóa bổ sung điểm:</label>
                                <textarea 
                                    value={unlockReason} 
                                    onChange={e => setUnlockReason(e.target.value)} 
                                    className="w-full border border-slate-300 rounded-xl p-3 text-xs focus:border-[#00A19A] focus:ring-2 focus:ring-[#00A19A]/15 outline-none h-32 resize-none" 
                                    placeholder="VD: Cần điều chỉnh lại điểm cho học sinh do có kết quả phúc khảo..."
                                />
                            </div>
                            <div className="flex justify-end gap-2.5 pt-2">
                                <button 
                                    onClick={() => setIsUnlockRequestOpen(false)} 
                                    className="px-4 py-2 hover:bg-slate-100 rounded-xl font-bold text-slate-600 text-xs cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button 
                                    onClick={handleUnlockRequestSubmit} 
                                    className="bg-[#00A19A] hover:bg-[#008B85] text-white font-bold px-5 py-2 rounded-xl shadow-sm text-xs cursor-pointer"
                                >
                                    Gửi Yêu Cầu
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Psychology Assessment Modal */}
            {isPsychSubject && activePsychStudent && isPsychModalOpen && (
                <div className="fixed inset-0 z-[100] bg-white overflow-y-auto animate-in fade-in">
                    <div className="sticky top-0 z-50 bg-white/95 backdrop-blur-md border-b border-slate-200 px-6 py-4 flex justify-between items-center shadow-xs">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#00A19A] flex items-center justify-center font-bold">
                                <BookOpen className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="font-extrabold text-sm text-slate-800">
                                    Phiếu Đánh Giá Tâm Lý Chi Tiết - {activePsychStudent.fullName}
                                </h3>
                                <p className="text-[11px] text-slate-500">Mã HS: {activePsychStudent.studentCode} | Khối {activePsychStudent.grade || "5"}</p>
                            </div>
                        </div>
                        <button 
                            onClick={() => setIsPsychModalOpen(false)}
                            className="bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-600 font-bold px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 text-xs cursor-pointer"
                        >
                            <X className="w-4 h-4" /> Đóng lại
                        </button>
                    </div>
                    <PsychologyAssessmentForm 
                        student={activePsychStudent}
                        user={user}
                        onSave={async (st: any, scores: any[], comments: any[], options?: { keepOpen?: boolean }) => { await saveStudentScore(st, scores, comments, options); }}
                        isLocked={isLocked}
                        onPrintPsychologyPdf={(stu: any, psychData: any) => {
                            setReportTargetStudent(stu);
                            setActiveReportOrientationData({
                                student: stu,
                                psychologyData: psychData,
                                psychologyTeacherName: psychData?.digitalSignature?.signedBy || stu?.signatureName || stu?.currentTeacherName || "Giáo viên Tâm lý học đường",
                                psychologyReferralStatus: "REQUESTED_DIRECTIVE"
                            });
                            setReportInitialViewMode("PSYCHOLOGY_ONLY");
                        }}
                    />
                </div>
            )}

            {/* Child Dev Standard Modal (TCI - 16 Tiêu chí) */}
            {isChildDevSubject && activeChildDevStudent && isChildDevModalOpen && (
                <div className="fixed inset-0 z-[100] bg-white overflow-y-auto animate-in fade-in">
                    <ChildDevStandardForm 
                        student={activeChildDevStudent}
                        periodId={currentAssignment?.periodId}
                        onSavedRecord={(updatedRec: any) => {
                            setStudents((prev) =>
                                prev.map((s) =>
                                    s.id === activeChildDevStudent.id
                                        ? {
                                              ...s,
                                              tciRecord: updatedRec,
                                              commentVals: [
                                                  updatedRec.generalComment || updatedRec.highlightsComment || "",
                                              ],
                                          }
                                        : s
                                )
                            );
                        }}
                        hasNextStudent={(() => {
                            const curIdx = searchedStudents.findIndex((s) => s.id === activeChildDevStudent.id);
                            return curIdx >= 0 && curIdx < searchedStudents.length - 1;
                        })()}
                        onNextStudent={() => {
                            const curIdx = searchedStudents.findIndex((s) => s.id === activeChildDevStudent.id);
                            if (curIdx >= 0 && curIdx < searchedStudents.length - 1) {
                                setActiveChildDevStudent(searchedStudents[curIdx + 1]);
                            }
                        }}
                        isLocked={isLocked}
                        onClose={() => setIsChildDevModalOpen(false)}
                    />
                </div>
            )}

            {/* Thinking Skills Modal */}
            {isThinkingSkillsSubject && activeThinkingSkillsStudent && isThinkingSkillsModalOpen && (
                <div className="fixed inset-0 z-[100] bg-white overflow-y-auto animate-in fade-in">
                    <ThinkingSkillsForm 
                        student={activeThinkingSkillsStudent}
                        onSave={async (st: any, scores: any[], comments: any[]) => {
                            await saveStudentScore(st, scores, comments);
                            setIsThinkingSkillsModalOpen(false);
                        }}
                        onClose={() => setIsThinkingSkillsModalOpen(false)}
                        isLocked={isLocked}
                    />
                </div>
            )}

            {/* Preschool Evaluation / Psychology Modal */}
            {isPreschoolSubject && activePreschoolStudent && isPreschoolModalOpen && (
                <div className="fixed inset-0 z-[100] bg-white overflow-y-auto animate-in fade-in">
                    {activePreschoolStudent.isPreschoolHealth ? (
                        <PreschoolHealthForm
                            student={activePreschoolStudent}
                            onSaved={async () => {
                                const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
                                if (assignment) {
                                    const gradeParam = selectedGrade !== "all" ? selectedGrade : "";
                                    const systemParam = selectedSystemCode !== "all" ? selectedSystemCode : "";
                                    setLoading(true);
                                    const batchQueryParam = selectedBatchId === "all" ? "" : selectedBatchId;
                                    const response = await fetch(`/api/teacher-assessments?action=getStudents&periodId=${assignment.periodId}&grade=${encodeURIComponent(gradeParam)}&systemCode=${encodeURIComponent(systemParam)}&subjectId=${assignment.subjectId}&batchId=${batchQueryParam}&_t=${Date.now()}`, { cache: "no-store" });
                                    if (response.ok) {
                                        const data = await response.json();
                                        if (Array.isArray(data)) setStudents(data);
                                    }
                                    setLoading(false);
                                }
                            }}
                            onClose={() => setIsPreschoolModalOpen(false)}
                            isLocked={isLocked}
                        />
                    ) : activePreschoolStudent.isPreschoolPsychology ? (
                        <PreschoolPsychologyForm
                            student={activePreschoolStudent}
                            user={user}
                            onSaved={async () => {
                                const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
                                if (assignment) {
                                    const gradeParam = selectedGrade !== "all" ? selectedGrade : "";
                                    const systemParam = selectedSystemCode !== "all" ? selectedSystemCode : "";
                                    setLoading(true);
                                    const batchQueryParam = selectedBatchId === "all" ? "" : selectedBatchId;
                                    const response = await fetch(`/api/teacher-assessments?action=getStudents&periodId=${assignment.periodId}&grade=${encodeURIComponent(gradeParam)}&systemCode=${encodeURIComponent(systemParam)}&subjectId=${assignment.subjectId}&batchId=${batchQueryParam}&_t=${Date.now()}`, { cache: "no-store" });
                                    if (response.ok) {
                                        const data = await response.json();
                                        if (Array.isArray(data)) setStudents(data);
                                    }
                                    setLoading(false);
                                }
                            }}
                            onClose={() => setIsPreschoolModalOpen(false)}
                            isLocked={isLocked}
                        />
                    ) : (
                    <PreschoolEvaluationForm 
                        student={activePreschoolStudent}
                        user={user}
                        onSave={async (studentId, scores, comments) => {
                            try {
                                const isProb = activePreschoolStudent.isPreschoolProbation;
                                const endpoint = isProb ? "/api/preschool-probationary-assessment" : "/api/preschool-dev-scores";
                                
                                let body: any = {};
                                if (isProb) {
                                    body = {
                                        studentId,
                                        probationaryScoreText: JSON.stringify(scores),
                                        probationaryResult: comments.probationaryResult,
                                        probationaryComment: comments.probationaryComment,
                                        probationaryPeriod: comments.probationaryPeriod,
                                        probationaryClass: comments.probationaryClass,
                                        probationaryTeacher: comments.probationaryTeacher,
                                        probationaryBghStatus: comments.probationaryBghStatus,
                                        probationaryBghComment: comments.probationaryBghComment
                                    };
                                } else {
                                    body = { studentId, scores, ...comments };
                                }

                                const res = await fetch(endpoint, {
                                    method: "POST",
                                    headers: { "Content-Type": "application/json" },
                                    body: JSON.stringify(body)
                                });
                                if (res.ok) {
                                    const savedData = await res.json().catch(() => ({}));
                                    if (savedData?.psychologyEmailSent) {
                                        const recText = Array.isArray(savedData.psychologyRecipients) && savedData.psychologyRecipients.length > 0
                                            ? savedData.psychologyRecipients.join(", ")
                                            : "GV Tâm lý & Tổ trưởng Tổ Tâm lý";
                                        notify(`Đã lưu kết quả đánh giá và gửi email khẩn yêu cầu Khảo sát Tâm lý (B7A) tới: ${recText}`);
                                    }
                                    setIsPreschoolModalOpen(false);
                                    const assignment = availableAssignments.find(a => a.id === selectedAssignmentId) || assignments.find(a => a.id === selectedAssignmentId);
                                    if (assignment) {
                                        const gradeParam = selectedGrade !== "all" ? selectedGrade : "";
                                        const systemParam = selectedSystemCode !== "all" ? selectedSystemCode : "";
                                        setLoading(true);
                                        const batchQueryParam = selectedBatchId === "all" ? "" : selectedBatchId;
                                        const response = await fetch(`/api/teacher-assessments?action=getStudents&periodId=${assignment.periodId}&grade=${encodeURIComponent(gradeParam)}&systemCode=${encodeURIComponent(systemParam)}&subjectId=${assignment.subjectId}&batchId=${batchQueryParam}&_t=${Date.now()}`, { cache: "no-store" });
                                        if (response.ok) {
                                            const data = await response.json();
                                            if (Array.isArray(data)) setStudents(data);
                                        }
                                        setLoading(false);
                                    }
                                } else {
                                    const errData = await res.json().catch(() => ({}));
                                    throw new Error(errData?.error || "Lưu kết quả đánh giá mầm non thất bại");
                                }
                            } catch (err: any) {
                                console.error('Preschool save error:', err);
                                throw err;
                            }
                        }}
                        onClose={() => setIsPreschoolModalOpen(false)}
                        isLocked={isLocked}
                    />
                    )}
                </div>
            )}

            {/* Standard Report Drawer */}
            <ReportExportDrawer
                isOpen={isExportDrawerOpen}
                onClose={() => setIsExportDrawerOpen(false)}
                assignmentInfo={{
                    subjectName: currentAssignment?.subject?.name,
                    className: currentAssignment?.class?.name || (selectedGrade !== "all" ? `Khối ${selectedGrade}` : "Tất cả"),
                    grade: selectedGrade,
                    periodName: currentAssignment?.period?.name,
                    academicYear: academicYear || currentSchoolYearLabel()
                }}
                studentsWithScores={students.map(s => {
                    const studentScore = s.scores?.[0]?.score;
                    return {
                        id: s.id,
                        studentCode: s.studentCode || s.code || "",
                        studentName: s.fullName || s.studentName || s.name || "",
                        score: studentScore !== undefined && studentScore !== null ? studentScore : "",
                        comment: s.scores?.[0]?.comment || ""
                    };
                })}
            />

            {/* MODAL PHIẾU PHỎNG VẤN ĐỊNH HƯỚNG HS & TRAO ĐỔI PHHS (PVDH-01..05) */}
            {pvdhTargetStudent && (
                <PvdhOrientationModal
                    isOpen={!!pvdhTargetStudent}
                    onClose={() => setPvdhTargetStudent(null)}
                    student={pvdhTargetStudent}
                    initialSection={pvdhInitialSection}
                    onSuccess={() => {
                        if (typeof fetchStudents === "function") {
                            fetchStudents();
                        }
                    }}
                />
            )}

            {/* DRAWER BÀN GIAO PHIẾU ĐỊNH HƯỚNG CHO GVCN */}
            <GvcnHandoverDrawer
                isOpen={isGvcnHandoverOpen}
                onClose={() => setIsGvcnHandoverOpen(false)}
                onOpenStudentModal={(stu) => {
                    setIsGvcnHandoverOpen(false);
                    setPvdhInitialSection("PREVIEW");
                    setPvdhTargetStudent(stu);
                }}
            />

            {/* MODAL PHIẾU ĐỊNH HƯỚNG ĐẦU VÀO CŨ (TƯƠNG THÍCH DỮ LIỆU LỊCH SỬ) */}
            {orientationTargetStudent && (
                <StudentOrientationModal
                    isOpen={!!orientationTargetStudent}
                    onClose={() => setOrientationTargetStudent(null)}
                    student={orientationTargetStudent}
                    initialSubjectId={currentAssignment?.subjectId}
                    onOpenReport={(stu, orData) => {
                        setReportTargetStudent(stu);
                        setActiveReportOrientationData(orData);
                        setReportInitialViewMode(isPsychSubject ? "PSYCHOLOGY_ONLY" : "ALL");
                    }}
                    onSuccess={() => {
                        if (typeof fetchStudents === "function") {
                            fetchStudents();
                        }
                    }}
                />
            )}

            {/* MODAL BÁO CÁO NHẬN DIỆN VÀ ĐỊNH HƯỚNG ĐẦU VÀO (A4) */}
            {reportTargetStudent && (
                <StudentOrientationReportModal
                    isOpen={!!reportTargetStudent}
                    onClose={() => {
                        setReportTargetStudent(null);
                        setActiveReportOrientationData(null);
                        setReportInitialViewMode("ALL");
                    }}
                    student={reportTargetStudent}
                    orientationData={activeReportOrientationData}
                    initialViewMode={reportInitialViewMode}
                    onlySubjectMode={isPsychSubject}
                />
            )}
        </div>
    );
}
