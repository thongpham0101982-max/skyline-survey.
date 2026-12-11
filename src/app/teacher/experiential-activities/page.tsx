"use client"
import { confirmDialog } from "@/lib/confirmDialog";
import { SkylineBannerOverlay } from "@/components/ui/SkylineBannerOverlay";
// @ts-nocheck
import React, { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Plus, Search, Calendar, Users, ChevronRight, Activity, Trash2, Edit3,
  Tag, CheckCircle2, Clock, List, LayoutGrid, Sparkles, Filter, FileCheck,
  Layers, ArrowUpRight, CheckCircle, BarChart3, RefreshCw, X, Eye,
  Building2, GraduationCap, Shield, Leaf, User, BookOpen, Send, MapPin,
  Award, AlertCircle, Compass, Check, ChevronDown, Flame, FileText,
  Sliders, Info, HelpCircle, PauseCircle, RotateCcw
} from "lucide-react";
import toast from "react-hot-toast";
import { SKYLINE_ACTIVITY_TYPES, STANDARD_STUDENT_ROLES_6, STUDENT_ROLES } from "@/lib/experiential/constants";
import { DEFAULT_EDUCATIONAL_THEMES, getEducationalThemeInfo } from "@/lib/experiential/catalog-types";
import { formatTimeFrameAndSemester } from "@/lib/experiential/timeframe-helper";

// Gợi ý hoạt động tiêu biểu bám sát 6 trụ cột cốt lõi
const SAMPLE_PRESETS = [
  {
    name: "Tham quan & Trải nghiệm Làng nghề truyền thống",
    themeName: "Văn hóa – Truyền thống",
    educationalContent: "Tìm hiểu phong tục tập quán, quy trình làm gốm thủ công, bảo tồn giá trị di sản văn hóa dân tộc và viết bài thu hoạch trải nghiệm.",
    integratedSubjects: "Lịch sử & Địa lí, Mỹ thuật, Tiếng Việt",
    location: "Làng gốm Thanh Hà, Hội An",
    leadTeacherName: "TCM Khoa học Xã hội",
    activityTypeId: "THAM_QUAN",
    evalMode: "ROLE_BASED"
  },
  {
    name: "Dự án STEM: Tái chế rác thải & Năng lượng xanh",
    themeName: "Khoa học – STEM",
    educationalContent: "Nghiên cứu nguyên lý tái chế rác thải, thiết kế mô hình năng lượng sạch và thuyết trình sản phẩm bảo vệ môi trường trường học.",
    integratedSubjects: "Khoa học Tự nhiên, Tin học, Công nghệ",
    location: "Phòng Lab STEM / Sân trường",
    leadTeacherName: "TCM Khoa học Tự nhiên",
    activityTypeId: "STEM",
    evalMode: "CRITERIA"
  },
  {
    name: "Sinh hoạt lớp chủ điểm: Xây dựng tình bạn đẹp - Nói không với bạo lực học đường",
    themeName: "Kỹ năng sống – Xã hội",
    educationalContent: "Rèn luyện kỹ năng giao tiếp, quản lý cảm xúc, văn hóa ứng xử học đường và phòng chống bạo lực.",
    integratedSubjects: "GDCD / GD Kinh tế & Pháp luật, Ngữ văn",
    location: "Tại lớp học",
    leadTeacherName: "GVCN & TCM Xã hội",
    activityTypeId: "KY_NANG",
    evalMode: "ROLE_BASED"
  },
  {
    name: "Hoạt động thiện nguyện: Trao yêu thương - Sẻ chia nụ cười",
    themeName: "Phẩm chất – Giá trị sống",
    educationalContent: "Nuôi dưỡng lòng trắc ẩn, sự đồng cảm và tinh thần tương thân tương ái, trách nhiệm với cộng đồng.",
    integratedSubjects: "GDCD, Âm nhạc, Mỹ thuật",
    location: "Trung tâm bảo trợ xã hội",
    leadTeacherName: "Ban CTHS & GVCN",
    activityTypeId: "THIEN_QUYEN",
    evalMode: "ROLE_BASED"
  },
  {
    name: "Hội chợ Hướng nghiệp & Trải nghiệm một ngày làm nghề",
    themeName: "Hướng nghiệp – Tài chính",
    educationalContent: "Nhận biết năng khiếu bản thân, khám phá các nhóm nghề và lập kế hoạch rèn luyện định hướng tương lai.",
    integratedSubjects: "Kinh tế & Pháp luật, Công nghệ, Tiếng Anh",
    location: "Hội trường trường",
    leadTeacherName: "TCM Ngoại ngữ & Xã hội",
    activityTypeId: "HUONG_NGHIEP_TYPE",
    evalMode: "ROLE_BASED"
  },
  {
    name: "Hội trại Rèn luyện Kỹ năng sống & Tự lập",
    themeName: "Sức khỏe – Thể chất",
    educationalContent: "Kỹ năng sinh tồn, làm việc nhóm, dựng lều trại, rèn luyện thể lực và tác phong kỷ luật cá nhân.",
    integratedSubjects: "Giáo dục Thể chất, GDQP-AN",
    location: "Khu dã ngoại / Sân vận động",
    leadTeacherName: "TCM Thể chất - GDQP",
    activityTypeId: "KY_NANG",
    evalMode: "ROLE_BASED"
  }
];

