"use client"

import { useMemo, useSyncExternalStore, type ComponentType } from "react"
import Link from "next/link"
import {
  Award,
  Baby,
  BarChart3,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Coins,
  Compass,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  Layers,
  LayoutDashboard,
  MessageSquare,
  PenTool,
  QrCode,
  Shield,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react"
import type { SupportedLanguage } from "@/config/sidebarTranslations"

/**
 * Menu Không gian Giáo viên — khai báo dạng dữ liệu, sắp xếp theo luồng công việc:
 * việc trong ngày → giảng dạy & đánh giá → chủ nhiệm → học sinh → môn đặc thù → phụ huynh → chuyên môn.
 * Mỗi mục tự quyết định hiển thị (theo phân công/vai trò) và trạng thái active.
 */

export type TeacherNavContext = {
  pathname: string
  tab: string | null
  type: string | null
  subject: string | null
  isGVCN: boolean
  isPreschoolRole: boolean
  hasPreschoolAssessment: boolean
  hasGeneralAssessment: boolean
  showK12Observation: boolean
  showPreschoolObservation: boolean
  hasCtqtAccess: boolean
  hasWorkhub: boolean
  hasSkylineJourneyAccess: boolean
  specialSubjectCodes: string[]
}

export type TeacherNavCounts = {
  tasks: number
  pendingSignatures: number
  preschoolStudents: number
  generalStudents: number
}

type Badge = { text: string; tone: "count" | "urgent" | "muted" }

type NavItem = {
  id: string
  href: string
  label: { vi: string; en: string }
  icon: ComponentType<{ className?: string }>
  visible?: (c: TeacherNavContext) => boolean
  active: (c: TeacherNavContext) => boolean
  badge?: (c: TeacherNavContext, n: TeacherNavCounts) => Badge | null
}

type NavGroup = {
  id: string
  label: { vi: string; en: string }
  defaultOpen: boolean
  visible?: (c: TeacherNavContext) => boolean
  items: NavItem[]
}

/** Khớp đúng đoạn đường dẫn: "/teacher/nps" không khớp "/teacher/nps-tu-hao-skl". */
const on = (c: TeacherNavContext, ...paths: string[]) =>
  paths.some((p) => c.pathname === p || c.pathname.startsWith(p + "/"))

const countBadge = (n: number, tone: Badge["tone"] = "count", suffix = ""): Badge | null =>
  n > 0 ? { text: `${n}${suffix}`, tone } : null

const SPECIAL_SUBJECTS: { code: string; vi: string; en: string; icon: NavItem["icon"] }[] = [
  { code: "CXXH", vi: "Đánh giá GD Cảm xúc xã hội", en: "SEL Assessment", icon: Heart },
  { code: "FIN_EDU", vi: "Giáo dục tài chính cá nhân", en: "Financial Literacy", icon: Coins },
  { code: "GDHN", vi: "Sổ theo dõi Hướng nghiệp", en: "Career Orientation Log", icon: Compass },
  { code: "GDGT", vi: "Đánh giá GD Giới tính", en: "Sex Education", icon: Shield },
]

export const TEACHER_NAV: NavGroup[] = [
  {
    id: "today",
    label: { vi: "Hôm nay", en: "Today" },
    defaultOpen: true,
    items: [
      {
        id: "overview",
        href: "/teacher",
        label: { vi: "Tổng quan cá nhân", en: "Personal Overview" },
        icon: LayoutDashboard,
        active: (c) => c.pathname === "/teacher",
      },
      {
        id: "timetable",
        href: "/teacher/thoi-khoa-bieu",
        label: { vi: "Thời khóa biểu", en: "Timetable" },
        icon: Calendar,
        active: (c) => on(c, "/teacher/thoi-khoa-bieu"),
      },
      {
        id: "tasks",
        href: "/teacher/tasks",
        label: { vi: "Nhiệm vụ của tôi", en: "My Tasks" },
        icon: ClipboardList,
        active: (c) => on(c, "/teacher/tasks"),
        badge: (_c, n) => countBadge(n.tasks),
      },
      {
        id: "notices",
        href: "/teacher/ban-tin-thong-bao",
        label: { vi: "Trung tâm Thông báo", en: "Notification Center" },
        icon: Bell,
        active: (c) => on(c, "/teacher/ban-tin-thong-bao", "/teacher/notifications"),
      },
      {
        id: "signature",
        href: "/teacher/chu-ky-so",
        label: { vi: "Chữ ký số & Hồ sơ chờ ký", en: "Digital Signature" },
        icon: PenTool,
        active: (c) => on(c, "/teacher/chu-ky-so", "/teacher/ho-so-cho-ky", "/teacher/profile/chu-ky-so"),
        badge: (_c, n) => countBadge(n.pendingSignatures, "urgent"),
      },
      {
        id: "workhub",
        href: "/admin/workhub",
        label: { vi: "QA Workspace • Công việc & KPI", en: "QA Workspace • Tasks & KPIs" },
        icon: BarChart3,
        visible: (c) => c.hasWorkhub,
        active: (c) => on(c, "/admin/workhub"),
      },
    ],
  },
  {
    id: "teaching",
    label: { vi: "Giảng dạy & Đánh giá", en: "Teaching & Assessment" },
    defaultOpen: true,
    items: [
      {
        id: "assignments",
        href: "/teacher/phan-cong-giang-day",
        label: { vi: "Phân công giảng dạy", en: "Teaching Assignments" },
        icon: BookMarked,
        active: (c) => on(c, "/teacher/phan-cong-giang-day"),
      },
      {
        id: "teaching-plan",
        href: "/teacher/ke-hoach-day-hoc",
        label: { vi: "Kế hoạch dạy học", en: "Teaching Plans" },
        icon: BookOpen,
        active: (c) => on(c, "/teacher/ke-hoach-day-hoc"),
      },
      {
        id: "gradebook-moet",
        href: "/teacher/so-diem-nhan-xet",
        label: { vi: "Sổ điểm – Nhận xét (CT Bộ)", en: "MOET Gradebook & Remarks" },
        icon: ClipboardList,
        visible: (c) => !c.isPreschoolRole,
        active: (c) => on(c, "/teacher/so-diem-nhan-xet"),
      },
      {
        id: "gradebook-ctqt",
        href: "/teacher/so-diem-ctqt",
        label: { vi: "Sổ điểm CTQT", en: "International Gradebook" },
        icon: Globe,
        visible: (c) => c.hasCtqtAccess,
        active: (c) => on(c, "/teacher/so-diem-ctqt"),
      },
      {
        id: "quality",
        href: "/teacher/phan-tich-chat-luong",
        label: { vi: "Phân tích chất lượng", en: "Quality Analytics" },
        icon: BarChart3,
        active: (c) => on(c, "/teacher/phan-tich-chat-luong"),
      },
      {
        id: "tutoring",
        href: "/teacher/ho-tro-hoc-tap",
        label: { vi: "Phụ đạo & Bồi dưỡng", en: "Tutoring & Support" },
        icon: GraduationCap,
        active: (c) => on(c, "/teacher/ho-tro-hoc-tap"),
      },
      {
        id: "entrance-preschool",
        href: "/teacher/input-assessments?type=preschool",
        label: { vi: "Phỏng vấn định hướng Mầm non", en: "Entrance Orientation (Preschool)" },
        icon: ClipboardCheck,
        visible: (c) => c.hasPreschoolAssessment || (c.isPreschoolRole && !c.hasGeneralAssessment),
        active: (c) =>
          on(c, "/teacher/input-assessments") && (c.type === "preschool" || !c.hasGeneralAssessment),
        badge: (_c, n) => countBadge(n.preschoolStudents, "muted", " HS"),
      },
      {
        id: "entrance-general",
        href: "/teacher/input-assessments?type=general",
        label: { vi: "Phỏng vấn định hướng Phổ thông", en: "Entrance Orientation (K-12)" },
        icon: ClipboardCheck,
        visible: (c) => c.hasGeneralAssessment || (!c.hasPreschoolAssessment && !c.isPreschoolRole),
        active: (c) =>
          on(c, "/teacher/input-assessments") && (c.type !== "preschool" || !c.hasPreschoolAssessment),
        badge: (_c, n) => countBadge(n.generalStudents, "muted", " HS"),
      },
    ],
  },
  {
    id: "homeroom",
    label: { vi: "Chủ nhiệm", en: "Homeroom" },
    defaultOpen: true,
    visible: (c) => c.isGVCN,
    items: [
      {
        id: "classes",
        href: "/teacher/classes",
        label: { vi: "Lớp chủ nhiệm", en: "Homeroom Class" },
        icon: Layers,
        active: (c) => on(c, "/teacher/classes"),
      },
      {
        id: "homeroom-grades",
        href: "/teacher/diem-lop-chu-nhiem",
        label: { vi: "Điểm lớp chủ nhiệm", en: "Homeroom Grades" },
        icon: BarChart3,
        active: (c) => on(c, "/teacher/diem-lop-chu-nhiem"),
      },
      {
        id: "highlight-remarks",
        href: "/teacher/nhan-xet-noi-bat",
        label: { vi: "Nhận xét nổi bật", en: "Highlight Remarks" },
        icon: Sparkles,
        active: (c) => on(c, "/teacher/nhan-xet-noi-bat"),
      },
      {
        id: "advisory-gvcn",
        href: "/teacher/co-van-hoc-tap",
        label: { vi: "Cố vấn học tập", en: "Academic Advisory" },
        icon: Compass,
        active: (c) => on(c, "/teacher/co-van-hoc-tap") && c.tab !== "companion_support",
      },
      {
        id: "pride-nps",
        href: "/teacher/nps-tu-hao-skl",
        label: { vi: "NPS Tự hào Học sinh SKL", en: "Student Pride NPS (IP2.1)" },
        icon: Award,
        active: (c) => on(c, "/teacher/nps-tu-hao-skl"),
      },
      {
        id: "coordination",
        href: "/teacher/phoi-hop-giao-duc",
        label: { vi: "Phối hợp Giáo dục", en: "Educational Coordination" },
        icon: MessageSquare,
        active: (c) => on(c, "/teacher/phoi-hop-giao-duc"),
      },
    ],
  },
  {
    id: "students",
    label: { vi: "Học sinh", en: "Students" },
    defaultOpen: false,
    items: [
      {
        id: "student-cv",
        href: "/teacher/ho-so-hoc-sinh?tab=cv",
        label: { vi: "Hồ sơ học sinh", en: "Student Records" },
        icon: Users,
        active: (c) => on(c, "/teacher/ho-so-hoc-sinh") && (!c.tab || c.tab === "cv"),
      },
      {
        id: "student-academic",
        href: "/teacher/ho-so-hoc-sinh?tab=academic",
        label: { vi: "Hồ sơ học tập", en: "Academic Profile" },
        icon: FileText,
        active: (c) => on(c, "/teacher/ho-so-hoc-sinh") && c.tab === "academic",
      },
      {
        id: "student-achievements",
        href: "/teacher/ho-so-hoc-sinh?tab=achievements",
        label: { vi: "Thành tích học sinh", en: "Student Achievements" },
        icon: Award,
        active: (c) => on(c, "/teacher/ho-so-hoc-sinh") && c.tab === "achievements",
      },
      {
        id: "student-exchange",
        href: "/teacher/trao-doi-ho-tro",
        label: { vi: "Trao đổi & Hỗ trợ Học sinh", en: "Student Exchange & Support" },
        icon: MessageSquare,
        active: (c) => on(c, "/teacher/trao-doi-ho-tro"),
      },
      {
        id: "companion",
        href: "/teacher/co-van-hoc-tap?tab=companion_support",
        label: { vi: "Đồng hành & Hỗ trợ", en: "Companion & Support" },
        icon: Compass,
        active: (c) => on(c, "/teacher/co-van-hoc-tap") && c.tab === "companion_support",
      },
      {
        id: "advisory",
        href: "/teacher/co-van-hoc-tap",
        label: { vi: "Cố vấn học tập", en: "Academic Advisory" },
        icon: Compass,
        visible: (c) => !c.isGVCN,
        active: (c) => on(c, "/teacher/co-van-hoc-tap") && c.tab !== "companion_support",
      },
      {
        id: "experiential",
        href: "/teacher/experiential-activities",
        label: { vi: "Hoạt động trải nghiệm", en: "Experiential Activities" },
        icon: Award,
        active: (c) => on(c, "/teacher/experiential-activities"),
      },
    ],
  },
  {
    id: "special",
    label: { vi: "Môn đặc thù Sky-Line", en: "Sky-Line Special Subjects" },
    defaultOpen: true,
    items: [
      ...SPECIAL_SUBJECTS.map<NavItem>((s) => ({
        id: `special-${s.code}`,
        href: `/teacher/special-subjects/eval?subject=${s.code}`,
        label: { vi: s.vi, en: s.en },
        icon: s.icon,
        visible: (c) => c.specialSubjectCodes.includes(s.code),
        active: (c) => on(c, "/teacher/special-subjects") && c.subject === s.code,
      })),
      {
        id: "skyline-journey",
        href: "/teacher/special-subjects/skyline-journey",
        label: { vi: "Hành trình Sky-Line", en: "Sky-Line Journey" },
        icon: Compass,
        visible: (c) => c.hasSkylineJourneyAccess,
        active: (c) => on(c, "/teacher/special-subjects/skyline-journey"),
      },
    ],
  },
  {
    id: "parents",
    label: { vi: "Phụ huynh", en: "Parents" },
    defaultOpen: false,
    items: [
      {
        id: "parent-meeting",
        href: "/teacher/hop-phu-huynh",
        label: { vi: "Họp Phụ huynh số", en: "Digital Parent Meeting" },
        icon: QrCode,
        active: (c) => on(c, "/teacher/hop-phu-huynh"),
      },
      {
        id: "parent-feedback",
        href: "/teacher/surveys",
        label: { vi: "NPS & Phản hồi PHHS", en: "NPS & Parent Feedback" },
        icon: FileText,
        active: (c) => on(c, "/teacher/surveys", "/teacher/nps", "/teacher/feedback"),
      },
      {
        id: "nameplates",
        href: "/teacher/bang-ten-phhs",
        label: { vi: "In bảng tên họp PHHS", en: "Parent Meeting Nameplates" },
        icon: QrCode,
        active: (c) => on(c, "/teacher/bang-ten-phhs"),
      },
    ],
  },
  {
    id: "professional",
    label: { vi: "Chuyên môn & Phát triển", en: "Professional Growth" },
    defaultOpen: false,
    items: [
      {
        id: "obs-k12",
        href: "/teacher/du-gio",
        label: { vi: "Dự giờ Phổ thông", en: "K-12 Observation" },
        icon: ClipboardCheck,
        visible: (c) => c.showK12Observation,
        active: (c) => on(c, "/teacher/du-gio"),
      },
      {
        id: "obs-preschool",
        href: "/teacher/du-gio-mam-non",
        label: { vi: "Dự giờ Mầm non", en: "Preschool Observation" },
        icon: Baby,
        visible: (c) => c.showPreschoolObservation,
        active: (c) => on(c, "/teacher/du-gio-mam-non"),
      },
      {
        id: "obs-bilingual",
        href: "/teacher/du-gio-gvnn",
        label: { vi: "Dự giờ Tiếng Anh – Song ngữ", en: "English – Bilingual Observation" },
        icon: Globe,
        active: (c) => on(c, "/teacher/du-gio-gvnn"),
      },
      {
        id: "portfolio",
        href: "/teacher/ho-so-giao-vien",
        label: { vi: "Hồ sơ năng lực Giáo viên", en: "Teacher Portfolio" },
        icon: Award,
        active: (c) => on(c, "/teacher/ho-so-giao-vien"),
      },
      {
        id: "achievements",
        href: "/teacher/thanh-tich-giao-vien",
        label: { vi: "Kết quả & Thành tích", en: "My Achievements" },
        icon: Trophy,
        active: (c) => on(c, "/teacher/thanh-tich-giao-vien"),
      },
      {
        id: "qa-connect",
        href: "/teacher/ktdbcl-connect",
        label: { vi: "KT&ĐBCL Connect", en: "QA Connect & Support" },
        icon: MessageSquare,
        active: (c) => on(c, "/teacher/ktdbcl-connect"),
      },
    ],
  },
]

const STORAGE_KEY = "ssm_teacher_nav_groups_v2"
const STORAGE_EVENT = "ssm_teacher_nav_groups_change"

/** Lựa chọn mở/đóng nhóm của giáo viên, lưu trong localStorage (server snapshot = null để không lệch hydration). */
function subscribeGroupPrefs(cb: () => void) {
  window.addEventListener("storage", cb)
  window.addEventListener(STORAGE_EVENT, cb)
  return () => {
    window.removeEventListener("storage", cb)
    window.removeEventListener(STORAGE_EVENT, cb)
  }
}
const readGroupPrefs = () => {
  try {
    return localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}
function parseGroupPrefs(raw: string | null): Record<string, boolean> {
  try {
    const v = JSON.parse(raw || "null")
    return v && typeof v === "object" ? v : {}
  } catch {
    return {}
  }
}

const normalize = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase()

/** Lựa chọn mở/đóng nhóm hiện tại (dùng chung giữa TeacherNav và nút "Mở tất cả nhóm" của Sidebar). */
export function useTeacherNavGroupPrefs(): Record<string, boolean> {
  const raw = useSyncExternalStore(subscribeGroupPrefs, readGroupPrefs, () => null)
  return useMemo(() => parseGroupPrefs(raw), [raw])
}

/** Có nhóm nào đang mở theo lựa chọn của giáo viên (hoặc mặc định nếu chưa chọn). */
export function isAnyTeacherNavGroupOpen(prefs: Record<string, boolean>): boolean {
  return TEACHER_NAV.some((g) => prefs[g.id] ?? g.defaultOpen)
}

/** Mở hoặc đóng toàn bộ nhóm menu giáo viên. */
export function setAllTeacherNavGroups(open: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(TEACHER_NAV.map((g) => [g.id, open]))))
    window.dispatchEvent(new Event(STORAGE_EVENT))
  } catch {}
}

