import { PwaBottomNav } from "@/components/pwa/PwaBottomNav"
import { resolveAccountGradebookScope } from "@/lib/gradebook/subjectPermissions"
export const dynamic = "force-dynamic"

import { TeacherExperienceGlobalModal } from "@/components/modals/TeacherExperienceGlobalModal"
import { MobileMenuTrigger } from "@/components/MobileMenuTrigger"
import { Sidebar } from "@/components/Sidebar"
import { auth } from "@/lib/auth"
import { NotificationBell } from "@/components/NotificationBell"
import { UserMenu } from "@/components/UserMenu"
import { AcademicYearSelector } from "@/components/AcademicYearSelector"
import { LanguageSwitcher } from "@/components/LanguageSwitcher"
import { prisma } from "@/lib/db"
import { APP_CATEGORIES, WORKHUB_MODULE_CODES } from "@/config/modules"
import { isUserAuthorizedForKtdbclWeeklyReports } from "@/lib/qa-workspace/weeklyReportSchema"
import { getEligibleSkylineJourneyClassMapForTeacher } from "@/lib/skyline-journey/service"
import { redirect } from "next/navigation"
import { isPrivilegedGradebookRole } from "@/lib/security-guard"

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  let session: any = null;
  try {
    session = await auth()
  } catch (e) {
    console.error("Auth fail in TeacherLayout:", e);
  }

  if (!session) {
    redirect("/login")
  }

  const roleCode = (session?.user as any)?.role || "TEACHER"

  let isGVCN = false; let isTTCM = false
  let isPreschoolTeacher = false
  // Sổ điểm CTQT: vai trò quản lý sổ điểm hoặc GV có phân công CTQT (GVBM chính / GVTA ủy quyền)
  let hasCtqtAccess = isPrivilegedGradebookRole(roleCode)
  let assignedSpecialSubjects: string[] = []
  let hasSkylineJourneyAccess = ["ADMIN", "ADMINISTRATOR", "SUPER_ADMIN", "SUPERADMIN", "DIRECTOR", "PRINCIPAL", "VICE_PRINCIPAL", "KT_DBCL", "KTDBCL", "KHAO_THI"].includes(String(roleCode || "").toUpperCase().trim())
  let readableModules: string[] = []
  let unconfirmedTeacherData: {
    teacherId: string;
    teacherName: string;
    academicYearName: string;
    academicYearId: string;
    currentObserverType: string | null;
  } | null = null;

  let confirmedTeacherStatus: {
    teacherName: string;
    teacherCode: string | null;
    observerType: string;
    isNewTeacher: boolean;
  } | null = null;

  try {
    const pAny = prisma as any
    const userId = session?.user?.id as string | undefined
    const normRole = (roleCode || "").trim()
    const roleVariants = Array.from(new Set([
      normRole,
      normRole.toUpperCase(),
      normRole.toLowerCase(),
      normRole.replace(/\s+/g, "_"),
      normRole.replace(/_/g, " "),
      normRole.toUpperCase().replace(/\s+/g, "_"),
      normRole.toUpperCase().replace(/_/g, " ")
    ]))

    // Stage 1: Parallelize all independent layout queries (cuts 5 sequential round-trips to 1)
    const [permissions, isKtdbclAllowed, subjectScope, teacher, activeYear] = await Promise.all([
      pAny && pAny.permission
        ? pAny.permission.findMany({ where: { roleCode: { in: roleVariants } } }).catch(() => [])
        : Promise.resolve([]),
      isUserAuthorizedForKtdbclWeeklyReports(userId, roleCode).catch(() => false),
      userId
        ? resolveAccountGradebookScope(userId, roleCode).catch(() => null)
        : Promise.resolve(null),
      userId
        ? prisma.teacher
            .findUnique({
              where: { userId },
              include: {
                departmentRel: true,
                departmentAssignments: true,
                divisionAssignments: true,
              },
            })
            .catch(() => null)
        : Promise.resolve(null),
      prisma.academicYear.findFirst({ where: { status: "ACTIVE" } }).catch(() => null),
    ])

    if (pAny && pAny.permission) {
      readableModules = permissions.filter((p: any) => p.canRead).map((p: any) => p.module)
      if (isKtdbclAllowed) {
        if (!readableModules.includes("WEEKLY_REPORTS")) readableModules.push("WEEKLY_REPORTS")
        WORKHUB_MODULE_CODES.forEach((code) => {
          if (!readableModules.includes(code)) readableModules.push(code)
        })
      } else {
        readableModules = readableModules.filter(
          (m: string) => m !== "WEEKLY_REPORTS" && !m.startsWith("WORKHUB_")
        )
      }

      APP_CATEGORIES.forEach((cat: any) => {
        cat.modules.forEach((m: any) => {
          if (m.subModules && m.subModules.length > 0) {
            const hasReadableSub = m.subModules.some((sub: any) => readableModules.includes(sub.code))
            if (hasReadableSub && !readableModules.includes(m.code)) {
              readableModules.push(m.code)
            }
          }
        })
      })
      if (readableModules.includes("QL_DGNL") || readableModules.includes("COMPETENCY_ASSESSMENT")) {
        ;["COMPETENCY_IMPORT", "COMPETENCY_SUBJECTS", "COMPETENCY_ALIASES", "COMPETENCY_HISTORY"].forEach((code) => {
          if (!readableModules.includes(code)) readableModules.push(code)
        })
      }
      if (readableModules.includes("KTDBCL_GRADE_CTQT")) hasCtqtAccess = true
      if (subjectScope?.hasExplicitSubjectAssignment) {
        ;[
          "KTDBCL_GRADE_REMARKS",
          "KTDBCL_GRADE_CTQT",
          "KTDBCL_THONG_KE_BAO_CAO",
          "KTDBCL_TK_DIEM_TB",
          "KTDBCL_TK_TIEN_DO",
          "KTDBCL_TK_DUYET_MO_SO",
          "KTDBCL_TK_PHAN_HOI",
          "KTDBCL_PHAN_TICH_THKQ",
          "KTDBCL_GIAM_SAT_TIEN_DO",
          "KTDBCL_GSTD_HS_THIEU_DIEM",
          "KTDBCL_GSTD_TINH_HINH_NHAP",
          "KTDBCL_XUAT_BANG_DIEM",
        ].forEach((code) => {
          if (!readableModules.includes(code)) readableModules.push(code)
        })
      }
    }

    if (teacher) {
      // Stage 2: Parallelize teacher-dependent queries (cuts 5 sequential round-trips to 1)
      const [homeroomClassesCount, specialAssigns, target, eligibleJourneyClasses, ctqtAssignmentCount] = await Promise.all([
        prisma.class
          .count({
            where: {
              OR: [
                { homeroomTeacherId: teacher.id },
                { homeroomTeacherId: { contains: teacher.id } },
              ],
            },
          })
          .catch(() => 0),
        pAny.specialTeachingAssignment
          ? pAny.specialTeachingAssignment
              .findMany({
                where: {
                  teacherId: teacher.id,
                  status: "ACTIVE",
                  ...(activeYear?.id ? { academicYearId: activeYear.id } : {}),
                },
                select: {
                  subject: { select: { code: true } },
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
        activeYear
          ? prisma.teacherAcademicYearTarget
              .findUnique({
                where: {
                  teacherId_academicYearId: {
                    teacherId: teacher.id,
                    academicYearId: activeYear.id,
                  },
                },
              })
              .catch(() => null)
          : Promise.resolve(null),
        hasSkylineJourneyAccess
          ? Promise.resolve(null)
          : getEligibleSkylineJourneyClassMapForTeacher(teacher.id, activeYear?.id).catch(() => null),
        hasCtqtAccess
          ? Promise.resolve(0)
          : prisma.ctqtTeachingAssignment
              .count({ where: { OR: [{ primaryTeacherId: teacher.id }, { delegatedTeacherId: teacher.id }] } })
              .catch(() => 0),
      ])
      if (ctqtAssignmentCount > 0) hasCtqtAccess = true

      isGVCN = homeroomClassesCount > 0 || Boolean(teacher.homeroomClass && teacher.homeroomClass.trim())
      const upperRole = (roleCode || "").toUpperCase().trim()
      const posLower = (teacher.position || "").toLowerCase().trim()
      isTTCM =
        ["TTCM", "TPCM", "TO_TRUONG", "TO_PHO", "NHOM_TRUONG", "NHOM_TRUONG_CM"].includes(upperRole) ||
        posLower.includes("tổ trưởng") ||
        posLower.includes("tổ phó") ||
        posLower.includes("ttcm") ||
        posLower.includes("tpcm") ||
        Boolean(
          teacher.departmentAssignments?.some((da: any) => {
            const p = String(da.position || "").toLowerCase()
            return p.includes("tổ trưởng") || p.includes("tổ phó") || p.includes("ttcm") || p.includes("tpcm") || p.includes("nhóm trưởng")
          })
        )

      assignedSpecialSubjects = Array.from(
        new Set(
          (specialAssigns || [])
            .map((sa: any) => String(sa.subject?.code || "").toUpperCase().trim())
            .filter(Boolean)
        )
      )

      if (!hasSkylineJourneyAccess && eligibleJourneyClasses) {
        hasSkylineJourneyAccess = eligibleJourneyClasses.size > 0
      }

      const blockCMClean = (teacher.departmentRel?.blockCM || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      const deptNameClean = (teacher.departmentRel?.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      isPreschoolTeacher =
        ['GV_MN', 'BGH_MN', 'MN', 'MAM_NON', 'BGH MAM NON', 'BGH_MAM_NON'].includes((roleCode || '').toUpperCase()) ||
        blockCMClean.includes("mam non") ||
        deptNameClean.includes("mam non")

      // Kiểm tra chức vụ: "Chỉ áp dụng cho tài khoản GV không có chức vụ"
      const NON_CHUC_VU = ["", "gv", "gvbm", "gvcn", "giáo viên", "giao vien", "giáo viên bộ môn", "giáo viên chủ nhiệm", "teacher", "homeroom teacher"]
      const LEADERSHIP_ROLES = ["ADMIN", "SUPER_ADMIN", "ADMINISTRATOR", "TTCM", "TPCM", "TO_TRUONG", "TO_PHO", "TBP", "TRUONG_BO_PHAN", "PHO_BO_PHAN", "GDCS", "GĐCS", "GD_CS", "GĐ_CS", "GIAM_DOC_CO_SO", "BAN_DHCM", "TB_DHCM", "QLCM", "BGH", "BGH_MN", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "NHOM_TRUONG", "NHOM_TRUONG_CM"]

      const hasChucVu =
        LEADERSHIP_ROLES.includes((roleCode || "").toUpperCase().trim()) ||
        (teacher.position && !NON_CHUC_VU.includes(teacher.position.toLowerCase().trim())) ||
        teacher.departmentAssignments?.some((da: any) => da.position && !NON_CHUC_VU.includes(da.position.toLowerCase().trim())) ||
        (teacher.divisionAssignments && teacher.divisionAssignments.length > 0)

      if (activeYear) {
        if (target?.confirmed && target.observerType) {
          confirmedTeacherStatus = {
            teacherName: teacher.teacherName || "",
            teacherCode: teacher.teacherCode || null,
            observerType: target.observerType,
            isNewTeacher: target.observerType === "Giáo viên mới",
          }
        }

        // "GV nào đã xác nhận thì không hiển thị"
        if (!hasChucVu && (!target || !target.confirmed)) {
          unconfirmedTeacherData = {
            teacherId: teacher.id,
            teacherName: teacher.teacherName || "",
            academicYearName: activeYear.name || "",
            academicYearId: activeYear.id,
            currentObserverType: target?.observerType || null
          };
        }
      }
    }
  } catch (err) {
    console.error("Error querying teacher/permissions in layout:", err)
  }

  return (
    <div className="teacher-layout-wrapper flex min-h-dvh text-xs font-medium text-slate-800 bg-[#F8FAFC]">
      <Sidebar role="TEACHER" permissionModules={readableModules} actualRole={roleCode} isGVCN={isGVCN} isTTCM={isTTCM} isPreschoolTeacher={isPreschoolTeacher} assignedSpecialSubjects={assignedSpecialSubjects} hasSkylineJourneyAccess={hasSkylineJourneyAccess} hasCtqtAccess={hasCtqtAccess} />
      <main className="flex-1 flex flex-col relative min-w-0 overflow-x-hidden md:overflow-x-auto bg-[#F8FAFC]">
        <header className="teacher-layout-header h-14 md:h-16 border-b border-[#E2E8F0] border-t-2 border-t-[#003B3A] bg-white/95 backdrop-blur-md sticky top-0 z-30 flex items-center justify-between px-3 sm:px-6 shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <MobileMenuTrigger />
            <div className="flex items-center gap-2">
              <img 
                src="/logo.png" 
                alt="Sky-Line" 
                className="h-7 w-auto object-contain md:hidden" 
              />
              <div className="flex flex-col">
                <span className="text-xs md:text-sm font-bold text-slate-900 tracking-tight flex items-center gap-2">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#003B3A] text-white text-[11px] font-bold tracking-normal">
                    SQMS
                  </span>
                  <span className="hidden md:inline text-xs font-semibold text-slate-600">Không gian Giáo viên</span>
                  {confirmedTeacherStatus && (
                    <span className="hidden lg:inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-0.5 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-[11px] font-semibold text-[#003B3A] shadow-2xs tabular-nums">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00A19A] shrink-0" />
                      <span className="font-bold truncate max-w-[160px]">{confirmedTeacherStatus.teacherName}</span>
                      {confirmedTeacherStatus.teacherCode && (
                        <span className="text-slate-400 font-medium">({confirmedTeacherStatus.teacherCode})</span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-bold border ${
                          confirmedTeacherStatus.isNewTeacher
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {confirmedTeacherStatus.isNewTeacher ? "GV mới (< 2 năm)" : "GV thâm niên (≥ 2 năm)"}
                      </span>
                    </span>
                  )}
                </span>
                <span className="md:hidden text-[10px] text-[#00736E] font-semibold leading-none mt-0.5 flex items-center gap-1">
                  <span>Giáo viên</span>
                  {confirmedTeacherStatus && (
                    <span className="text-slate-500">
                      • {confirmedTeacherStatus.isNewTeacher ? "GV mới (< 2 năm)" : "GV ≥ 2 năm"}
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Container cho Cơ sở (Hill / Global / Hệ thống) và Chế độ Quản lý / Cá nhân trên cùng dòng SQMS */}
            <div id="teacher-top-header-slot" className="hidden sm:flex items-center gap-2 ml-2 sm:ml-4" />
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
             <div className="hidden md:flex items-center gap-2 sm:gap-3"><LanguageSwitcher /><AcademicYearSelector /></div>

             <NotificationBell />
             <UserMenu session={session} />
          </div>
        </header>
        <div className="p-3.5 sm:p-6 md:p-7 pb-24 md:pb-12 flex-1 text-sm font-normal text-slate-800">
          {children}
        </div>
        
        <PwaBottomNav role="TEACHER" />

        {unconfirmedTeacherData && (
          <TeacherExperienceGlobalModal
            teacherId={unconfirmedTeacherData.teacherId}
            teacherName={unconfirmedTeacherData.teacherName}
            academicYearName={unconfirmedTeacherData.academicYearName}
            academicYearId={unconfirmedTeacherData.academicYearId}
            currentObserverType={unconfirmedTeacherData.currentObserverType}
          />
        )}
      </main>
    </div>
  )
}