export default function TeacherExperientialActivitiesPage() {
  const router = useRouter();

  // Data States
  const [activities, setActivities] = useState<any[]>([]);
  const [rawActivities, setRawActivities] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [myClasses, setMyClasses] = useState<any[]>([]);
  const [educationalThemes, setEducationalThemes] = useState(DEFAULT_EDUCATIONAL_THEMES);

  // Filter States
  const [selectedYearId, setSelectedYearId] = useState("");
  const [selectedClassId, setSelectedClassId] = useState<string>("ALL");
  const [semesterFilter, setSemesterFilter] = useState<'ALL' | '1' | '2'>('ALL');
  const [statusTab, setStatusTab] = useState<'ALL' | 'NEED_INPUT' | 'NOT_DEPLOYED' | 'COMPLETED' | 'MY_CREATED'>('ALL');
  const [selectedTheme, setSelectedTheme] = useState("ALL");
  const [search, setSearch] = useState("");

  // Not-Deployed (Chưa triển khai) Modal & Mutation States
  const [notDeployedModalAct, setNotDeployedModalAct] = useState<any | null>(null);
  const [notDeployedReason, setNotDeployedReason] = useState("");
  const [updatingImplId, setUpdatingImplId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");

  // Create Modal State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createSource, setCreateSource] = useState<'CATALOG' | 'CUSTOM'>('CATALOG');
  const [catalogActivities, setCatalogActivities] = useState<any[]>([]);
  const [loadingCatalogs, setLoadingCatalogs] = useState(false);
  const [catalogSearch, setCatalogSearch] = useState('');
  const [selectedCatalogId, setSelectedCatalogId] = useState('');
  const [catalogMonthFilter, setCatalogMonthFilter] = useState<string>('ALL');
  const [catalogCategoryFilter, setCatalogCategoryFilter] = useState<'ALL' | 'HOAT_DONG_SU_KIEN' | 'TRAI_NGHIEM_DU_AN'>('ALL');
  const [catalogScopeMode, setCatalogScopeMode] = useState<'MATCH_CLASS' | 'ALL_SCHOOL'>('MATCH_CLASS');

  const [createForm, setCreateForm] = useState({
    name: "",
    catalogId: "",
    classId: "",
    themeName: "Văn hóa – Truyền thống",
    educationalContent: "",
    integratedSubjects: "",
    location: "Theo kế hoạch của lớp",
    leadTeacherName: "",
    evalMode: "ROLE_BASED",
    activityTypeId: "THAM_QUAN",
    semester: 1,
    timeRange: "Học kỳ 1",
    description: "",
    objectives: "",
    criteria: []
  });

  const loadCatalogsForTeacher = useCallback(async () => {
    try {
      setLoadingCatalogs(true);
      const res = await fetch('/api/admin/experiential-activities/catalogs');
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
        const activeList = list.filter((c: any) => c.status !== 'CANCELLED' && c.status !== 'INACTIVE');
        setCatalogActivities(activeList);
      }
    } catch (e) {
      console.error('Error fetching catalogs for teacher:', e);
    } finally {
      setLoadingCatalogs(false);
    }
  }, []);

  // Tự động nạp Danh mục Hoạt động & Sự kiện từ Admin khi mở trang hoặc mở modal
  useEffect(() => {
    loadCatalogsForTeacher();
  }, [loadCatalogsForTeacher]);

  useEffect(() => {
    if (showCreateModal && catalogActivities.length === 0 && !loadingCatalogs) {
      loadCatalogsForTeacher();
    }
  }, [showCreateModal, catalogActivities.length, loadingCatalogs, loadCatalogsForTeacher]);

  // 1. Initial Load: Academic Years, Teacher Classes & Educational Themes
  useEffect(() => {
    Promise.all([
      fetch("/api/academic-years").then(r => r.json()).catch(() => []),
      fetch("/api/classes?scope=my_teaching_classes").then(r => r.json()).catch(() => []),
      fetch("/api/admin/experiential-activities/catalogs/themes").then(r => r.json()).catch(() => [])
    ]).then(([years, classesData, themesData]) => {
      if (Array.isArray(years) && years.length > 0) {
        setAcademicYears(years);
      }

      if (Array.isArray(classesData) && classesData.length > 0) {
        setMyClasses(classesData);
        // Default to first homeroom class if available
        const firstHomeroom = classesData.find((c: any) => c.isHomeroom || c.roleInClass === "GVCN");
        if (firstHomeroom) {
          setSelectedClassId(firstHomeroom.id);
          setCreateForm(prev => ({ ...prev, classId: firstHomeroom.id }));
        } else {
          setSelectedClassId(classesData[0].id);
          setCreateForm(prev => ({ ...prev, classId: classesData[0].id }));
        }
      }

      if (Array.isArray(themesData) && themesData.length > 0) {
        setEducationalThemes(themesData);
      }
    });
  }, []);

  // 2. Load Activities Strictly for Teacher
  const loadActivities = useCallback(async () => {
    if (!selectedYearId) return;
    setLoading(true);

    try {
      const url = new URL("/api/experiential-activities", window.location.origin);
      url.searchParams.set("forTeacher", "true");
      url.searchParams.set("academicYearId", selectedYearId);
      if (selectedClassId && selectedClassId !== "ALL") {
        url.searchParams.set("classId", selectedClassId);
      }

      const res = await fetch(url.toString());
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setRawActivities(list);
    } catch (err) {
      console.error("Lỗi khi tải hoạt động trải nghiệm:", err);
      toast.error("Không thể tải danh sách hoạt động");
      setRawActivities([]);
    } finally {
      setLoading(false);
    }
  }, [selectedYearId, selectedClassId]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const getClassImplInfo = useCallback((act: any) => {
    const classId = act.myClassProgress?.classId || act.myAssignedClass?.classId || act.assignedClasses?.[0]?.classId || "";
    const className = act.myClassProgress?.className || act.myAssignedClass?.className || act.assignedClasses?.[0]?.className || "";
    const implMap = act.classImplementationStatus && typeof act.classImplementationStatus === "object"
      ? act.classImplementationStatus
      : {};
    const entry = (classId && implMap[classId]) || (className && implMap[className]) || null;
    const isNotDeployed =
      entry?.status === "NOT_DEPLOYED" ||
      act.myClassProgress?.implementationStatus === "NOT_DEPLOYED" ||
      act.myAssignedClass?.implementationStatus === "NOT_DEPLOYED";
    const reason = entry?.reason || act.myClassProgress?.notDeployedReason || act.myAssignedClass?.notDeployedReason || "";
    return { isNotDeployed, reason };
  }, []);

  // 3. Client Filter & Search
  useEffect(() => {
    let filtered = [...rawActivities];

    // Filter by Semester
    if (semesterFilter !== 'ALL') {
      filtered = filtered.filter(a => String(a.semester) === String(semesterFilter));
    }

    // Filter by Educational Theme (Chủ đề giáo dục)
    if (selectedTheme !== 'ALL') {
      filtered = filtered.filter(a => a.themeName === selectedTheme);
    }

    // Filter by Status Tab
    if (statusTab === 'NEED_INPUT') {
      filtered = filtered.filter(a => {
        const pct = a.myClassProgress?.percent ?? 0;
        const { isNotDeployed } = getClassImplInfo(a);
        return pct < 100 && a.status !== 'COMPLETED' && !isNotDeployed;
      });
    } else if (statusTab === 'NOT_DEPLOYED') {
      filtered = filtered.filter(a => {
        const pct = a.myClassProgress?.percent ?? 0;
        const { isNotDeployed } = getClassImplInfo(a);
        return pct < 100 && a.status !== 'COMPLETED' && isNotDeployed;
      });
    } else if (statusTab === 'COMPLETED') {
      filtered = filtered.filter(a => {
        const pct = a.myClassProgress?.percent ?? 0;
        return pct === 100 || a.status === 'COMPLETED';
      });
    } else if (statusTab === 'MY_CREATED') {
      filtered = filtered.filter(a => a.isMyCreated);
    }

    // Search by Name / Code / Theme / Location / Coop subjects / Teacher
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(a =>
        (a.name && a.name.toLowerCase().includes(q)) ||
        (a.code && a.code.toLowerCase().includes(q)) ||
        (a.activityTypeName && a.activityTypeName.toLowerCase().includes(q)) ||
        (a.themeName && a.themeName.toLowerCase().includes(q)) ||
        (a.location && a.location.toLowerCase().includes(q)) ||
        (a.coopSubjectNames && a.coopSubjectNames.toLowerCase().includes(q)) ||
        (a.leadTeacherName && a.leadTeacherName.toLowerCase().includes(q)) ||
        (a.educationalContent && a.educationalContent.toLowerCase().includes(q))
      );
    }

    setActivities(filtered);
  }, [rawActivities, semesterFilter, selectedTheme, statusTab, search, getClassImplInfo]);

  // 4. KPI Calculations for Teacher
  const stats = useMemo(() => {
    const total = rawActivities.length;
    let needInput = 0;
    let notDeployed = 0;
    let completed = 0;
    let myCreated = 0;
    let totalEvaluatedStudents = 0;
    let totalClassStudents = 0;

    rawActivities.forEach(a => {
      const p = a.myClassProgress;
      const pct = p?.percent ?? 0;
      const { isNotDeployed } = getClassImplInfo(a);
      if (pct === 100 || a.status === 'COMPLETED') {
        completed += 1;
      } else if (isNotDeployed) {
        notDeployed += 1;
      } else {
        needInput += 1;
      }
      if (a.isMyCreated) myCreated += 1;
      totalEvaluatedStudents += (p?.evaluatedStudents || 0);
      totalClassStudents += (p?.totalStudents || 0);
    });

    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      total,
      needInput,
      notDeployed,
      completed,
      myCreated,
      totalEvaluatedStudents,
      totalClassStudents,
      completionRate
    };
  }, [rawActivities, getClassImplInfo]);

  // 5. Create Activity Handler for Homeroom Teacher
  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      toast.error("Vui lòng nhập tên hoạt động trải nghiệm");
      return;
    }

    const targetClass = myClasses.find(c => c.id === createForm.classId) || myClasses[0];
    if (!targetClass) {
      toast.error("Vui lòng chọn lớp phụ trách");
      return;
    }

    setCreating(true);
    try {
      const payload = {
        name: createForm.name.trim(),
        catalogId: createForm.catalogId || undefined,
        academicYearId: selectedYearId,
        educationLevel: targetClass.level || "PHO_THONG",
        grades: [targetClass.grade || "7"],
        themeName: createForm.themeName,
        educationalContent: createForm.educationalContent || createForm.description || "Nội dung giáo dục hoạt động trải nghiệm",
        description: createForm.educationalContent || createForm.description || `Hoạt động trải nghiệm của lớp ${targetClass.className}`,
        integratedSubjects: createForm.integratedSubjects,
        location: createForm.location || "Theo kế hoạch của lớp",
        leadTeacherName: createForm.leadTeacherName,
        evalMode: createForm.evalMode || "ROLE_BASED",
        criteria: createForm.criteria || [],
        activityTypeId: createForm.activityTypeId,
        activityTypeName: SKYLINE_ACTIVITY_TYPES.find(t => t.id === createForm.activityTypeId)?.name || "Hoạt động trải nghiệm",
        scale: "LOP",
        semester: Number(createForm.semester) || 1,
        timeRange: createForm.timeRange || `Học kỳ ${createForm.semester}`,
        objectives: createForm.objectives || createForm.educationalContent || "Rèn luyện phẩm chất và năng lực học sinh qua hoạt động thực tế",
        status: "ASSIGNED",
        assignedClasses: [
          {
            classId: targetClass.id,
            className: targetClass.className,
            grade: targetClass.grade,
            level: targetClass.level,
            campusId: targetClass.campusId,
            campusCode: targetClass.campus?.campusCode || "CS",
            subjectTeacherName: createForm.leadTeacherName,
            status: "DRAFT",
            totalStudents: targetClass._count?.students || 0,
            evaluatedStudents: 0
          }
        ]
      };

      const res = await fetch("/api/experiential-activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Lỗi khi tạo hoạt động");
      }

      const created = await res.json();
      toast.success("Đã thêm hoạt động cho lớp thành công! Đang chuyển đến bảng đánh giá vai trò học sinh...");
      setShowCreateModal(false);
      
      // Reset form
      setCreateForm(prev => ({
        ...prev,
        name: "",
        catalogId: "",
        themeName: "Văn hóa – Truyền thống",
        educationalContent: "",
        integratedSubjects: "",
        location: "Theo kế hoạch của lớp",
        leadTeacherName: "",
        evalMode: "ROLE_BASED",
        description: "",
        objectives: "",
        criteria: []
      }));
      setSelectedCatalogId("");

      // Reload list and redirect teacher to result input page
      await loadActivities();

      if (created?.id) {
        router.push(`/teacher/experiential-activities/${created.id}?classId=${targetClass.id}`);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || "Không thể tạo hoạt động");
    } finally {
      setCreating(false);
    }
  };

  // 6. Delete My Activity Handler
  const handleDeleteActivity = async (e: React.MouseEvent, act: any) => {
    e.stopPropagation();
    if (!(await confirmDialog(`Bạn có chắc muốn xóa hoạt động "${act.name}"?`))) return;

    try {
      const res = await fetch(`/api/experiential-activities/${act.id}`, {
        method: "DELETE"
      });
      if (res.ok) {
        toast.success("Đã xóa hoạt động thành công");
        loadActivities();
      } else {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || "Không thể xóa hoạt động này");
      }
    } catch {
      toast.error("Lỗi kết nối khi xóa");
    }
  };

  // 7. Toggle Class Implementation Status (Chưa triển khai / Mở lại triển khai)
  const NOT_DEPLOYED_REASON_CHIPS = [
    "Chưa đến lịch tổ chức",
    "Hoãn do thời tiết",
    "Dời sang thời gian khác",
    "Chờ điều chỉnh kế hoạch",
    "Trùng lịch học / kiểm tra của lớp"
  ];

  const handleUpdateImplementationStatus = async (
    act: any,
    nextStatus: "NOT_DEPLOYED" | "DEPLOYED",
    reasonText = ""
  ) => {
    const classId = getTargetClassId(act) || (selectedClassId !== "ALL" ? selectedClassId : "");
    const className = getTargetClassLabel(act);
    if (!classId && !className) {
      toast.error("Không xác định được lớp áp dụng cho hoạt động này");
      return;
    }

    setUpdatingImplId(act.id);
    try {
      const res = await fetch(`/api/experiential-activities/${act.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SET_CLASS_IMPLEMENTATION_STATUS",
          classId,
          className,
          status: nextStatus,
          reason: reasonText.trim()
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Không thể cập nhật trạng thái triển khai");
      }

      setRawActivities(prev =>
        prev.map(item => {
          if (item.id !== act.id) return item;
          return {
            ...item,
            classImplementationStatus: data.classImplementationStatus || item.classImplementationStatus || {},
            myClassProgress: item.myClassProgress
              ? {
                  ...item.myClassProgress,
                  implementationStatus: nextStatus,
                  notDeployedReason: nextStatus === "NOT_DEPLOYED" ? reasonText.trim() : ""
                }
              : item.myClassProgress
          };
        })
      );

      if (nextStatus === "NOT_DEPLOYED") {
        toast.success(`Đã đánh dấu "${act.name}" là Chưa triển khai cho lớp ${className}`);
        setNotDeployedModalAct(null);
        setNotDeployedReason("");
      } else {
        toast.success(`Đã mở lại triển khai "${act.name}" cho lớp ${className}`);
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err?.message || "Lỗi kết nối khi cập nhật trạng thái");
    } finally {
      setUpdatingImplId(null);
    }
  };

  // Helper Theme & Eval Mode Badges
  const getThemeBadge = (themeName?: string) => {
    const info = getEducationalThemeInfo(themeName);
    if (info) {
      return {
        name: info.name,
        badgeCls: info.badgeCls,
        borderCls: info.borderCls,
        tagColor: info.tagColor
      };
    }
    return {
      name: themeName || "Chủ đề giáo dục",
      badgeCls: "bg-teal-50 text-teal-800 border-teal-200/80",
      borderCls: "border-teal-400",
      tagColor: "#00A19A"
    };
  };

  const getEvalModeBadge = (mode?: string) => {
    if (mode === "CRITERIA") return { label: "Rubric 4 mức", cls: "bg-blue-50 text-blue-700 border-blue-200" };
    if (mode === "ROLE_BASED") return { label: "Theo vai trò", cls: "bg-teal-50 text-teal-800 border-teal-200" };
    if (mode === "PARTICIPATION_ONLY") return { label: "Điểm danh", cls: "bg-slate-100 text-slate-700 border-slate-200" };
    return { label: "Theo vai trò", cls: "bg-teal-50 text-teal-700 border-teal-200" };
  };

  const getStrandInfo = (strandId: string) => {
    return {
      name: "Trải nghiệm",
      badgeColor: "bg-teal-50 text-[#00A19A] border-teal-200",
      dotColor: "bg-[#00A19A]"
    };
  };

  const getTargetClassLabel = (act: any) => {
    if (act.myClassProgress?.className) return act.myClassProgress.className;
    if (act.myAssignedClass?.className) return act.myAssignedClass.className;
    if (act.assignedClasses && act.assignedClasses.length > 0) {
      return act.assignedClasses.map((c: any) => c.className).join(", ");
    }
    return "Lớp phụ trách";
  };

  const getTargetClassId = (act: any) => {
    return act.myClassProgress?.classId || act.myAssignedClass?.classId || act.assignedClasses?.[0]?.classId || "";
  };

  const currentClassObj = myClasses.find(c => c.id === selectedClassId);

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto pb-16 font-sans px-4 sm:px-6">

      {/* =========================================================================
          HEADER SECTION - GIAO DIỆN HIỆN ĐẠI CHO GIÁO VIÊN
      ========================================================================= */}
      <div className="relative overflow-hidden bg-gradient-to-r from-[#003B3A] via-[#005B58] to-[#48BFE3] rounded-3xl p-6 text-white shadow-xl">
        <SkylineBannerOverlay />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-teal-200 border border-white/20 backdrop-blur-md">
                Không gian Giáo viên
              </span>
              <span className="px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-teal-100 border border-white/20 backdrop-blur-md">
                Sổ đánh giá Hoạt động trải nghiệm
              </span>
              {currentClassObj && (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-400 text-amber-950 border border-amber-300 shadow-xs">
                  {currentClassObj.isHomeroom ? "Lớp chủ nhiệm: " : "Lớp giảng dạy: "} {currentClassObj.className}
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
              <Compass className="w-8 h-8 text-teal-300" />
              Hoạt Động Trải Nghiệm Của Lớp
            </h1>
            <p className="text-xs sm:text-sm text-teal-100/90 font-medium max-w-3xl leading-relaxed">
              Chỉ hiển thị các hoạt động được gán với lớp của Thầy/Cô. Giáo viên chủ nhiệm thực hiện điểm danh, chấm vai trò học sinh và có quyền khởi tạo thêm các hoạt động trải nghiệm riêng cho lớp.
            </p>
          </div>

          {/* Action Button: Create Class Activity */}
          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            <button
              type="button"
              onClick={loadActivities}
              disabled={loading}
              className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/20 text-white backdrop-blur-md transition-all cursor-pointer shadow-sm"
              title="Làm mới dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-teal-300' : ''}`} />
              <span>Làm mới</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (selectedClassId && selectedClassId !== "ALL") {
                  setCreateForm(prev => ({ ...prev, classId: selectedClassId }));
                }
                setShowCreateModal(true);
              }}
              className="flex items-center gap-2.5 px-5 py-3 rounded-2xl text-sm font-black text-[#003B3A] bg-white hover:bg-teal-50 shadow-xl hover:shadow-2xl transition-all cursor-pointer"
            >
              <Plus className="w-5 h-5 text-[#00A19A]" strokeWidth={3} />
              <span>Thêm Hoạt Động Cho Lớp</span>
            </button>
          </div>
        </div>
      </div>

      {/* =========================================================================
          UNIFIED 4-COLUMN ACADEMIC LEDGER KPI STRIP
      ========================================================================= */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] overflow-hidden tabular-nums">
        <button
          type="button"
          onClick={() => setStatusTab('ALL')}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative ${
            statusTab === 'ALL' ? 'bg-[#F0FDFA]/60' : 'hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Hoạt động của lớp</span>
            <Layers className="w-4 h-4 text-[#00A19A]" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-[#003B3A]">{stats.total}</span>
            <span className="text-xs text-slate-500">hoạt động đã gán</span>
          </div>
          {statusTab === 'ALL' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#003B3A]" />}
        </button>

        <button
          type="button"
          onClick={() => setStatusTab(statusTab === 'NEED_INPUT' ? 'ALL' : 'NEED_INPUT')}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative ${
            statusTab === 'NEED_INPUT' ? 'bg-amber-50/70' : 'hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Cần nhập kết quả</span>
            <Clock className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-[#D97706]">{stats.needInput}</span>
            <span className="text-xs text-slate-500">
              {stats.notDeployed > 0 ? `• ${stats.notDeployed} chưa triển khai` : 'chưa hoàn tất'}
            </span>
          </div>
          {statusTab === 'NEED_INPUT' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#D97706]" />}
        </button>

        <button
          type="button"
          onClick={() => setStatusTab(statusTab === 'COMPLETED' ? 'ALL' : 'COMPLETED')}
          className={`px-4 py-3.5 text-left transition-colors cursor-pointer relative ${
            statusTab === 'COMPLETED' ? 'bg-emerald-50/70' : 'hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Đã hoàn thành</span>
            <CheckCircle2 className="w-4 h-4 text-[#059669]" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-[#059669]">{stats.completed}</span>
            <span className="text-xs text-slate-500">/{stats.total} HĐ ({stats.completionRate}%)</span>
          </div>
          {statusTab === 'COMPLETED' && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[#059669]" />}
        </button>

        <div className="px-4 py-3.5 text-left">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">Hồ sơ năng lực HS</span>
            <Award className="w-4 h-4 text-[#00736E]" />
          </div>
          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-[#00736E]">{stats.totalEvaluatedStudents}</span>
            <span className="text-xs text-slate-500">lượt đánh giá</span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TOOLBAR: CHỌN LỚP, HỌC KỲ, TABS VÀ TÌM KIẾM
      ========================================================================= */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          
          {/* LEFT GROUP: Lớp & Năm học */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Chọn Lớp làm việc (Trọng tâm) */}
            <div className="flex items-center gap-2 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2">
              <GraduationCap className="w-4 h-4 text-[#00A19A]" />
              <span className="text-xs font-black text-[#003B3A]">Lớp của tôi:</span>
              <select
                value={selectedClassId}
                onChange={e => setSelectedClassId(e.target.value)}
                className="text-xs font-black text-slate-800 bg-transparent focus:outline-hidden cursor-pointer"
              >
                <option value="ALL">Tất cả lớp của tôi ({myClasses.length})</option>
                {myClasses.map(cls => (
                  <option key={cls.id} value={cls.id}>
                    {cls.className} {cls.isHomeroom ? "⭐ (GVCN)" : "(GVBM)"}
                  </option>
                ))}
              </select>
            </div>

            {/* Chọn Năm học */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-xs font-bold text-slate-500">Năm học:</span>
              <select
                value={selectedYearId}
                onChange={e => setSelectedYearId(e.target.value)}
                className="text-xs font-bold text-slate-800 bg-transparent focus:outline-hidden cursor-pointer"
              >
                <option value="">-- Chọn năm học --</option>
                {academicYears.map(y => (
                  <option key={y.id} value={y.id}>{y.name}</option>
                ))}
              </select>
            </div>

            {/* Chọn Chủ đề giáo dục */}
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2">
              <Sparkles className="w-3.5 h-3.5 text-teal-600" />
              <span className="text-xs font-bold text-slate-500">Chủ đề:</span>
              <select
                value={selectedTheme}
                onChange={e => setSelectedTheme(e.target.value)}
                className="text-xs font-bold text-slate-800 bg-transparent focus:outline-hidden cursor-pointer max-w-[180px]"
              >
                <option value="ALL">Tất cả chủ đề giáo dục ({educationalThemes.length})</option>
                {educationalThemes.map(t => (
                  <option key={t.id || t.code} value={t.name}>{t.name}</option>
                ))}
              </select>
            </div>

            {/* Chọn Học kỳ */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setSemesterFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  semesterFilter === 'ALL' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Cả năm
              </button>
              <button
                type="button"
                onClick={() => setSemesterFilter('1')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  semesterFilter === '1' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                HK 1
              </button>
              <button
                type="button"
                onClick={() => setSemesterFilter('2')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  semesterFilter === '2' ? 'bg-white text-slate-800 shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                HK 2
              </button>
            </div>
          </div>

          {/* RIGHT GROUP: Search & View Mode */}
          <div className="flex items-center gap-2.5 ml-auto flex-wrap">
            <div className="relative min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Tìm tên hoạt động, mã HĐ..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full text-xs pl-8.5 pr-7 py-2 rounded-xl border border-slate-200 focus:outline-hidden focus:border-[#00A19A] bg-slate-50/60"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* View Mode Toggle */}
            <div className="flex bg-slate-100 p-0.5 rounded-xl items-center border border-slate-200">
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  viewMode === 'grid' ? 'bg-white text-[#003B3A] shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Dạng thẻ lưới"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-lg text-xs font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  viewMode === 'list' ? 'bg-white text-[#003B3A] shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Dạng danh sách bảng"
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* STATUS TABS PILL */}
        <div className="flex items-center gap-2 overflow-x-auto pt-1 border-t border-slate-100">
          <button
            type="button"
            onClick={() => setStatusTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              statusTab === 'ALL'
                ? 'bg-gradient-to-r from-[#003B3A] to-[#00A19A] text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Tất cả hoạt động</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              statusTab === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {stats.total}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('NEED_INPUT')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
              statusTab === 'NEED_INPUT'
                ? 'bg-gradient-to-r from-amber-600 to-amber-700 text-white shadow-xs'
                : 'bg-amber-50 text-amber-900 border border-amber-200/80 hover:bg-amber-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Cần nhập kết quả</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              statusTab === 'NEED_INPUT' ? 'bg-white/20 text-white' : 'bg-amber-200 text-amber-950'
            }`}>
              {stats.needInput}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('NOT_DEPLOYED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
              statusTab === 'NOT_DEPLOYED'
                ? 'bg-slate-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200/70'
            }`}
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>Chưa triển khai</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              statusTab === 'NOT_DEPLOYED' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-800'
            }`}>
              {stats.notDeployed}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('COMPLETED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              statusTab === 'COMPLETED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-200/80 hover:bg-emerald-100'
            }`}
          >
            <CheckCircle className="w-3.5 h-3.5" />
            <span>Đã hoàn thành</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              statusTab === 'COMPLETED' ? 'bg-white/20 text-white' : 'bg-emerald-200 text-emerald-950'
            }`}>
              {stats.completed}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusTab('MY_CREATED')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              statusTab === 'MY_CREATED'
                ? 'bg-[#003B3A] text-white shadow-xs'
                : 'bg-teal-50 text-teal-800 border border-teal-200/80 hover:bg-teal-50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Hoạt động do tôi tạo</span>
            <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
              statusTab === 'MY_CREATED' ? 'bg-white/20 text-white' : 'bg-teal-50 text-teal-800'
            }`}>
              {stats.myCreated}
            </span>
          </button>
        </div>
      </div>

      {/* =========================================================================
          MAIN ACTIVITIES CONTENT: GRID OR LIST
      ========================================================================= */}
      {loading ? (
        <div className="py-20 text-center bg-white rounded-3xl border border-slate-200 shadow-2xs">
          <div className="w-12 h-12 rounded-full border-4 border-teal-200 border-t-[#00A19A] animate-spin mx-auto mb-4" />
          <p className="text-sm font-bold text-slate-700">Đang tải danh sách hoạt động của lớp...</p>
          <p className="text-xs text-slate-400 mt-1">Hệ thống đang kết nối và tổng hợp tiến độ đánh giá</p>
        </div>
      ) : activities.length === 0 ? (
        /* Empty State */
        <div className="py-16 px-6 text-center bg-white rounded-3xl border border-dashed border-slate-300 shadow-2xs">
          <div className="w-16 h-16 rounded-2xl bg-teal-50 text-[#00A19A] flex items-center justify-center mx-auto mb-4 border border-teal-100">
            <Compass className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-black text-slate-800 mb-1">
            Không tìm thấy hoạt động trải nghiệm nào
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-6 leading-relaxed">
            {selectedClassId !== 'ALL'
              ? `Lớp ${currentClassObj?.className || ''} chưa có hoạt động nào được phân bổ hoặc tạo mới trong học kỳ này.`
              : 'Chưa có hoạt động trải nghiệm nào được gán với lớp của Thầy/Cô hoặc theo điều kiện lọc.'}
          </p>

          <button
            type="button"
            onClick={() => {
              if (selectedClassId && selectedClassId !== "ALL") {
                setCreateForm(prev => ({ ...prev, classId: selectedClassId }));
              }
              setShowCreateModal(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-[#003B3A] to-[#00A19A] hover:brightness-105 shadow-md shadow-teal-700/20 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={3} />
            <span>Tạo Hoạt Động Mới Cho Lớp</span>
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        /* ADAPTIVE HORIZONTAL CARD VIEW (2-col on desktop, full-width sleek card when only 1 item) */
        <div className={`grid gap-4 ${activities.length === 1 ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-2'}`}>
          {activities.map((act) => {
            const themeBadge = getThemeBadge(act.themeName);
            const evalBadge = getEvalModeBadge(act.evalMode);
            const classLabel = getTargetClassLabel(act);
            const targetCId = getTargetClassId(act);
            const progress = act.myClassProgress || {
              evaluatedStudents: 0,
              totalStudents: 0,
              percent: 0,
              status: 'DRAFT'
            };
            const isCompleted = progress.percent === 100 || act.status === 'COMPLETED';
            const hasStarted = progress.evaluatedStudents > 0;
            const implInfo = getClassImplInfo(act);
            const isNotDeployed = !isCompleted && implInfo.isNotDeployed;
            const isUpdatingThis = updatingImplId === act.id;

            return (
              <div
                key={act.id}
                className={`bg-white rounded-2xl border border-[#E2E8F0] border-l-4 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden ${
                  isCompleted
                    ? 'border-l-[#059669]'
                    : isNotDeployed
                    ? 'border-l-slate-400 bg-slate-50/30'
                    : hasStarted
                    ? 'border-l-[#00A19A]'
                    : 'border-l-[#003B3A]'
                }`}
              >
                {/* Card Top: Header & Compact 3-Col Metadata Grid */}
                <div className="p-5 pb-3.5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold border ${themeBadge.badgeCls}`}>
                          <Sparkles className="w-3 h-3" style={{ color: themeBadge.tagColor }} />
                          {themeBadge.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold text-[#003B3A] bg-[#F0FDFA] border border-[#99F6E4]">
                          {classLabel}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${evalBadge.cls}`}>
                          {evalBadge.label}
                        </span>
                        {act.isMyCreated && (
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 text-[#00736E] border border-teal-200">
                            Tôi tạo
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 leading-snug">
                        {act.name}
                      </h3>
                    </div>

                    <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-semibold text-slate-500 bg-slate-100 border border-slate-200 shrink-0">
                      {act.code || "HDTN"}
                    </span>
                  </div>

                  {/* Clean Horizontal Metadata Strip (No cramped truncation) */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs bg-[#F8FAFC] p-3 rounded-xl border border-[#E2E8F0]/80">
                    <div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        <span>Thời gian &amp; HK</span>
                      </div>
                      <div className="font-semibold text-amber-800 mt-0.5">
                        {act.timeRange || "Trong năm"} (HK {act.semester || 1})
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-slate-400" />
                        <span>Môn phối hợp</span>
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5 line-clamp-1" title={act.coopSubjectNames || act.integratedSubjects || "Tích hợp liên môn"}>
                        {act.coopSubjectNames || act.integratedSubjects || "Tích hợp liên môn"}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-slate-400" />
                        <span>Địa điểm</span>
                      </div>
                      <div className="font-medium text-slate-700 mt-0.5 line-clamp-1" title={act.location || "Theo kế hoạch lớp"}>
                        {act.location || "Theo kế hoạch lớp"}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1">
                        <User className="w-3 h-3 text-slate-400" />
                        <span>GVBM (TCM)</span>
                      </div>
                      <div className="font-semibold text-[#00736E] mt-0.5 line-clamp-1" title={act.leadTeacherName || act.subjectTeacherName || act.tcmOrSubjectLabel || "GVCN"}>
                        {act.leadTeacherName || act.subjectTeacherName || act.tcmOrSubjectLabel || "GVCN"}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Bottom: Progress & CTA */}
                <div className="p-5 pt-3 border-t border-slate-100 space-y-3 bg-white">
                  
                  {/* Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-black tabular-nums">
                      <span className="text-slate-700 flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        Tiến độ lớp:
                      </span>
                      {isNotDeployed ? (
                        <span className="text-slate-500 font-semibold">
                          Chưa triển khai ({progress.totalStudents || 0} HS)
                        </span>
                      ) : (
                        <span className={isCompleted ? 'text-emerald-700 font-black' : hasStarted ? 'text-sky-700 font-bold' : 'text-amber-700 font-bold'}>
                          {progress.evaluatedStudents}/{progress.totalStudents || 0} HS ({progress.percent}%)
                        </span>
                      )}
                    </div>

                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200/60">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          isCompleted
                            ? 'bg-emerald-500'
                            : isNotDeployed
                            ? 'bg-slate-300'
                            : hasStarted
                            ? 'bg-gradient-to-r from-[#003B3A] to-[#00A19A]'
                            : 'bg-amber-400'
                        }`}
                        style={{ width: isNotDeployed ? '100%' : `${Math.max(progress.percent, 3)}%` }}
                      />
                    </div>
                  </div>

                  {isNotDeployed && implInfo.reason && (
                    <div className="flex items-start gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80 text-[11px] text-slate-600">
                      <PauseCircle className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <span className="line-clamp-2">
                        <strong className="font-semibold text-slate-700">Lý do:</strong> {implInfo.reason}
                      </span>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between flex-wrap pt-1 gap-2">
                    <div className="flex items-center gap-1">
                      {isCompleted ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          Đã hoàn thành
                        </span>
                      ) : isNotDeployed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                          Chưa triển khai
                        </span>
                      ) : hasStarted ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                          <Clock className="w-3.5 h-3.5 text-sky-600" />
                          Đang đánh giá
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                          Chưa đánh giá
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto flex-wrap justify-end">
                      {act.isMyCreated && (
                        <button
                          type="button"
                          onClick={(e) => handleDeleteActivity(e, act)}
                          className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 transition-all cursor-pointer"
                          title="Xóa hoạt động này"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}

                      {isNotDeployed ? (
                        <button
                          type="button"
                          disabled={isUpdatingThis}
                          onClick={() => handleUpdateImplementationStatus(act, "DEPLOYED")}
                          className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-[#003B3A]/25 bg-white text-[#003B3A] hover:bg-teal-50 hover:border-[#00A19A] shadow-2xs flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw className={`w-3.5 h-3.5 ${isUpdatingThis ? 'animate-spin' : ''}`} />
                          <span>{isUpdatingThis ? "Đang cập nhật..." : "Mở lại triển khai"}</span>
                        </button>
                      ) : (
                        <>
                          {!isCompleted && !hasStarted && (
                            <button
                              type="button"
                              disabled={isUpdatingThis}
                              onClick={() => {
                                setNotDeployedModalAct(act);
                                setNotDeployedReason(implInfo.reason || "");
                              }}
                              className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 hover:border-slate-300 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                              title="Đánh dấu kế hoạch này chưa triển khai tại lớp"
                            >
                              <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                              <span>Chưa triển khai</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              const url = targetCId
                                ? `/teacher/experiential-activities/${act.id}?classId=${targetCId}`
                                : `/teacher/experiential-activities/${act.id}`;
                              router.push(url);
                            }}
                            className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all hover:brightness-105 cursor-pointer ${
                              isCompleted
                                ? 'bg-slate-800 hover:bg-slate-900 text-white'
                                : 'bg-gradient-to-r from-[#003B3A] to-[#00A19A] text-white shadow-teal-800/20'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{isCompleted ? "Xem & Sửa" : "Nhập kết quả"}</span>
                            <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* TABLE VIEW — SKY-LINE ACADEMIC LEDGER TABLE (Default) */
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse tabular-nums">
              <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                <tr className="text-[11px] font-semibold whitespace-nowrap">
                  <th className="py-3 px-3 w-10 text-center text-white font-semibold">STT</th>
                  <th className="py-3 px-3 min-w-[260px] text-white font-semibold">Hoạt động &amp; Chủ đề</th>
                  <th className="py-3 px-3 min-w-[125px] text-teal-100 font-semibold">Lớp &amp; Thời gian</th>
                  <th className="py-3 px-3 min-w-[150px] text-teal-100 font-semibold">Môn phối hợp</th>
                  <th className="py-3 px-3 min-w-[130px] text-teal-100 font-semibold">Địa điểm</th>
                  <th className="py-3 px-3 min-w-[135px] text-teal-100 font-semibold">GVBM (TCM)</th>
                  <th className="py-3 px-3 text-center text-teal-100 font-semibold">Hình thức ĐG</th>
                  <th className="py-3 px-3 min-w-[140px] text-[#5EEAD4] font-semibold">Tiến độ lớp</th>
                  <th className="py-3 px-3 text-center text-[#5EEAD4] font-semibold">Trạng thái</th>
                  <th className="py-3 px-3 text-right text-white font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                {activities.map((act, idx) => {
                  const themeBadge = getThemeBadge(act.themeName);
                  const evalBadge = getEvalModeBadge(act.evalMode);
                  const classLabel = getTargetClassLabel(act);
                  const targetCId = getTargetClassId(act);
                  const progress = act.myClassProgress || { evaluatedStudents: 0, totalStudents: 0, percent: 0 };
                  const isCompleted = progress.percent === 100 || act.status === 'COMPLETED';
                  const implInfo = getClassImplInfo(act);
                  const isNotDeployed = !isCompleted && implInfo.isNotDeployed;
                  const isUpdatingThis = updatingImplId === act.id;

                  return (
                    <tr key={act.id} className={`transition-colors ${isNotDeployed ? 'bg-slate-50/60 hover:bg-slate-100/60' : 'hover:bg-teal-50/30'}`}>
                      <td className="py-3.5 px-3 text-center font-bold text-slate-400">
                        {idx + 1}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-black text-slate-800 text-sm mb-1 hover:text-[#003B3A]">
                          {act.name}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${themeBadge.badgeCls}`}>
                            <Sparkles className="w-2.5 h-2.5" style={{ color: themeBadge.tagColor }} />
                            {themeBadge.name}
                          </span>
                          <span className="text-[10.5px] font-extrabold text-slate-400">
                            {act.code || "HDTN"}
                          </span>
                          {act.isMyCreated && (
                            <span className="px-1.5 py-0.2 rounded text-[10px] font-black bg-teal-50 text-teal-800">
                              ✨ Tôi tạo
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="font-extrabold text-[#003B3A] bg-teal-50 border border-teal-200 px-2 py-0.5 rounded-lg inline-block text-[11px] mb-0.5">
                          {classLabel}
                        </div>
                        <div className="text-[10.5px] font-bold text-amber-800">
                          {act.timeRange || "Trong năm"} (HK {act.semester || 1})
                        </div>
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-slate-700">
                        <div className="flex items-center gap-1">
                          <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[130px]" title={act.coopSubjectNames || act.integratedSubjects || "Tích hợp liên môn"}>
                            {act.coopSubjectNames || act.integratedSubjects || "Liên môn"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate max-w-[120px]" title={act.location || "Theo kế hoạch"}>
                            {act.location || "Theo kế hoạch"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1 font-semibold text-teal-800">
                          <User className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span className="truncate max-w-[120px]" title={act.leadTeacherName || act.subjectTeacherName || act.tcmOrSubjectLabel || "GVCN"}>
                            {act.leadTeacherName || act.subjectTeacherName || act.tcmOrSubjectLabel || "GVCN"}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${evalBadge.cls}`}>
                          {evalBadge.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 tabular-nums">
                        {isNotDeployed ? (
                          <div className="space-y-0.5">
                            <div className="text-[11px] font-semibold text-slate-600">Chưa triển khai</div>
                            {implInfo.reason && (
                              <div className="text-[10.5px] text-slate-500 truncate max-w-[160px]" title={implInfo.reason}>
                                {implInfo.reason}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-black">
                              <span className="text-slate-600">{progress.evaluatedStudents}/{progress.totalStudents || 0} HS</span>
                              <span className={isCompleted ? 'text-emerald-700' : 'text-[#00A19A]'}>
                                {progress.percent}%
                              </span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-[#00A19A]'}`}
                                style={{ width: `${progress.percent}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-center">
                        {isCompleted ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Đã hoàn thành
                          </span>
                        ) : isNotDeployed ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            Chưa triển khai
                          </span>
                        ) : progress.evaluatedStudents > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                            Đang đánh giá
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10.5px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            Chưa đánh giá
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {act.isMyCreated && (
                            <button
                              type="button"
                              onClick={(e) => handleDeleteActivity(e, act)}
                              className="p-1.5 text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                              title="Xóa hoạt động"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isNotDeployed ? (
                            <button
                              type="button"
                              disabled={isUpdatingThis}
                              onClick={() => handleUpdateImplementationStatus(act, "DEPLOYED")}
                              className="px-2.5 py-1.5 bg-white text-[#003B3A] border border-[#003B3A]/25 hover:bg-teal-50 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1 disabled:opacity-50"
                            >
                              <RotateCcw className={`w-3.5 h-3.5 ${isUpdatingThis ? 'animate-spin' : ''}`} />
                              <span>Mở lại</span>
                            </button>
                          ) : (
                            <>
                              {!isCompleted && progress.evaluatedStudents === 0 && (
                                <button
                                  type="button"
                                  disabled={isUpdatingThis}
                                  onClick={() => {
                                    setNotDeployedModalAct(act);
                                    setNotDeployedReason(implInfo.reason || "");
                                  }}
                                  className="px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-semibold rounded-xl cursor-pointer flex items-center gap-1 disabled:opacity-50 whitespace-nowrap"
                                >
                                  <PauseCircle className="w-3.5 h-3.5 text-slate-500" />
                                  <span>Chưa triển khai</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  const url = targetCId
                                    ? `/teacher/experiential-activities/${act.id}?classId=${targetCId}`
                                    : `/teacher/experiential-activities/${act.id}`;
                                  router.push(url);
                                }}
                                className="px-3 py-1.5 bg-gradient-to-r from-[#003B3A] to-[#00A19A] text-white text-xs font-bold rounded-xl shadow-2xs hover:brightness-105 cursor-pointer flex items-center gap-1 whitespace-nowrap"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>{isCompleted ? "Xem & Sửa" : "Nhập điểm"}</span>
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

      {/* =========================================================================
          MODAL TẠO HOẠT ĐỘNG TRẢI NGHIỆM CHO LỚP (SKY-LINE ACADEMIC LEDGER)
      ========================================================================= */}
      {showCreateModal && (() => {
        const targetClass = myClasses.find(c => c.id === createForm.classId) || myClasses[0];

        // 1. Nhận diện hồ sơ lớp: Khối, Cấp học (MN/TIEU_HOC/THCS/THPT), Hệ học (HE_S / SONG_NGU / QUOC_TE)
        const resolveClassProfile = (cls: any) => {
          const rawClassName = String(cls?.className || '').trim();
          const upperName = rawClassName.toUpperCase();
          const rawGrade = String(cls?.grade || '').trim();
          const gradeMatch = rawGrade.match(/\d+/) || rawClassName.match(/^(\d{1,2})\b/);
          const gradeNum = gradeMatch ? parseInt(gradeMatch[0], 10) : null;

          const rawLevel = String(cls?.level || '').toUpperCase();
          let levelCode: 'MN' | 'TIEU_HOC' | 'THCS' | 'THPT' = 'TIEU_HOC';
          if (rawLevel.includes('MAM') || rawLevel === 'MN' || (gradeNum === null && /tuổi|tháng|mầm|lá|chồi|mầm non/i.test(`${rawGrade} ${rawClassName}`))) {
            levelCode = 'MN';
          } else if (rawLevel.includes('THPT') || (gradeNum !== null && gradeNum >= 10)) {
            levelCode = 'THPT';
          } else if (rawLevel.includes('THCS') || (gradeNum !== null && gradeNum >= 6 && gradeNum <= 9)) {
            levelCode = 'THCS';
          } else if (rawLevel.includes('TIEU') || (gradeNum !== null && gradeNum >= 1 && gradeNum <= 5)) {
            levelCode = 'TIEU_HOC';
          }

          const levelLabelMap: Record<string, string> = {
            MN: 'Mầm non',
            TIEU_HOC: 'Tiểu học',
            THCS: 'THCS',
            THPT: 'THPT'
          };

          const rawProg = String(cls?.programType || cls?.system || cls?.program || '').toUpperCase();
          let programType: 'HE_S' | 'SONG_NGU' | 'QUOC_TE' = 'HE_S';
          if (
            rawProg.includes('QUOC_TE') || rawProg.includes('QT') || rawProg.includes('UK') ||
            /\b\d+UK\b|UK_|QUOC|GLOBAL/i.test(upperName)
          ) {
            programType = 'QUOC_TE';
          } else if (
            rawProg.includes('SONG_NGU') || rawProg.includes('INT') || rawProg.includes('HE_I') || rawProg.includes('SN') ||
            /INT|SN\b|HỆ I|\d+\.\d+I\b/i.test(upperName)
          ) {
            programType = 'SONG_NGU';
          } else {
            programType = 'HE_S';
          }

          const programLabelMap: Record<string, string> = {
            HE_S: 'Hệ S',
            SONG_NGU: 'Song ngữ',
            QUOC_TE: 'Quốc tế / Song ngữ'
          };

          const campusCode = cls?.campus?.campusCode || (rawClassName.includes('_') ? rawClassName.split('_').pop() : '') || '';

          return {
            gradeNum: gradeNum !== null ? String(gradeNum) : rawGrade,
            levelCode,
            levelLabel: levelLabelMap[levelCode],
            programType,
            programLabel: programLabelMap[programType],
            campusCode
          };
        };

        const classProfile = resolveClassProfile(targetClass);

        // Chuẩn hóa danh sách khối từ meta.grades (hỗ trợ "10", "K10", "K10 - K12", "Khối 12", ...)
        const extractCatalogGrades = (rawGrades: any): string[] => {
          const arr = Array.isArray(rawGrades) ? rawGrades : rawGrades ? [rawGrades] : [];
          const result = new Set<string>();
          arr.forEach((g: any) => {
            const s = String(g || '').trim();
            if (!s) return;
            const rangeMatch = s.match(/(\d{1,2})\s*[-–]\s*K?(\d{1,2})/i);
            if (rangeMatch) {
              const start = parseInt(rangeMatch[1], 10);
              const end = parseInt(rangeMatch[2], 10);
              for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
                result.add(String(i));
              }
              return;
            }
            const nums = s.match(/\d{1,2}/g);
            if (nums && nums.length > 0) {
              nums.forEach(n => result.add(String(parseInt(n, 10))));
            } else {
              result.add(s.toLowerCase());
            }
          });
          return Array.from(result);
        };

        const normalizeCatalogProgram = (meta: any, cat: any): 'HE_S' | 'SONG_NGU' | 'QUOC_TE' | 'ALL' => {
          const raw = String(meta?.programType || meta?.sheetCode || cat?.code || '').toUpperCase();
          if (raw.includes('QUOC_TE') || raw.includes('QT') || raw.includes('UK')) return 'QUOC_TE';
          if (raw.includes('SONG_NGU') || raw.includes('HE_I') || raw.includes('INT') || raw.includes('_I')) return 'SONG_NGU';
          if (raw.includes('HE_S') || raw.includes('_S') || raw.includes('THPTS') || raw.includes('THCSS') || raw.includes('THS') || raw.includes('MN')) return 'HE_S';
          return 'ALL';
        };

        const normalizeCatalogLevel = (meta: any, cat: any): string => {
          const raw = String(meta?.educationLevel || cat?.level || '').toUpperCase();
          if (raw.includes('MAM') || raw === 'MN') return 'MN';
          if (raw.includes('THPT')) return 'THPT';
          if (raw.includes('THCS')) return 'THCS';
          if (raw.includes('TIEU') || raw === 'TH') return 'TIEU_HOC';
          return '';
        };

        const matchesClassTarget = (cat: any) => {
          if (!targetClass) return true;
          const meta = cat.meta || {};
          const catGrades = extractCatalogGrades(meta.grades);
          const catLevel = normalizeCatalogLevel(meta, cat);
          const catLevelsArr: string[] = Array.isArray(meta.educationLevels)
            ? meta.educationLevels.map((lv: any) => normalizeCatalogLevel({ educationLevel: lv }, {})).filter(Boolean)
            : [];
          const catProg = normalizeCatalogProgram(meta, cat);
          const catProgsArr: string[] = Array.isArray(meta.programTypes)
            ? meta.programTypes.map((p: any) => normalizeCatalogProgram({ programType: p }, {})).filter((p: string) => p !== 'ALL')
            : [];

          // 1. Khớp Khối / Cấp học
          let levelGradeOk = true;
          if (classProfile.levelCode === 'MN') {
            levelGradeOk = catLevelsArr.length > 0
              ? catLevelsArr.includes('MN')
              : (catLevel === 'MN' || catLevel === '');
          } else {
            if (catGrades.length > 0 && classProfile.gradeNum) {
              levelGradeOk = catGrades.includes(String(classProfile.gradeNum));
            } else if (catLevelsArr.length > 0) {
              levelGradeOk = catLevelsArr.includes(classProfile.levelCode);
            } else if (catLevel) {
              levelGradeOk = catLevel === classProfile.levelCode;
            }
          }

          // 2. Khớp Hệ học
          let programOk = true;
          if (catProgsArr.length > 0) {
            if (classProfile.programType === 'HE_S') {
              programOk = catProgsArr.includes('HE_S');
            } else {
              programOk = catProgsArr.includes('SONG_NGU') || catProgsArr.includes('QUOC_TE');
            }
          } else if (catProg !== 'ALL') {
            if (classProfile.programType === 'HE_S') {
              programOk = catProg === 'HE_S';
            } else {
              programOk = catProg === 'SONG_NGU' || catProg === 'QUOC_TE';
            }
          }

          return levelGradeOk && programOk;
        };

        // Kiểm tra trùng hoạt động đã được gán cho lớp đang chọn (theo catalogId hoặc tên chuẩn hóa)
        const normalizeActivityNameKey = (s: string) =>
          String(s || '')
            .toLowerCase()
            .replace(/[–—\-:()]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const activitiesForTargetClass = rawActivities.filter(a => {
          if (!targetClass) return true;
          const tId = String(targetClass.id || '').trim();
          const tName = String(targetClass.className || '').trim().toLowerCase();
          if (a.myClassProgress?.classId === tId || String(a.myClassProgress?.className || '').toLowerCase() === tName) return true;
          if (a.myAssignedClass?.classId === tId || String(a.myAssignedClass?.className || '').toLowerCase() === tName) return true;
          if (Array.isArray(a.assignedClasses)) {
            return a.assignedClasses.some((c: any) => c.classId === tId || String(c.className || '').toLowerCase() === tName);
          }
          return true;
        });

        const findDuplicateForTargetClass = (candidateName: string, candidateCatalogId?: string) => {
          const normCandidate = normalizeActivityNameKey(candidateName);
          if (!normCandidate && !candidateCatalogId) return null;
          return activitiesForTargetClass.find(a => {
            if (candidateCatalogId && a.catalogId && a.catalogId === candidateCatalogId) return true;
            if (normCandidate) {
              if (normalizeActivityNameKey(a.name) === normCandidate) return true;
              if (a.catalogName && normalizeActivityNameKey(a.catalogName) === normCandidate) return true;
            }
            return false;
          }) || null;
        };

        const currentDuplicateAct = findDuplicateForTargetClass(createForm.name, createForm.catalogId);

        const matchedClassCatalogs = catalogActivities.filter(matchesClassTarget);

        const baseCatalogPool = catalogScopeMode === 'MATCH_CLASS' ? matchedClassCatalogs : catalogActivities;

        const filteredCatalogs = baseCatalogPool.filter(cat => {
          const meta = cat.meta || {};

          if (catalogCategoryFilter !== 'ALL') {
            const catType = meta.activityCategory || 'TRAI_NGHIEM_DU_AN';
            if (catType !== catalogCategoryFilter) return false;
          }

          if (catalogMonthFilter !== 'ALL') {
            const timeInfo = formatTimeFrameAndSemester(meta.timeFrame, '2026-2027', meta.semester);
            if (catalogMonthFilter === 'OTHER') {
              if (timeInfo.month !== null) return false;
            } else if (timeInfo.month !== parseInt(catalogMonthFilter, 10)) {
              return false;
            }
          }

          if (catalogSearch.trim()) {
            const q = catalogSearch.toLowerCase().trim();
            const matchesText =
              cat.name.toLowerCase().includes(q) ||
              (cat.code && cat.code.toLowerCase().includes(q)) ||
              (meta.themeName && meta.themeName.toLowerCase().includes(q)) ||
              (meta.primarySubjectName && meta.primarySubjectName.toLowerCase().includes(q)) ||
              (meta.integratedSubjects && meta.integratedSubjects.toLowerCase().includes(q));
            return matchesText;
          }
          return true;
        });

        const selectCatalogItem = (cat: any) => {
          const meta = cat.meta || {};
          setSelectedCatalogId(cat.id);
          setCreateSource('CATALOG');
          setCreateForm(prev => ({
            ...prev,
            name: cat.name,
            catalogId: cat.id,
            themeName: meta.themeName || cat.theme?.name || "Văn hóa – Truyền thống",
            educationalContent: meta.educationalContent || meta.learningOutcomes || "",
            integratedSubjects: meta.coopSubjectNames || meta.integratedSubjects || meta.primarySubjectName || "",
            location: meta.expectedLocation || "Theo kế hoạch của lớp",
            leadTeacherName: meta.subjectTeacherName || meta.cthsTeacherName || "",
            activityTypeId: meta.activityCategory === 'HOAT_DONG_SU_KIEN' ? 'SU_KIEN' : (meta.activityTypeId || "THAM_QUAN"),
            evalMode: meta.evalConfig?.mode || "ROLE_BASED",
            criteria: meta.evalConfig?.criteria || [],
            semester: Number(meta.semester) || 1,
            timeRange: meta.timeFrame || "Trong năm học",
            objectives: meta.learningOutcomes || meta.educationalContent || ""
          }));
        };

        const switchToCustomNew = () => {
          setCreateSource('CUSTOM');
          setSelectedCatalogId('');
          setCreateForm(prev => ({
            ...prev,
            catalogId: '',
            name: prev.catalogId ? '' : prev.name
          }));
        };

        const formatProgramPill = (meta: any, cat: any) => {
          const p = normalizeCatalogProgram(meta, cat);
          if (p === 'QUOC_TE') return { label: 'Quốc tế', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
          if (p === 'SONG_NGU') return { label: 'Song ngữ', cls: 'bg-teal-50 text-[#00736E] border-teal-200' };
          return { label: 'Hệ S', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
        };

        const formatLevelPill = (meta: any, cat: any) => {
          const lv = normalizeCatalogLevel(meta, cat);
          if (lv === 'MN') return 'Mầm non';
          if (lv === 'TIEU_HOC') return 'Tiểu học';
          if (lv === 'THCS') return 'THCS';
          if (lv === 'THPT') return 'THPT';
          return '';
        };

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-[2px]">
            <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full overflow-hidden border border-[#E2E8F0] flex flex-col max-h-[92vh]">

              {/* Modal Header — Sky-Line Academic Ledger */}
              <div className="bg-gradient-to-r from-[#003B3A] via-[#005B58] to-[#008B85] px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <Compass className="w-5 h-5 text-[#5EEAD4]" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base sm:text-lg font-bold text-white truncate">
                      Thêm hoạt động cho lớp &amp; Đánh giá vai trò học sinh
                    </h2>
                    <p className="text-xs text-teal-100 truncate">
                      Tự động lọc Danh mục hoạt động &amp; sự kiện theo đúng Khối, Cấp học và Hệ học của lớp — hoặc thêm mới bổ sung.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                  aria-label="Đóng"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Class Context Bar + Mode Switcher */}
              <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-4 h-4 text-[#00736E]" />
                    <span className="text-xs font-semibold text-slate-600">Lớp áp dụng:</span>
                    <select
                      value={createForm.classId}
                      onChange={e => {
                        setCreateForm({ ...createForm, classId: e.target.value });
                        setSelectedCatalogId('');
                      }}
                      className="text-xs px-3 py-1.5 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden font-bold bg-white text-[#003B3A] cursor-pointer"
                    >
                      {myClasses.map(c => (
                        <option key={c.id} value={c.id}>
                          Lớp {c.className} {c.isHomeroom ? "(GVCN)" : "(GVBM)"}
                        </option>
                      ))}
                    </select>
                  </div>

                  {targetClass && (
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold">
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-slate-700">
                        Khối {classProfile.gradeNum || '—'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#E2E8F0] text-slate-700">
                        {classProfile.levelLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[#003B3A]">
                        {classProfile.programLabel}
                      </span>
                      {classProfile.campusCode && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                          {classProfile.campusCode}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* Segmented Mode Control */}
                <div className="inline-flex bg-white p-1 rounded-xl border border-[#E2E8F0] text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setCreateSource('CATALOG')}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                      createSource === 'CATALOG'
                        ? 'bg-[#003B3A] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Chọn từ danh mục</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                      createSource === 'CATALOG' ? 'bg-white/20 text-white' : 'bg-teal-50 text-[#00736E]'
                    }`}>
                      {matchedClassCatalogs.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={switchToCustomNew}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
                      createSource === 'CUSTOM'
                        ? 'bg-[#003B3A] text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm mới bổ sung</span>
                  </button>
                </div>
              </div>

              {/* Modal Body — 2-Column Visual Workspace with Independent Scroll */}
              <form onSubmit={handleCreateActivity} className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className={`flex-1 min-h-0 grid grid-cols-1 ${createSource === 'CATALOG' ? 'lg:grid-cols-12' : ''} divide-y lg:divide-y-0 lg:divide-x divide-[#E2E8F0] overflow-y-auto lg:overflow-hidden`}>

                  {/* LEFT PANE: SMART CATALOG PICKER MATCHED TO CLASS */}
                  {createSource === 'CATALOG' && (
                    <div className="lg:col-span-5 p-4 sm:p-5 bg-[#F8FAFC]/60 flex flex-col gap-3 lg:min-h-0 lg:overflow-hidden">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                          <Layers className="w-4 h-4 text-[#00A19A]" />
                          <span>Danh mục Hoạt động &amp; Sự kiện</span>
                        </h3>

                        {/* Scope toggle: Phù hợp lớp vs Toàn trường */}
                        <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-white p-0.5 text-[11px] font-semibold">
                          <button
                            type="button"
                            onClick={() => setCatalogScopeMode('MATCH_CLASS')}
                            className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                              catalogScopeMode === 'MATCH_CLASS'
                                ? 'bg-[#003B3A] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Phù hợp lớp ({matchedClassCatalogs.length})
                          </button>
                          <button
                            type="button"
                            onClick={() => setCatalogScopeMode('ALL_SCHOOL')}
                            className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                              catalogScopeMode === 'ALL_SCHOOL'
                                ? 'bg-[#003B3A] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Tất cả ({catalogActivities.length})
                          </button>
                        </div>
                      </div>

                      {/* Filter row: Category + Month + Search */}
                      <div className="space-y-2">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {[
                            { id: 'ALL', label: 'Tất cả' },
                            { id: 'HOAT_DONG_SU_KIEN', label: 'Sự kiện' },
                            { id: 'TRAI_NGHIEM_DU_AN', label: 'Trải nghiệm / Dự án' }
                          ].map(tab => (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setCatalogCategoryFilter(tab.id as any)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                catalogCategoryFilter === tab.id
                                  ? 'bg-teal-50 text-[#003B3A] border-[#00A19A]'
                                  : 'bg-white text-slate-600 border-[#E2E8F0] hover:bg-slate-50'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}

                          <select
                            value={catalogMonthFilter}
                            onChange={e => setCatalogMonthFilter(e.target.value)}
                            className="ml-auto text-[11px] font-semibold text-slate-700 bg-white border border-[#E2E8F0] rounded-lg px-2 py-1 focus:outline-hidden focus:border-[#00A19A] cursor-pointer"
                          >
                            <option value="ALL">Tất cả tháng</option>
                            <optgroup label="Học kỳ 1">
                              <option value="8">Tháng 8</option>
                              <option value="9">Tháng 9</option>
                              <option value="10">Tháng 10</option>
                              <option value="11">Tháng 11</option>
                              <option value="12">Tháng 12</option>
                              <option value="1">Tháng 1</option>
                            </optgroup>
                            <optgroup label="Học kỳ 2">
                              <option value="2">Tháng 2</option>
                              <option value="3">Tháng 3</option>
                              <option value="4">Tháng 4</option>
                              <option value="5">Tháng 5</option>
                              <option value="6">Tháng 6</option>
                              <option value="7">Tháng 7</option>
                            </optgroup>
                          </select>
                        </div>

                        <div className="relative">
                          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={catalogSearch}
                            onChange={e => setCatalogSearch(e.target.value)}
                            placeholder="Tìm tên hoạt động, mã, chủ đề, môn học..."
                            className="w-full pl-8 pr-7 py-1.5 rounded-xl border border-[#E2E8F0] text-xs focus:outline-hidden focus:border-[#00A19A] bg-white"
                          />
                          {catalogSearch && (
                            <button
                              type="button"
                              onClick={() => setCatalogSearch('')}
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Catalog List */}
                      <div className="flex-1 min-h-[240px] lg:min-h-0 overflow-y-auto space-y-2 pr-1">
                        {loadingCatalogs ? (
                          <div className="py-12 text-center bg-white rounded-xl border border-[#E2E8F0] text-slate-500 flex flex-col items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-[#00A19A]" />
                            <span className="text-xs">Đang tải danh mục hoạt động...</span>
                          </div>
                        ) : filteredCatalogs.length === 0 ? (
                          <div className="p-5 text-center bg-white rounded-xl border border-dashed border-slate-300 space-y-2.5">
                            <p className="font-semibold text-xs text-slate-700">
                              Chưa có danh mục phù hợp với Lớp {targetClass?.className} ({classProfile.levelLabel} · {classProfile.programLabel})
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Thầy/Cô có thể mở rộng xem tất cả danh mục toàn trường hoặc thêm mới bổ sung hoạt động riêng cho lớp.
                            </p>
                            <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
                              {catalogScopeMode === 'MATCH_CLASS' && (
                                <button
                                  type="button"
                                  onClick={() => setCatalogScopeMode('ALL_SCHOOL')}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2E8F0] bg-slate-50 text-slate-700 hover:bg-slate-100 cursor-pointer"
                                >
                                  Xem tất cả ({catalogActivities.length})
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={switchToCustomNew}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#003B3A] text-white hover:bg-[#005250] cursor-pointer inline-flex items-center gap-1"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Thêm mới bổ sung</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          filteredCatalogs.map(cat => {
                            const meta = cat.meta || {};
                            const isSelected = createForm.catalogId === cat.id || selectedCatalogId === cat.id;
                            const progPill = formatProgramPill(meta, cat);
                            const lvLabel = formatLevelPill(meta, cat);
                            const isEvent = meta.activityCategory === 'HOAT_DONG_SU_KIEN';
                            const dupAct = findDuplicateForTargetClass(cat.name, cat.id);
                            const isAlreadyInClass = Boolean(dupAct);
                            const gradeDisplay = Array.isArray(meta.grades) && meta.grades.length > 0
                              ? (meta.grades.length > 2 ? `K${meta.grades[0]}–K${meta.grades[meta.grades.length - 1]}`.replace(/KK/g, 'K') : meta.grades.join(', '))
                              : '';

                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => selectCatalogItem(cat)}
                                className={`w-full text-left p-3 rounded-xl transition-all cursor-pointer border space-y-1.5 ${
                                  isSelected
                                    ? isAlreadyInClass
                                      ? 'bg-rose-50/70 border-[#E11D48] ring-1 ring-[#E11D48]/30 shadow-2xs'
                                      : 'bg-[#F0FDFA] border-[#00A19A] ring-1 ring-[#00A19A]/40 shadow-2xs'
                                    : isAlreadyInClass
                                    ? 'bg-rose-50/30 hover:bg-rose-50/60 border-rose-200/80'
                                    : 'bg-white hover:bg-slate-50 border-[#E2E8F0]'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <span className="font-bold text-xs text-slate-900 leading-snug line-clamp-2">
                                    {cat.name}
                                  </span>
                                  {isSelected && (
                                    <span className="shrink-0 w-5 h-5 rounded-full bg-[#00A19A] text-white flex items-center justify-center">
                                      <Check className="w-3 h-3" strokeWidth={3} />
                                    </span>
                                  )}
                                </div>

                                {/* Badges: Đối tượng, Cấp học, Hệ học, Loại hình */}
                                <div className="flex flex-wrap items-center gap-1 text-[10.5px] font-semibold">
                                  {cat.code && (
                                    <span className="font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                      {cat.code}
                                    </span>
                                  )}
                                  {gradeDisplay && (
                                    <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700">
                                      {gradeDisplay}
                                    </span>
                                  )}
                                  {lvLabel && (
                                    <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 border border-blue-200/70">
                                      {lvLabel}
                                    </span>
                                  )}
                                  <span className={`px-1.5 py-0.2 rounded border ${progPill.cls}`}>
                                    {progPill.label}
                                  </span>
                                  <span className={`px-1.5 py-0.2 rounded border ${
                                    isEvent
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}>
                                    {isEvent ? 'Sự kiện' : 'Trải nghiệm'}
                                  </span>
                                  {isAlreadyInClass && (
                                    <span className="px-1.5 py-0.2 rounded bg-rose-100 text-[#E11D48] border border-rose-200">
                                      Đã gán lớp
                                    </span>
                                  )}
                                </div>

                                {/* Sub-meta: Theme, Subject, Time */}
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                                  {meta.themeName && <span className="text-[#00736E] font-medium">{meta.themeName}</span>}
                                  {meta.primarySubjectName && <span>• {meta.primarySubjectName}</span>}
                                  {meta.timeFrame && <span>• {meta.timeFrame}</span>}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>

                      {/* Quick CTA to add custom activity */}
                      <button
                        type="button"
                        onClick={switchToCustomNew}
                        className="w-full py-2 px-3 rounded-xl border border-dashed border-[#00A19A]/60 bg-white hover:bg-[#F0FDFA] text-xs font-semibold text-[#003B3A] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#00A19A]" />
                        <span>Chưa có trong danh mục? Thêm mới bổ sung cho lớp</span>
                      </button>
                    </div>
                  )}

                  {/* RIGHT PANE: ACTIVITY DETAILS & STUDENT ROLE EVALUATION */}
                  <div className={`${createSource === 'CATALOG' ? 'lg:col-span-7' : 'col-span-1'} p-5 space-y-3.5 text-xs lg:overflow-y-auto`}>

                    {/* Duplicate Warning Banner (Blocks creating duplicate for same class) */}
                    {currentDuplicateAct && (
                      <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-start gap-2 min-w-0">
                          <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#9F1239]">
                              Hoạt động này đã được gán cho lớp {targetClass?.className}
                            </div>
                            <p className="text-[11px] text-rose-800/90 mt-0.5">
                              Hệ thống chặn tạo trùng lặp. Thầy/Cô có thể mở ngay bảng đánh giá hiện có hoặc chọn hoạt động khác.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowCreateModal(false);
                            const url = targetClass?.id
                              ? `/teacher/experiential-activities/${currentDuplicateAct.id}?classId=${targetClass.id}`
                              : `/teacher/experiential-activities/${currentDuplicateAct.id}`;
                            router.push(url);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#E11D48] hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 inline-flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <span>Mở bảng đánh giá</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Source Indicator Banner */}
                    {!currentDuplicateAct && (createSource === 'CATALOG' && createForm.catalogId ? (
                      <div className="px-3.5 py-2.5 rounded-xl bg-[#F0FDFA] border border-[#99F6E4] flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                          <span className="text-xs font-semibold text-[#003B3A] truncate">
                            Đã chọn từ Danh mục chuẩn — Thầy/Cô có thể tinh chỉnh thông tin trước khi lưu.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={switchToCustomNew}
                          className="text-[11px] font-semibold text-[#00736E] hover:underline shrink-0 cursor-pointer"
                        >
                          Nhập mới
                        </button>
                      </div>
                    ) : createSource === 'CUSTOM' ? (
                      <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#00A19A]" />
                            <span>Thêm mới hoạt động bổ sung cho lớp {targetClass?.className}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setCreateSource('CATALOG')}
                            className="text-[11px] font-semibold text-[#00736E] hover:underline cursor-pointer"
                          >
                            ← Quay lại Danh mục ({matchedClassCatalogs.length})
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {SAMPLE_PRESETS.map((preset, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setCreateForm(prev => ({
                                  ...prev,
                                  name: preset.name,
                                  catalogId: "",
                                  themeName: preset.themeName,
                                  educationalContent: preset.educationalContent,
                                  integratedSubjects: preset.integratedSubjects,
                                  location: preset.location,
                                  leadTeacherName: preset.leadTeacherName,
                                  activityTypeId: preset.activityTypeId,
                                  evalMode: preset.evalMode
                                }));
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-teal-50 border border-[#E2E8F0] hover:border-[#00A19A] text-slate-700 rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                            >
                              {preset.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200 flex items-center gap-2 text-xs text-amber-900">
                        <Info className="w-4 h-4 text-[#D97706] shrink-0" />
                        <span>Chọn một hoạt động ở cột bên trái để tự động điền thông tin, hoặc bấm <strong>Thêm mới bổ sung</strong>.</span>
                      </div>
                    ))}

                    {/* Tên hoạt động & Chủ đề */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Tên hoạt động trải nghiệm <span className="text-[#E11D48]">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="Chọn từ danh mục bên trái hoặc nhập tên hoạt động mới..."
                          value={createForm.name}
                          onChange={e => setCreateForm({ ...createForm, name: e.target.value })}
                          className={`w-full text-xs px-3 py-2 rounded-xl border focus:outline-hidden font-semibold text-slate-900 bg-white ${
                            currentDuplicateAct
                              ? 'border-[#E11D48] ring-1 ring-rose-200 focus:border-[#E11D48]'
                              : 'border-[#CBD5E1] focus:border-[#00A19A]'
                          }`}
                        />
                        {currentDuplicateAct && (
                          <p className="text-[11px] text-[#E11D48] font-medium mt-1">
                            Tên hoạt động bị trùng với kế hoạch đã gán cho lớp {targetClass?.className}.
                          </p>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Chủ đề giáo dục
                        </label>
                        <select
                          value={createForm.themeName}
                          onChange={e => setCreateForm({ ...createForm, themeName: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden font-semibold bg-white cursor-pointer"
                        >
                          {educationalThemes.map(t => (
                            <option key={t.id || t.code} value={t.name}>{t.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Thời gian, Học kỳ & Địa điểm */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Học kỳ</label>
                        <select
                          value={createForm.semester}
                          onChange={e => setCreateForm({ ...createForm, semester: Number(e.target.value) })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden font-semibold bg-white cursor-pointer"
                        >
                          <option value={1}>Học kỳ 1</option>
                          <option value={2}>Học kỳ 2</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Thời gian dự kiến</label>
                        <input
                          type="text"
                          placeholder="Ví dụ: Tháng 10/2026"
                          value={createForm.timeRange}
                          onChange={e => setCreateForm({ ...createForm, timeRange: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Địa điểm</label>
                        <input
                          type="text"
                          placeholder="Tại lớp, Bảo tàng, Sân trường..."
                          value={createForm.location}
                          onChange={e => setCreateForm({ ...createForm, location: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden bg-white"
                        />
                      </div>
                    </div>

                    {/* Môn phối hợp & GVBM Phụ trách */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Môn phối hợp / Tích hợp
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: Lịch sử & Địa lí, Mỹ thuật, Tiếng Anh..."
                          value={createForm.integratedSubjects}
                          onChange={e => setCreateForm({ ...createForm, integratedSubjects: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          GVBM / TCM phối hợp
                        </label>
                        <input
                          type="text"
                          placeholder="Ví dụ: TCM Khoa học Xã hội..."
                          value={createForm.leadTeacherName}
                          onChange={e => setCreateForm({ ...createForm, leadTeacherName: e.target.value })}
                          className="w-full text-xs px-3 py-2 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden bg-white"
                        />
                      </div>
                    </div>

                    {/* Nội dung giáo dục */}
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nội dung giáo dục &amp; Yêu cầu cần đạt
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Mô tả ngắn gọn nội dung trọng tâm, kỹ năng rèn luyện hoặc sản phẩm dự kiến..."
                        value={createForm.educationalContent}
                        onChange={e => setCreateForm({ ...createForm, educationalContent: e.target.value })}
                        className="w-full text-xs p-2.5 rounded-xl border border-[#CBD5E1] focus:border-[#00A19A] focus:outline-hidden resize-none bg-white"
                      />
                    </div>

                    {/* HÌNH THỨC ĐÁNH GIÁ HỌC SINH — SKY-LINE ACADEMIC LEDGER */}
                    <div className="p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                          <Award className="w-4 h-4 text-[#00A19A]" />
                          <span>Hình thức đánh giá học sinh trong lớp</span>
                        </span>
                        <span className="text-[11px] font-medium text-slate-500">
                          Đồng bộ Hồ sơ năng lực cuối năm
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        {[
                          {
                            id: 'ROLE_BASED',
                            title: 'Theo 6 vai trò',
                            desc: 'Khuyên dùng cho GVCN',
                            Icon: Users
                          },
                          {
                            id: 'CRITERIA',
                            title: 'Rubric 4 mức',
                            desc: 'Theo tiêu chí năng lực',
                            Icon: BarChart3
                          },
                          {
                            id: 'PARTICIPATION_ONLY',
                            title: 'Điểm danh',
                            desc: 'Ghi nhận tham gia',
                            Icon: CheckCircle2
                          }
                        ].map(opt => {
                          const active = createForm.evalMode === opt.id;
                          const IconComp = opt.Icon;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setCreateForm({ ...createForm, evalMode: opt.id })}
                              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col gap-1.5 ${
                                active
                                  ? 'bg-[#F0FDFA] border-[#003B3A] ring-1 ring-[#003B3A]/20 shadow-2xs'
                                  : 'bg-white border-[#E2E8F0] hover:border-[#00A19A]/60 hover:bg-slate-50/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  active
                                    ? 'bg-[#003B3A] text-[#5EEAD4]'
                                    : 'bg-slate-100 text-slate-500'
                                }`}>
                                  <IconComp className="w-3.5 h-3.5" />
                                </span>
                                <span className={`w-4 h-4 rounded-full flex items-center justify-center border shrink-0 ${
                                  active
                                    ? 'bg-[#003B3A] border-[#003B3A] text-white'
                                    : 'border-slate-300 bg-white'
                                }`}>
                                  {active && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                                </span>
                              </div>
                              <div>
                                <div className={`text-xs font-bold leading-tight whitespace-nowrap ${active ? 'text-[#003B3A]' : 'text-slate-800'}`}>
                                  {opt.title}
                                </div>
                                <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                                  {opt.desc}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* Dynamic Preview Panel for Selected Evaluation Mode */}
                      {createForm.evalMode === 'ROLE_BASED' && (
                        <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#003B3A]">
                              6 vai trò học sinh áp dụng đánh giá
                            </span>
                            <span className="text-[10.5px] font-medium text-[#00736E]">
                              Chuẩn hệ thống Sky-Line
                            </span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {STUDENT_ROLES.map(role => (
                              <div
                                key={role.id}
                                className="flex items-start gap-2 px-2.5 py-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]/90"
                                title={role.desc}
                              >
                                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#003B3A] text-[#5EEAD4] shrink-0 tabular-nums mt-0.5">
                                  {role.code}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[11.5px] font-semibold text-slate-800 leading-tight truncate">
                                    {role.name}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 leading-tight truncate mt-0.5">
                                    {role.desc}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {createForm.evalMode === 'CRITERIA' && (
                        <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#003B3A]">
                              Thang đánh giá 4 mức chuẩn
                            </span>
                            {Array.isArray(createForm.criteria) && createForm.criteria.length > 0 && (
                              <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-[#00736E] border border-teal-200 tabular-nums">
                                {createForm.criteria.length} tiêu chí từ danh mục
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                            {[
                              { label: 'Cần hỗ trợ', dot: 'bg-[#D97706]', cls: 'bg-amber-50/70 text-amber-800 border-amber-200' },
                              { label: 'Đạt', dot: 'bg-sky-600', cls: 'bg-sky-50/70 text-sky-800 border-sky-200' },
                              { label: 'Tốt', dot: 'bg-[#00A19A]', cls: 'bg-teal-50/70 text-[#00736E] border-teal-200' },
                              { label: 'Xuất sắc', dot: 'bg-[#059669]', cls: 'bg-emerald-50/70 text-emerald-800 border-emerald-200' }
                            ].map(lv => (
                              <div key={lv.label} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${lv.cls}`}>
                                <span className={`w-2 h-2 rounded-full shrink-0 ${lv.dot}`} />
                                <span>{lv.label}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {createForm.evalMode === 'PARTICIPATION_ONLY' && (
                        <div className="rounded-xl bg-white border border-[#E2E8F0] p-3 space-y-2">
                          <div className="text-[11px] font-semibold text-[#003B3A]">
                            Trạng thái điểm danh &amp; ghi nhận tham gia
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              { label: 'Có mặt (Đạt)', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                              { label: 'Vắng có phép', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
                              { label: 'Vắng không phép', cls: 'bg-rose-50 text-[#E11D48] border-rose-200' },
                              { label: 'Miễn tham gia', cls: 'bg-slate-100 text-slate-700 border-slate-200' }
                            ].map(st => (
                              <span key={st.label} className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${st.cls}`}>
                                {st.label}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Modal Footer Actions */}
                <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                  <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
                    <span>
                      Lớp: <strong className="text-[#003B3A]">{targetClass?.className || 'Chưa chọn'}</strong>
                    </span>
                    <span>•</span>
                    <span className="text-[#00736E] font-medium">
                      {createForm.catalogId ? 'Liên kết Danh mục chuẩn' : 'Hoạt động bổ sung mới'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <button
                      type="button"
                      onClick={() => setShowCreateModal(false)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
                    >
                      Hủy bỏ
                    </button>

                    <button
                      type="submit"
                      disabled={creating || !createForm.name.trim() || Boolean(currentDuplicateAct)}
                      className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#003B3A] hover:bg-[#005250] shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                      {creating ? (
                        <>
                          <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          <span>Đang khởi tạo...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-4 h-4" strokeWidth={2.5} />
                          <span>Tạo &amp; Mở bảng đánh giá học sinh</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* =========================================================================
          MODAL ĐÁNH DẤU KẾ HOẠCH CHƯA TRIỂN KHAI (DÀNH CHO GVCN)
      ========================================================================= */}
      {notDeployedModalAct && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-lg overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-[#E2E8F0] border-l-4 border-l-[#003B3A] flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#003B3A] flex items-center gap-2">
                  <PauseCircle className="w-4 h-4 text-[#00A19A]" />
                  <span>Xác nhận kế hoạch chưa triển khai</span>
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Lớp <span className="font-semibold text-[#003B3A]">{getTargetClassLabel(notDeployedModalAct)}</span> · {notDeployedModalAct.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNotDeployedModalAct(null);
                  setNotDeployedReason("");
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-slate-600 leading-relaxed">
                Kế hoạch sẽ được chuyển sang trạng thái <strong className="text-slate-800">Chưa triển khai</strong> và tạm không tính vào mục <strong className="text-amber-700">Cần nhập kết quả</strong>. Thầy/Cô có thể bấm <strong className="text-[#003B3A]">Mở lại triển khai</strong> bất cứ lúc nào khi lớp tổ chức hoạt động.
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Chọn nhanh lý do (không bắt buộc)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {NOT_DEPLOYED_REASON_CHIPS.map((chip) => {
                    const isSelected = notDeployedReason === chip;
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setNotDeployedReason(isSelected ? "" : chip)}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#003B3A] text-white border-[#003B3A]"
                            : "bg-white text-slate-700 border-[#E2E8F0] hover:border-[#00A19A] hover:bg-teal-50/40"
                        }`}
                      >
                        {chip}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Ghi chú thêm cho nhà trường / lớp
                </label>
                <textarea
                  rows={3}
                  value={notDeployedReason}
                  onChange={(e) => setNotDeployedReason(e.target.value)}
                  placeholder="Ví dụ: Lớp dự kiến tổ chức vào tuần 2 tháng 11 sau kỳ kiểm tra giữa kỳ..."
                  maxLength={300}
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs text-slate-800 focus:outline-hidden focus:border-[#00A19A] resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-[#E2E8F0] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setNotDeployedModalAct(null);
                  setNotDeployedReason("");
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={updatingImplId === notDeployedModalAct.id}
                onClick={() =>
                  handleUpdateImplementationStatus(
                    notDeployedModalAct,
                    "NOT_DEPLOYED",
                    notDeployedReason
                  )
                }
                className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-[#003B3A] hover:bg-[#005250] transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                <span>
                  {updatingImplId === notDeployedModalAct.id
                    ? "Đang lưu..."
                    : "Xác nhận chưa triển khai"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
