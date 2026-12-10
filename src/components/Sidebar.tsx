"use client"
import { Activity, useState, useEffect, Suspense } from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { signOut } from "next-auth/react"
import {
  Award,
  LogOut,
  LayoutDashboard,
  MessageSquare,
  ClipboardList,
  GraduationCap,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Bell,
  Calendar,
  QrCode,
  Search
} from "lucide-react"
import { APP_CATEGORIES } from "@/config/modules"
import {
  SIDEBAR_TRANSLATIONS,
  SupportedLanguage,
  getCategoryName,
  getModuleName
} from "@/config/sidebarTranslations"
import { VietnamFlag, UKFlag } from "@/components/LanguageSwitcher"
import {
  TeacherNav,
  useTeacherNavGroupPrefs,
  isAnyTeacherNavGroupOpen,
  setAllTeacherNavGroups,
} from "@/components/teacher-nav/TeacherNav"

interface SidebarProps {
  role: "ADMIN" | "TEACHER" | "PARENT"
  permissionModules?: string[]
  actualRole?: string
  taskCount?: number
  isTTCM?: boolean
  isGVCN?: boolean
  isPreschoolTeacher?: boolean
  assignedSpecialSubjects?: string[]
  hasSkylineJourneyAccess?: boolean
  hasCtqtAccess?: boolean
}

/** Bỏ tiền tố đánh số kiểu "1. " / "2.1 " khỏi nhãn menu (giữ "Bước N."). */
const stripOrdinal = (label: string) => label.replace(/^\d+(\.\d+)*\.?\s+(?=\S)/, "")