const BADGE_CLASS: Record<Badge["tone"], string> = {
  count: "bg-[#00A19A] text-white",
  urgent: "bg-rose-500 text-white",
  muted: "bg-white/10 text-white/70 border border-white/15",
}

export function TeacherNav({
  ctx,
  counts,
  lang,
  isCollapsed,
  query = "",
  onNavigate,
}: {
  ctx: TeacherNavContext
  counts: TeacherNavCounts
  lang: SupportedLanguage
  isCollapsed: boolean
  query?: string
  onNavigate: () => void
}) {
  const prefs = useTeacherNavGroupPrefs()

  const groups = useMemo(() => {
    const q = normalize(query.trim())
    return TEACHER_NAV.filter((g) => !g.visible || g.visible(ctx))
      .map((g) => {
        let items = g.items.filter((i) => !i.visible || i.visible(ctx))
        if (q) {
          const groupHit = normalize(g.label.vi).includes(q) || normalize(g.label.en).includes(q)
          if (!groupHit) {
            items = items.filter((i) => normalize(i.label.vi).includes(q) || normalize(i.label.en).includes(q))
          }
        }
        return { group: g, items, hasActive: items.some((i) => i.active(ctx)) }
      })
      .filter((g) => g.items.length > 0)
  }, [ctx, query])

  // Mặc định: nhóm chứa trang đang xem luôn mở; lựa chọn của giáo viên (nếu có) được ưu tiên
  const isGroupOpen = (id: string, hasActive: boolean, defaultOpen: boolean) =>
    prefs[id] ?? (hasActive || defaultOpen)

  const toggle = (id: string, currentlyOpen: boolean) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...prefs, [id]: !currentlyOpen }))
      window.dispatchEvent(new Event(STORAGE_EVENT))
    } catch {}
  }

  if (groups.length === 0) {
    return query ? (
      <p className="px-3 py-4 text-[11px] text-white/50">
        {lang === "en" ? "No matching feature." : "Không tìm thấy chức năng phù hợp."}
      </p>
    ) : null
  }

  return (
    <div className="space-y-1 pb-6">
      {groups.map(({ group, items, hasActive }) => {
        const userOpen = isGroupOpen(group.id, hasActive, group.defaultOpen)
        const isOpen = isCollapsed || Boolean(query.trim()) || userOpen
        const panelId = `teacher-nav-${group.id}`
        return (
          <section key={group.id} className="border-t border-white/10 pt-2 first:border-t-0 first:pt-0">
            {isCollapsed ? (
              <span className="mx-auto my-1.5 block h-px w-5 bg-[#5EEAD4]/40" aria-hidden="true" />
            ) : (
              <button
                type="button"
                onClick={() => toggle(group.id, userOpen)}
                aria-expanded={isOpen}
                aria-controls={panelId}
                className="w-full px-3 py-1.5 flex items-center justify-between rounded-md text-left group focus:outline-none focus-visible:ring-1 focus-visible:ring-[#5EEAD4]/60"
              >
                <span className="text-[11px] font-semibold text-[#5EEAD4] tracking-tight group-hover:text-teal-200 transition-colors">
                  {group.label[lang]}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#5EEAD4]/60 group-hover:text-[#5EEAD4] transition-transform duration-200 ${
                    isOpen ? "rotate-180" : ""
                  }`}
                />
              </button>
            )}

            <ul
              id={panelId}
              className={`space-y-0.5 overflow-hidden transition-all duration-200 ${
                isOpen ? "max-h-[1200px] opacity-100 mt-1" : "max-h-0 opacity-0 invisible"
              }`}
            >
              {items.map((item) => {
                const active = item.active(ctx)
                const badge = item.badge?.(ctx, counts) ?? null
                const Icon = item.icon
                const label = item.label[lang]
                return (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      title={isCollapsed ? label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`group relative flex items-center ${
                        isCollapsed ? "justify-center px-2" : "px-3"
                      } py-1.5 rounded-lg text-xs font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#5EEAD4]/60 ${
                        active
                          ? "bg-white/12 text-white border border-teal-400/30"
                          : "text-white/75 border border-transparent hover:text-white hover:bg-white/8"
                      }`}
                    >
                      {active && !isCollapsed && (
                        <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-[#5EEAD4]" aria-hidden="true" />
                      )}
                      <span
                        className={`relative w-7 h-7 shrink-0 rounded-md flex items-center justify-center transition-colors ${
                          isCollapsed ? "" : "mr-2.5"
                        } ${
                          active
                            ? "bg-teal-500/25 text-teal-200"
                            : "bg-white/5 text-slate-300 group-hover:text-teal-200"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        {isCollapsed && badge && badge.tone !== "muted" && (
                          <span
                            className={`absolute -top-1 -right-1 w-2 h-2 rounded-full ${
                              badge.tone === "urgent" ? "bg-rose-500" : "bg-[#00A19A]"
                            }`}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      {!isCollapsed && (
                        <>
                          <span className="flex-1 min-w-0 leading-tight py-0.5 break-words">{label}</span>
                          {badge && (
                            <span
                              className={`ml-2 shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                                BADGE_CLASS[badge.tone]
                              }`}
                            >
                              {badge.text}
                            </span>
                          )}
                        </>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