function SidebarContent({ role, permissionModules, actualRole, taskCount = 0, isTTCM = false, isGVCN = false, isPreschoolTeacher = false, assignedSpecialSubjects, hasSkylineJourneyAccess = false, hasCtqtAccess = false }: SidebarProps) {
  const rawPathname = usePathname()
  const pathname = rawPathname || ""
  const searchParams = useSearchParams()
  const typeParam = searchParams?.get("type")
  const subjectParam = searchParams?.get("subject")?.toUpperCase()
  const normalizedRole = (actualRole || "").toUpperCase().trim()
  const isSuperAdmin = ["ADMIN", "SUPER_ADMIN", "SUPERADMIN", "ADMINISTRATOR"].includes(normalizedRole)
  const isGiaoVu = ["GIAO_VU", "GIAO_VU_CS", "GVU"].some(r => normalizedRole.includes(r))
  const isTuVan = ["TVAN", "TU_VAN", "TVTS", "TUYEN_SINH"].some(r => normalizedRole.includes(r))
  const isKtdbcl = ["KHAO_THI", "KT_DBCL", "KTDBCL", "TB_DHCM", "BAN_DHCM", "DBCL"].some(r => normalizedRole.includes(r))
  const isGDCS = !isGiaoVu && (["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "BGH", "BGH_CS", "BGH_MN", "BGH MN", "BGH_MAM_NON"].some(r => normalizedRole.includes(r)) || normalizedRole.includes("GDCS") || normalizedRole.includes("GĐCS"))
  
  const [lang, setLang] = useState<SupportedLanguage>("vi")
  const [isOpen, setIsOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)
  const [hasPreschool, setHasPreschool] = useState(false)
  const [hasGeneral, setHasGeneral] = useState(false)
  const [preschoolStudentCount, setPreschoolStudentCount] = useState(0)
  const [generalStudentCount, setGeneralStudentCount] = useState(0)
  const [specialSubjectCodes, setSpecialSubjectCodes] = useState<string[]>(assignedSpecialSubjects || [])
  const [loadingAssignments, setLoadingAssignments] = useState(true)
  const [sidebarSearch, setSidebarSearch] = useState("")
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({})
  const [pendingSignatureCount, setPendingSignatureCount] = useState<number>(0)

  useEffect(() => {
    if (typeof window !== "undefined") {
      const saved = (localStorage.getItem("ssm_lang") || localStorage.getItem("ssm_gvnn_lang")) as SupportedLanguage;
      if (saved === "en" || saved === "vi") {
        setLang(saved);
      } else if (pathname.includes("du-gio-gvnn") || normalizedRole.includes("GVNN") || normalizedRole.includes("FOREIGN")) {
        setLang("en");
      }
    }

    const handleLangEvent = (e: any) => {
      const newL = e.detail;
      if (newL === "en" || newL === "vi") {
        setLang(newL);
      }
    };

    window.addEventListener("ssm_language_change", handleLangEvent);
    return () => window.removeEventListener("ssm_language_change", handleLangEvent);
  }, [pathname, normalizedRole]);

  const handleLanguageChange = (newLang: SupportedLanguage) => {
    setLang(newLang);
    if (typeof window !== "undefined") {
      localStorage.setItem("ssm_lang", newLang);
      localStorage.setItem("ssm_gvnn_lang", newLang);
      window.dispatchEvent(new CustomEvent("ssm_language_change", { detail: newLang }));
    }
  };
  const [observesExpanded, setObservesExpanded] = useState(pathname.startsWith("/admin/du-gio"))
  const [expandedSubModules, setExpandedSubModules] = useState<Record<string, boolean>>({ QL_DGNL: true, KTDBCL_EXAMS: false, KTDBCL_INTERNATIONAL_EXAMS: true, COMPETENCY_ASSESSMENT: true })

  const checkPermission = (module?: string, requiresAdmin?: boolean, subModules?: any[]) => {
    if (isSuperAdmin) return true
    if (requiresAdmin) return false
    if (!module) return false
    
    let hasParent = permissionModules?.includes(module) || false
    if (module === "CAMPUS_QUALITY_GOVERNANCE") {
      hasParent =
        hasParent ||
        isKtdbcl ||
        isGDCS ||
        permissionModules?.includes("KTDBCL_PHAN_TICH_THKQ") ||
        permissionModules?.includes("KTDBCL_GRADE_REMARKS") ||
        false
    }
    if (module === "STUDENT_STATISTICS_REPORT") {
      hasParent =
        hasParent ||
        isKtdbcl ||
        isGDCS ||
        isTTCM ||
        permissionModules?.includes("CAMPUS_QUALITY_GOVERNANCE") ||
        permissionModules?.includes("KTDBCL_PHAN_TICH_THKQ") ||
        permissionModules?.includes("KTDBCL_SUPPORT") ||
        permissionModules?.includes("KTDBCL_THONG_KE_BAO_CAO") ||
        false
    }
    if (
      module === "TEACHER_PORTFOLIO" ||
      module === "TEACHER_ACHIEVEMENTS" ||
      module === "TEACHER_ACHIEVEMENTS_LEDGER" ||
      module === "TEACHER_QUALITY_GOVERNANCE" ||
      module === "TEACHER_QUALITY_ACHIEVEMENT_DEV" ||
      module === "TEACHER_QUALITY_MONTHLY_OBS" ||
      module === "TEACHER_QUALITY_COACHING"
    ) {
      hasParent =
        hasParent ||
        isKtdbcl ||
        isGDCS ||
        isTTCM ||
        permissionModules?.includes("TEACHER_PORTFOLIO") ||
        permissionModules?.includes("TEACHER_ACHIEVEMENTS") ||
        permissionModules?.includes("TEACHERS") ||
        permissionModules?.includes("TEACHER_QUALITY_GOVERNANCE") ||
        permissionModules?.includes("CAMPUS_QUALITY_GOVERNANCE") ||
        permissionModules?.includes("TONG_HOP_DU_GIO") ||
        permissionModules?.includes("MA_TRAN_DU_GIO_TTCM") ||
        false
    }
    if (module === "KTDBCL_EXAMS") {
      hasParent = hasParent || permissionModules?.includes("KTDBCL_EXAM_CONFIG") || false
    }
    if (module === "KTDBCL_INTERNATIONAL_EXAMS") {
      hasParent = hasParent || permissionModules?.includes("KTDBCL_EXAMS") || permissionModules?.includes("KTDBCL_EXAM_CONFIG") || permissionModules?.includes("KTDBCL_GRADE_CTQT") || false
    }
    if (module === "KTDBCL_THONG_KE_BAO_CAO" || module === "KTDBCL_GIAM_SAT_TIEN_DO") {
      hasParent =
        hasParent ||
        permissionModules?.includes("KTDBCL_GRADE_REMARKS") ||
        permissionModules?.includes("KTDBCL_PHAN_TICH_THKQ") ||
        permissionModules?.includes("KTDBCL_THKQ_GIAM_SAT_NHAP") ||
        false
    }
    if (module === "KTDBCL_XUAT_BANG_DIEM") {
      hasParent =
        hasParent ||
        permissionModules?.includes("KTDBCL_GRADE_REMARKS") ||
        permissionModules?.includes("KTDBCL_THONG_KE_BAO_CAO") ||
        permissionModules?.includes("KTDBCL_PHAN_TICH_THKQ") ||
        false
    }
    if (module === "TEACHER_TRANSFERS") {
      hasParent = hasParent || permissionModules?.includes("TEACHERS") || permissionModules?.includes("STUDENT_TRANSFERS") || false
    }
    if (module === "STUDENT_NAME_REQUESTS") {
      hasParent =
        hasParent ||
        isGDCS ||
        isGiaoVu ||
        isKtdbcl ||
        permissionModules?.includes("MANAGE_CLASSES") ||
        permissionModules?.includes("STUDENT_TRANSFERS") ||
        false
    }
    if (
      module === "COMPETENCY_IMPORT" ||
      module === "COMPETENCY_SUBJECTS" ||
      module === "COMPETENCY_ALIASES" ||
      module === "COMPETENCY_HISTORY"
    ) {
      hasParent =
        hasParent ||
        permissionModules?.includes("QL_DGNL") ||
        permissionModules?.includes("COMPETENCY_ASSESSMENT") ||
        false
    }
    if (module === "KPI_IP21_REFLECTION_PRIDE") {
      hasParent =
        hasParent ||
        isGDCS ||
        isKtdbcl ||
        permissionModules?.includes("SURVEY_PERIODS") ||
        permissionModules?.includes("COMPETENCY_ASSESSMENT") ||
        permissionModules?.includes("QL_DGNL") ||
        permissionModules?.includes("COMPETENCY_IMPORT") ||
        false
    }
    if (module === "DIEU_HANH_KHAO_SAT") {
      hasParent =
        hasParent ||
        isGDCS ||
        isKtdbcl ||
        isGiaoVu ||
        isTuVan ||
        permissionModules?.includes("CAU_HINH_KHAO_SAT") ||
        permissionModules?.includes("STUDENT_INFO") ||
        permissionModules?.includes("PHAN_CONG_KHAO_SAT") ||
        permissionModules?.includes("KET_QUA_KHAO_SAT") ||
        permissionModules?.includes("XET_DUYET_KET_QUA") ||
        permissionModules?.includes("INPUT_ASSESSMENTS") ||
        false
    }
    if (module === "TEACHING_PLAN") {
      hasParent =
        hasParent ||
        Boolean(isTTCM) ||
        permissionModules?.includes("DU_GIO_K12") ||
        permissionModules?.includes("TIMETABLE") ||
        permissionModules?.includes("SUBJECTS") ||
        permissionModules?.includes("ASSIGNMENTS") ||
        permissionModules?.includes("DEPARTMENTS") ||
        false
    }
    // WorkHub • Quản lý công việc & KPI chỉ hiển thị riêng cho tài khoản được cấp quyền thuộc Ban KT&ĐBCL
    if (module.startsWith("WORKHUB_")) {
      return Boolean(permissionModules?.includes(module))
    }
    if (hasParent) return true
    if (subModules && subModules.length > 0) {
      return subModules.some((sub) => permissionModules?.includes(sub.code))
    }
    return false
  }

  const teacherNavPrefs = useTeacherNavGroupPrefs()
  const anyNavGroupOpen =
    Object.values(expandedCategories).some(Boolean) ||
    (role === "TEACHER" && isAnyTeacherNavGroupOpen(teacherNavPrefs))

  const isPreschoolRole = isPreschoolTeacher || ['GV_MN', 'BGH_MN', 'MN', 'MAM_NON', 'BGH MAM NON', 'BGH_MAM_NON'].includes(normalizedRole);
  const showPreschoolObservation = isPreschoolRole || hasPreschool || isSuperAdmin || checkPermission("DU_GIO_MAM_NON");
  const showK12Observation = (!isPreschoolRole && !hasPreschool) || hasGeneral || isSuperAdmin || checkPermission("DU_GIO_K12");

  useEffect(() => {
    if (pathname.startsWith("/admin/du-gio")) {
      setObservesExpanded(true)
    }
  }, [pathname])

  const toggleCategory = (catId: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [catId]: !(prev[catId] ?? false)
    }))
  }

  useEffect(() => {
    if (Array.isArray(assignedSpecialSubjects)) {
      setSpecialSubjectCodes(assignedSpecialSubjects.map(c => String(c || "").toUpperCase().trim()).filter(Boolean))
    }
  }, [assignedSpecialSubjects])

  useEffect(() => {
    if (role === "TEACHER") {
      // Cache teacher assessment badge counts for 2 minutes to keep navigation instant
      try {
        const cachedRaw = sessionStorage.getItem("sqms_teacher_assign_cache")
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          if (cached && Date.now() - Number(cached.ts || 0) < 120_000) {
            setHasPreschool(Boolean(cached.hasPre))
            setHasGeneral(Boolean(cached.hasGen))
            setPreschoolStudentCount(Number(cached.preCount || 0))
            setGeneralStudentCount(Number(cached.genCount || 0))
            setLoadingAssignments(false)
            return
          }
        }
      } catch {}

      fetch("/api/teacher-assessments?action=getAssignments")
        .then(res => res.json())
        .then(data => {
          if (Array.isArray(data)) {
            const preList = data.filter((a) => a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation");
            const genList = data.filter((a) => !(a.isPreschool || a.subjectId === "preschool" || a.subjectId === "preschool-probation") && !String(a.id || "").startsWith("synthesized_"));
            const hasPre = preList.length > 0;
            const hasGen = genList.length > 0;
            setHasPreschool(hasPre);
            setHasGeneral(hasGen);
            const preCount = preList.reduce((sum, a) => sum + (Number(a.studentCount) || 0), 0);
            const genCount = genList.reduce((sum, a) => sum + (Number(a.studentCount) || 0), 0);
            setPreschoolStudentCount(preCount);
            setGeneralStudentCount(genCount);
            try {
              sessionStorage.setItem("sqms_teacher_assign_cache", JSON.stringify({ ts: Date.now(), hasPre, hasGen, preCount, genCount }))
            } catch {}
          }
          setLoadingAssignments(false);
        })
        .catch(() => setLoadingAssignments(false));

      if (assignedSpecialSubjects === undefined) {
        fetch("/api/special-subjects/assignments?scope=TEACHER")
          .then(res => res.json())
          .then(json => {
            if (Array.isArray(json?.assignedSubjects)) {
              setSpecialSubjectCodes(
                json.assignedSubjects.map((s: any) => String(s.code || "").toUpperCase().trim()).filter(Boolean)
              );
            } else if (Array.isArray(json?.assignments)) {
              const codes = Array.from(
                new Set(
                  json.assignments.map((a: any) => String(a.subject?.code || "").toUpperCase().trim()).filter(Boolean)
                )
              ) as string[];
              setSpecialSubjectCodes(codes);
            }
          })
          .catch(() => {});
      }
    } else {
      setLoadingAssignments(false);
    }
  }, [role, assignedSpecialSubjects])

  // Fetch pending digital signature count once per mount (with 2-minute TTL cache) instead of every route change
  useEffect(() => {
    if (role !== "TEACHER") return;
    try {
      const cachedRaw = sessionStorage.getItem("sqms_pending_sig_cache");
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (cached && Date.now() - Number(cached.ts || 0) < 120_000) {
          setPendingSignatureCount(Number(cached.pending || 0));
          return;
        }
      }
    } catch {}

    fetch("/api/teacher/digital-signature/documents")
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.stats?.pending !== undefined) {
          const pending = Number(data.stats.pending);
          setPendingSignatureCount(pending);
          try {
            sessionStorage.setItem("sqms_pending_sig_cache", JSON.stringify({ ts: Date.now(), pending }));
          } catch {}
        }
      })
      .catch(() => {});
  }, [role])

  // Keep active category expanded on load or pathname change
  useEffect(() => {
    APP_CATEGORIES.forEach((cat) => {
      const visibleModules = cat.modules.filter((m: any) => !m.hiddenInSidebar && checkPermission(m.code, m.requiresAdmin, m.subModules))
      const hasActiveChild = visibleModules.some((m: any) => {
        if (pathname === m.href) return true;
        if (m.subModules && m.subModules.some((sub: any) => pathname === sub.href || (sub.href && pathname.startsWith(sub.href + "/")))) return true;
        return false;
      })
      if (hasActiveChild) {
        setExpandedCategories(prev => ({ ...prev, [cat.id]: true }))
      }
    })
  }, [pathname, permissionModules, actualRole])


  // Listen to custom toggleSidebar event from top layout header
  useEffect(() => {
    const handleToggle = () => setIsOpen(open => !open)
    window.addEventListener("toggleSidebar", handleToggle)
    return () => window.removeEventListener("toggleSidebar", handleToggle)
  }, [])

  return (
    <>
      {/* Mobile Dark Backdrop Overlay */}
      {isOpen && (
        <div 
          onClick={() => setIsOpen(false)}
          className="md:hidden fixed inset-0 bg-slate-950/60 backdrop-blur-xs z-[45] transition-opacity duration-300 animate-in fade-in"
        />
      )}

      {/* Sidebar Content */}
      <aside className={`${isCollapsed ? 'w-20' : 'w-[280px] md:w-64'} bg-[#003B3A] text-white p-4 md:p-6 flex flex-col shadow-2xl md:shadow-xl fixed md:sticky inset-y-0 left-0 z-50 md:z-40 h-dvh transition-transform duration-300 ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}>
        <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'justify-between px-2'} mb-5 md:mb-8`}>
          <div className="flex items-center">
            <Link
              href={isSuperAdmin ? "/admin" : "/teacher"}
              className="inline-block transition-transform hover:scale-105 active:scale-95"
              title={isSuperAdmin ? "Trang chủ - Dashboard" : "Trang chủ - Tổng quan cá nhân"}
            >
              <img src="/logo.png" alt="Sky-Line" className={`h-8 w-auto object-contain brightness-0 invert opacity-95 transition-all ${isCollapsed ? 'scale-75' : ''}`} />
            </Link>
          </div>
          {/* Mobile close button inside the sidebar */}
          <button 
            onClick={() => setIsOpen(false)}
            className="md:hidden p-1.5 hover:bg-white/10 rounded-lg text-white/70 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex flex-col space-y-1 flex-grow overflow-y-auto pr-2 custom-scrollbar">
          {isSuperAdmin && role !== "TEACHER" && role !== "PARENT" && (
            <Link 
              href="/admin"
              onClick={() => setIsOpen(false)}
              className={`group flex items-center px-3 py-2.5 rounded-xl transition-all duration-200 text-sm font-medium ${
                pathname === "/admin" 
                  ? "bg-white/20 text-white border border-[#135E5B]/30 shadow-[0_0_15px_-3px_rgba(19,94,91,0.2)]" 
                  : "text-white/70 hover:text-white hover:bg-white/10"
              }`}
            >
              <LayoutDashboard className={`w-4 h-4 ${isCollapsed ? '' : 'mr-3'} ${pathname === "/admin" ? "text-[#1E8B87]" : "text-white/60 group-hover:text-[#1E8B87]"}`} />
              {!isCollapsed && <span>Dashboard</span>}
            </Link>
          )}

          {(role === "ADMIN" || role === "TEACHER" || (permissionModules && permissionModules.length > 0)) && !isCollapsed && (
            <div className="pt-2 pb-1 space-y-1.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={sidebarSearch}
                  onChange={(e) => setSidebarSearch(e.target.value)}
                  placeholder="Tìm nhanh chức năng..."
                  className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-white/10 border border-white/10 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#5EEAD4]/60 focus:bg-white/15 transition-colors"
                />
                {sidebarSearch && (
                  <button
                    type="button"
                    onClick={() => setSidebarSearch("")}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-white/50 hover:text-white"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              {!sidebarSearch.trim() && (
                <div className="flex items-center justify-end gap-2 px-1 text-[11px] text-white/50">
                  <button
                    type="button"
                    onClick={() => {
                      // Giáo viên: thao tác cả nhóm menu giáo viên lẫn danh mục quản trị (nếu có)
                      if (anyNavGroupOpen) {
                        setExpandedCategories({})
                        if (role === "TEACHER") setAllTeacherNavGroups(false)
                      } else {
                        const allOpen: Record<string, boolean> = {}
                        APP_CATEGORIES.forEach((c) => { allOpen[c.id] = true })
                        setExpandedCategories(allOpen)
                        if (role === "TEACHER") setAllTeacherNavGroups(true)
                      }
                    }}
                    className="hover:text-[#5EEAD4] transition-colors cursor-pointer"
                  >
                    {anyNavGroupOpen
                      ? (lang === "en" ? "Collapse groups" : "Thu gọn nhóm")
                      : (lang === "en" ? "Expand all groups" : "Mở tất cả nhóm")}
                  </button>
                </div>
              )}
            </div>
          )}

          {role === "TEACHER" && (
            <TeacherNav
              ctx={{
                pathname,
                tab: searchParams?.get("tab") ?? null,
                type: typeParam ?? null,
                subject: subjectParam ?? null,
                isGVCN,
                isPreschoolRole,
                hasPreschoolAssessment: hasPreschool,
                hasGeneralAssessment: hasGeneral,
                showK12Observation,
                showPreschoolObservation,
                hasCtqtAccess,
                hasWorkhub: Boolean(permissionModules?.some((m) => m.startsWith("WORKHUB_"))),
                hasSkylineJourneyAccess,
                specialSubjectCodes,
              }}
              counts={{
                tasks: taskCount,
                pendingSignatures: pendingSignatureCount,
                preschoolStudents: preschoolStudentCount,
                generalStudents: generalStudentCount,
              }}
              lang={lang}
              isCollapsed={isCollapsed}
              query={sidebarSearch}
              onNavigate={() => setIsOpen(false)}
            />
          )}

          {role === "TEACHER" && permissionModules && permissionModules.length > 0 && !isCollapsed && !sidebarSearch.trim() && (
            <div className="px-3 pt-3 text-[10px] font-semibold uppercase tracking-wider text-white/40">
              {lang === "en" ? "Management" : "Quản lý"}
            </div>
          )}

          {(role === "ADMIN" || (permissionModules && permissionModules.length > 0)) && APP_CATEGORIES.map((cat) => {
            const normText = (s: string) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            const qNorm = normText(sidebarSearch.trim())
            const allPermitted = cat.modules.filter((m: any) => !m.hiddenInSidebar && checkPermission(m.code, m.requiresAdmin, m.subModules))
            const visibleModules = qNorm
              ? allPermitted.filter((m: any) => {
                  const catMatch = normText(getCategoryName(cat.id, cat.name, lang)).includes(qNorm)
                  const modMatch = normText(getModuleName(m.code, m.name, lang)).includes(qNorm)
                  const subMatch = Array.isArray(m.subModules) && m.subModules.some((sub: any) => normText(getModuleName(sub.code, sub.name, lang)).includes(qNorm))
                  return catMatch || modMatch || subMatch
                })
              : allPermitted
            if (visibleModules.length === 0) return null

            // Detect if any module in this category is currently active
            const hasActiveChild = visibleModules.some((m: any) => {
              if (pathname === m.href) return true;
              if (m.subModules && m.subModules.some((sub: any) => pathname === sub.href || (sub.href && pathname.startsWith(sub.href + "/")))) return true;
              return false;
            })
            const isCategoryExpanded = Boolean(qNorm) || (expandedCategories[cat.id] ?? hasActiveChild)

            return (
              <div 
                key={cat.id} 
                className="pt-2 border-t border-white/10 mt-1 group/cat"
              >
                {/* Category Header */}
                <button
                  type="button"
                  onClick={() => toggleCategory(cat.id)}
                  aria-expanded={isCategoryExpanded}
                  title={isCollapsed ? getCategoryName(cat.id, cat.name, lang) : undefined}
                  className="w-full px-3 py-1.5 select-none flex items-center justify-between text-white/60 hover:text-white/90 transition-colors group rounded-md focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-teal-300/60"
                >
                  {!isCollapsed ? (
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[11px] font-semibold text-[#5EEAD4] tracking-tight group-hover:text-teal-200 transition-colors whitespace-nowrap overflow-hidden text-ellipsis">
                        {getCategoryName(cat.id, cat.name, lang)}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full flex justify-center">
                      <span className="w-full text-center text-[#5EEAD4] block text-[11px] font-semibold">
                        {getCategoryName(cat.id, cat.name, lang).charAt(0)}
                      </span>
                    </div>
                  )}
                  {!isCollapsed && (
                    <ChevronDown 
                      className={`w-3.5 h-3.5 shrink-0 text-[#5EEAD4]/60 group-hover:text-[#5EEAD4] transition-transform duration-200 ${
                        isCategoryExpanded ? 'rotate-180 text-[#5EEAD4]' : ''
                      }`} 
                    />
                  )}
                </button>

                {/* Sub-items Container */}
                <div 
                  className={`overflow-hidden transition-all duration-200 ease-in-out space-y-0.5 ${
                    isCategoryExpanded
                      ? "max-h-[1600px] opacity-100 visible mt-0.5" 
                      : "max-h-0 opacity-0 invisible"
                  }`}
                >
                  {visibleModules.map((m: any) => {
                    const isActive = pathname === m.href || (m.subModules && m.subModules.some((sub: any) => pathname === sub.href || (sub.href && pathname.startsWith(sub.href + "/"))))
                    
                    // Uniform Sky-Line Brand Theme
                    const v = {
                      activeBg: "bg-[#48BFE3]/20",
                      activeBorder: "border-[#48BFE3]/50",
                      activeShadow: "shadow-[0_0_10px_rgba(72,191,227,0.25)]",
                      activeText: "text-[#48BFE3]",
                      hoverBorder: "group-hover:border-teal-400/40",
                      hoverText: "group-hover:text-[#48BFE3]"
                    };

                    const rawSubModules = m.subModules || [];
                    const permittedSubModules = isSuperAdmin
                      ? rawSubModules
                      : rawSubModules.filter((sub: any) =>
                          permissionModules?.includes(sub.code) ||
                          (sub.code === "PHAN_CONG_CHUYEN_HE" &&
                            (permissionModules?.includes("PHAN_CONG_K12") ||
                              permissionModules?.includes("PHAN_CONG_KHAO_SAT")))
                        );
                    const effectiveSubModules = permittedSubModules.length > 0 ? permittedSubModules : rawSubModules;
                    const hasSubModules = !isCollapsed && effectiveSubModules.length > 0;
                    const effectiveHref =
                      !isSuperAdmin && permittedSubModules.length > 0 && permittedSubModules.length < rawSubModules.length
                        ? permittedSubModules[0]?.href || m.href
                        : m.href;
                    const isSubExpanded = expandedSubModules[m.code] ?? (isActive || m.code === "QL_DGNL" || m.code === "COMPETENCY_ASSESSMENT");

                    return (
                      <div key={m.code} className="space-y-0.5">
                        <div className="flex items-center">
                          <Link 
                            href={effectiveHref || "/admin"}
                            onClick={() => {
                              if (!hasSubModules) setIsOpen(false);
                            }}
                            className={`flex-1 min-w-0 group relative flex items-center justify-between ${isCollapsed ? 'px-2' : 'px-2.5'} py-1.5 rounded-lg transition-colors text-xs font-medium ${
                              isActive 
                                ? "bg-white/12 border border-white/10 text-white"
                                : "border border-transparent text-white/70 hover:text-white hover:bg-white/5"
                            }`}
                          >
                            <div className="flex items-center min-w-0" title={isCollapsed ? stripOrdinal(getModuleName(m.code, m.name, lang)) : undefined}>
                              <div className={`w-6 h-6 shrink-0 rounded-md flex items-center justify-center transition-all ${isCollapsed ? 'mx-auto' : 'mr-2.5'} ${
                                isActive
                                  ? `${v.activeBg} border ${v.activeBorder} ${v.activeShadow}`
                                  : `bg-white/5 border border-white/10 ${v.hoverBorder}`
                              }`}>
                                <m.icon className={`w-3.5 h-3.5 ${
                                  isActive ? v.activeText : `text-slate-400 ${v.hoverText}`
                                }`} />
                              </div>
                              {!isCollapsed && (
                                <span className="whitespace-nowrap overflow-hidden text-ellipsis">
                                  {stripOrdinal(getModuleName(m.code, m.name, lang))}
                                </span>
                              )}
                            </div>
                            {m.code === "TASKS" && taskCount > 0 && !isCollapsed && (
                              <span className="text-[9px] font-medium text-white min-w-[18px] text-center shadow-lg shadow-red-500/40 bg-red-500 rounded-full px-1.5 py-0.5">
                                {taskCount}
                              </span>
                            )}
                          </Link>
                          {hasSubModules && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setExpandedSubModules(prev => ({ ...prev, [m.code]: !isSubExpanded }));
                              }}
                              aria-expanded={isSubExpanded}
                              aria-label={isSubExpanded ? "Thu gọn" : "Mở rộng"}
                              className="p-1 text-white/50 hover:text-white hover:bg-white/10 rounded-md ml-0.5 transition-colors"
                            >
                              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-300 ${isSubExpanded ? 'rotate-180 text-teal-400' : ''}`} />
                            </button>
                          )}
                        </div>

                        {/* Render SubModules dropdown */}
                        {hasSubModules && isSubExpanded && (
                          <div className="pl-3 pr-1 space-y-0.5 py-0.5 border-l border-teal-500/30 ml-5">
                            {effectiveSubModules.map((sub: any) => {
                              const currentTab = searchParams?.get("tab");
                              const currentReport = searchParams?.get("report");
                              const isSubActive =
                                pathname === sub.href ||
                                (sub.href && sub.href !== m.href && !sub.href.includes("?") && pathname.startsWith(sub.href + "/")) ||
                                (sub.href?.includes("?") &&
                                  pathname === sub.href.split("?")[0] &&
                                  ((currentTab && sub.href.includes(`tab=${currentTab}`)) ||
                                    (currentReport && sub.href.includes(`report=${currentReport}`))));
                              return (
                                <Link
                                  key={sub.code}
                                  href={sub.href || m.href}
                                  onClick={() => setIsOpen(false)}
                                  aria-current={isSubActive ? "page" : undefined}
                                  className={`block px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                                    isSubActive
                                      ? "bg-teal-500/20 text-teal-200"
                                      : "text-white/60 hover:text-white hover:bg-white/10"
                                  }`}
                                >
                                  {stripOrdinal(getModuleName(sub.code, sub.name, lang))}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}

          {role === "PARENT" && (
            <div className="space-y-3">
              {/* Nhóm 1: Học tập của con */}
              <div className="space-y-1">
                {!isCollapsed && (
                  <div className="px-3 pt-1 pb-0.5 text-[11px] font-semibold text-teal-200/70">
                    {lang === "en" ? "Learning" : "Học tập của con"}
                  </div>
                )}
                <Link
                  href="/parent"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname === '/parent'
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4 mr-2.5 text-[#5EEAD4] shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.overview[lang]}</span>}
                </Link>

                <Link
                  href="/parent/thoi-khoa-bieu"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/thoi-khoa-bieu')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <Calendar className="w-4 h-4 mr-2.5 text-[#5EEAD4] shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.timetable?.[lang] || (lang === "en" ? "Timetable" : "Thời khóa biểu")}</span>}
                </Link>

                <Link
                  href="/parent/grades"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/grades')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <Award className="w-4 h-4 mr-2.5 text-amber-300 shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.grades[lang]}</span>}
                </Link>

                <Link
                  href="/parent/children/profile"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/children/profile')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <GraduationCap className="w-4 h-4 mr-2.5 text-teal-200 shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.profile[lang]}</span>}
                </Link>
              </div>

              {/* Nhóm 2: Cố vấn & Đồng hành */}
              <div className="space-y-1 pt-2 border-t border-white/10">
                {!isCollapsed && (
                  <div className="px-3 pb-0.5 text-[11px] font-semibold text-teal-200/70">
                    {lang === "en" ? "Advisory & Growth" : "Cố vấn & Đồng hành"}
                  </div>
                )}
                <Link
                  href="/parent/children/advisory"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/children/advisory')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <Compass className="w-4 h-4 mr-2.5 text-emerald-300 shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.advisory[lang]}</span>}
                </Link>

                <Link
                  href="/parent/hanh-trinh-skyline"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/hanh-trinh-skyline')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <Compass className="w-4 h-4 mr-2.5 text-amber-300 shrink-0" />
                  {!isCollapsed && (
                    <span className="whitespace-nowrap overflow-hidden text-ellipsis">
                      {lang === "en" ? "Sky-Line Journey" : "Hành trình Sky-Line"}
                    </span>
                  )}
                </Link>

                <Link
                  href="/parent/trao-doi-dong-hanh"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/trao-doi-dong-hanh')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <MessageSquare className="w-4 h-4 mr-2.5 text-[#5EEAD4] shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{lang === "en" ? "Exchange & Companion" : "Trao đổi & Đồng hành"}</span>}
                </Link>
              </div>

              {/* Nhóm 3: Liên lạc & Khảo sát */}
              <div className="space-y-1 pt-2 border-t border-white/10">
                {!isCollapsed && (
                  <div className="px-3 pb-0.5 text-[11px] font-semibold text-teal-200/70">
                    {lang === "en" ? "Communication" : "Liên lạc & Khảo sát"}
                  </div>
                )}
                <Link
                  href="/parent/thong-bao"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/thong-bao')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <Bell className="w-4 h-4 mr-2.5 text-[#5EEAD4] shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.notifications?.[lang] || (lang === "en" ? "Notifications & Inbox" : "Thông báo & Liên lạc")}</span>}
                </Link>

                <Link
                  href="/parent/hop-phu-huynh"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/hop-phu-huynh')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <QrCode className="w-4 h-4 mr-2.5 text-[#5EEAD4] shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.meetings?.[lang] || (lang === "en" ? "Parent Meetings" : "Họp Phụ huynh")}</span>}
                </Link>

                <Link
                  href="/parent/surveys"
                  onClick={() => setIsOpen(false)}
                  className={`group relative flex items-center ${isCollapsed ? 'justify-center px-2' : 'px-3'} py-2 rounded-xl transition-all text-xs ${
                    pathname.startsWith('/parent/surveys')
                      ? "bg-[#00A19A]/25 text-white border border-[#5EEAD4]/40 font-semibold"
                      : "text-white/80 hover:text-white hover:bg-white/10 font-medium"
                  }`}
                >
                  <ClipboardList className="w-4 h-4 mr-2.5 text-amber-300 shrink-0" />
                  {!isCollapsed && <span className="whitespace-nowrap overflow-hidden text-ellipsis">{SIDEBAR_TRANSLATIONS.parentNav.surveys[lang]}</span>}
                </Link>
              </div>
            </div>
          )}
        </nav>
        
        <div className="mt-auto pt-3 flex flex-col gap-2">
          <button 
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={`hidden md:flex items-center ${isCollapsed ? 'justify-center' : 'px-4'} py-2.5 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-all duration-200 text-sm font-medium group w-full`}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4 text-white/60 group-hover:text-white transition-colors" /> : (
              <>
                <ChevronLeft className="w-4 h-4 mr-3 text-white/60 group-hover:text-white transition-colors" />
                <span className="whitespace-nowrap">{SIDEBAR_TRANSLATIONS.common.collapse[lang]}</span>
              </>
            )}
          </button>
          <div className="border-t border-white/20 pt-2" />
          <button 
            onClick={async () => {
              try {
                await signOut({ redirect: false })
              } catch (e) {
                console.error(e)
              } finally {
                window.location.href = "/login"
              }
            }}
            className={`flex items-center w-full ${isCollapsed ? 'justify-center' : 'px-4'} py-2.5 text-white/70 hover:text-white hover:bg-red-500/10 rounded-xl transition-all duration-200 text-sm font-medium group`}
          >
            <LogOut className={`w-4 h-4 ${isCollapsed ? '' : 'mr-3'} text-white/50 group-hover:text-red-400 transition-colors`} />
            {!isCollapsed && <span>{SIDEBAR_TRANSLATIONS.common.signout[lang]}</span>}
          </button>
        </div>
      </aside>
    </>
  )
}


export function Sidebar(props: SidebarProps) {
  return (
    <Suspense fallback={<aside className="w-64 bg-[#003B3A] h-screen shrink-0" />}>
      <SidebarContent {...props} />
    </Suspense>
  );
}
