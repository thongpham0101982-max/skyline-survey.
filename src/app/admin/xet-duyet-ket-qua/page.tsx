import { getDefaultAcademicYear } from "@/lib/academicYear"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"
import { XetDuyetKetQuaClient } from "./client"
import { EntranceWorkflowStepper } from "@/components/entrance/EntranceWorkflowStepper"
import { hasModulePermission, getDefaultRouteForRole } from "@/lib/permissions"
import {
  isSuperAdminRole,
  isKtdbclEntranceRole,
  isGdcsOrBghEntranceRole,
  isGiaoVuEntranceRole,
  isCampusScopedEntranceRole,
} from "@/lib/entrance-progress/constants"

export const metadata = { title: "Xét duyệt Kết quả | Admin" }
export const dynamic = "force-dynamic";

export default async function XetDuyetKetQuaPage() {
  let session: any = null;
  try {
    session = await auth();
  } catch (e) {
    console.error("Auth error:", e);
  }
  
  if (!session?.user) {
    redirect("/login");
  }

  const rawRole = (session?.user as any)?.role || "";
  const userRole = rawRole.toUpperCase().trim();
  const isAdmin = isSuperAdminRole(userRole) || isKtdbclEntranceRole(userRole);
  const isBghPreschoolRole = ["BGH_MN", "BGH MN", "BGH_MAM_NON", "BGH MẦM NON", "BGH MÂM NON"].includes(userRole);
  const isGdcsRole = isGdcsOrBghEntranceRole(userRole) && !isBghPreschoolRole;
  const isGiaoVuRole = isGiaoVuEntranceRole(userRole);

  const hasK12 =
    isAdmin ||
    isGdcsRole ||
    isGiaoVuRole ||
    await hasModulePermission(rawRole, ["INPUT_ASSESSMENTS_REPORTS", "XDKQ_K12", "XET_DUYET_KET_QUA"]);
  const hasPreschool =
    isAdmin ||
    isBghPreschoolRole ||
    isGdcsRole ||
    isGiaoVuRole ||
    await hasModulePermission(rawRole, ["XDKQ_MAM_NON", "XET_DUYET_MAM_NON", "XET_DUYET_KET_QUA", "PRESCHOOL_INPUT_ASSESSMENTS"]);

  if (!hasK12 && !hasPreschool) {
    const defaultRoute = await getDefaultRouteForRole(rawRole);
    if (defaultRoute && defaultRoute !== "/admin/xet-duyet-ket-qua") {
      redirect(defaultRoute);
    }
  }

  const allowedCampusIds = (session?.user as any)?.campusIds || [];
  let liveCampusIds = [...allowedCampusIds];
  try {
    const currentUserId = (session?.user as any)?.id;
    if (currentUserId) {
      const dbAssignments = await prisma.userCampusAssignment.findMany({
        where: { userId: currentUserId }
      });
      if (dbAssignments.length > 0) {
        liveCampusIds = dbAssignments.map(a => a.campusId);
      }
    }
  } catch (liveError) {
    console.error("Live campusIds fetch error handled:", liveError);
  }
  
  let academicYears: any[] = [];
  let campuses: any[] = [];
  let examBoardUsers: any[] = [];
  let giaoVuCSUsers: any[] = [];
  let gdcsUsers: any[] = [];
  let subjects: any[] = [];
  let eduSystems: any[] = [];
  let grades: string[] = ["1","2","3","4","5","6","7","8","9","10","11","12"];
  let configs: any[] = [];
  let teachers: any[] = [];
  let departments: any[] = [];
  let destinationSchools: any[] = [];
  let mầmNonClasses: any[] = [];
  const preschoolGrades = ["12 đến 18 tháng", "18 đến 24 tháng", "24 đến 36 tháng", "3 đến 4 tuổi", "4 đến 5 tuổi", "5 đến 6 tuổi"];
  
  try {
    const pAny = prisma as any;
    if (pAny) {
      let sigByTeacherId = new Map<string, any>();
      if (pAny.teacherSignatureProfile) {
        const sigProfiles = await pAny.teacherSignatureProfile.findMany().catch(() => []);
        if (Array.isArray(sigProfiles) && sigProfiles.length > 0) {
          sigByTeacherId = new Map<string, any>(sigProfiles.map((sp: any) => [sp.teacherId, sp]));
        }
      }

      if (pAny.academicYear) {
        academicYears = await pAny.academicYear.findMany({ orderBy: { startDate: "desc" } }).catch(() => []);
      }
      if (pAny.class) {
        mầmNonClasses = await pAny.class.findMany({
          where: { level: "Mầm non", status: "ACTIVE" },
          orderBy: { className: "asc" }
        }).catch(() => []);
      }
      if (pAny.campus) {
        const shouldScopeCampus = isCampusScopedEntranceRole(userRole) && liveCampusIds.length > 0;
        campuses = await pAny.campus.findMany({ 
          where: shouldScopeCampus ? { id: { in: liveCampusIds }, status: "ACTIVE" } : { status: "ACTIVE" }, 
          include: { 
            manager: {
              include: {
                teacher: true
              }
            } 
          },
          orderBy: { campusName: "asc" } 
        }).catch(() => []);

        if (sigByTeacherId.size > 0 && Array.isArray(campuses)) {
          campuses = campuses.map((c: any) => {
            if (c?.manager?.teacher?.id) {
              return {
                ...c,
                manager: {
                  ...c.manager,
                  teacher: {
                    ...c.manager.teacher,
                    signatureProfile: sigByTeacherId.get(c.manager.teacher.id) || null
                  }
                }
              };
            }
            return c;
          });
        }
      }
      if (pAny.user) {
        examBoardUsers = await pAny.user.findMany({ 
          where: {
            status: "ACTIVE",
            role: { in: ["KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "ADMIN"] },
            OR: [{ teacher: null }, { teacher: { status: "ACTIVE" } }]
          }, 
          select: { id: true, fullName: true } 
        }).catch(() => []);

        giaoVuCSUsers = await pAny.user.findMany({ 
          where: {
            status: "ACTIVE",
            role: { in: ["GĐ_CS", "GIAO_VU", "GDCS", "GIAO_VU_CS"] },
            OR: [{ teacher: null }, { teacher: { status: "ACTIVE" } }]
          }, 
          select: { id: true, fullName: true } 
        }).catch(() => []);

        const rawGdcsUsers = await pAny.user.findMany({ 
          where: {
            status: "ACTIVE",
            AND: [
              { OR: [{ teacher: null }, { teacher: { status: "ACTIVE" } }] },
              { OR: [{ role: { in: ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "gdcs", "gđcs", "gđ_cs", "gd_cs"] } }, { teacher: { position: { in: ["GĐCS", "GDCS", "GĐ_CS", "GD_CS"] } } }, { teacher: { positions: { contains: "GĐCS" } } }, { teacher: { positions: { contains: "GDCS" } } }] }
            ]
          }, 
          select: { id: true, fullName: true, email: true, teacher: { select: { id: true, teacherCode: true, teacherName: true, email: true, campusId: true } } } 
        }).catch(async () => {
          return await pAny.user.findMany({
            where: {
              status: "ACTIVE",
              role: { in: ["GDCS", "GĐCS", "GD_CS", "GĐ_CS", "gdcs", "gđcs", "gđ_cs", "gd_cs"] },
              OR: [{ teacher: null }, { teacher: { status: "ACTIVE" } }]
            },
            select: { id: true, fullName: true, email: true }
          }).catch(() => []);
        });

        const gdcsAssignMap = new Map<string, string[]>();
        if (rawGdcsUsers.length > 0 && pAny.userCampusAssignment) {
          const allAssigns = await pAny.userCampusAssignment.findMany({
            where: { userId: { in: rawGdcsUsers.map((u: any) => u.id) } },
            select: { userId: true, campusId: true }
          }).catch(() => []);
          for (const a of allAssigns) {
            const arr = gdcsAssignMap.get(a.userId) || [];
            arr.push(a.campusId);
            gdcsAssignMap.set(a.userId, arr);
          }
        }
        gdcsUsers = rawGdcsUsers.map((u: any) => ({
          ...u,
          teacher: u.teacher ? { ...u.teacher, signatureProfile: sigByTeacherId.get(u.teacher.id) || null } : null,
          campusIds: gdcsAssignMap.get(u.id) || (u.teacher?.campusId ? [u.teacher.campusId] : [])
        }));
      }
      if (pAny.assessmentSubject) {
        try {
          subjects = await pAny.assessmentSubject.findMany({ 
            orderBy: { sortOrder: "asc" } 
          });
        } catch (subErr) {
          try {
            subjects = await pAny.assessmentSubject.findMany({ 
              select: { id: true, code: true, name: true, status: true, sortOrder: true },
              orderBy: { sortOrder: "asc" } 
            });
          } catch (subErr2) {
            subjects = [];
          }
        }
      }
      if (pAny.assessmentConfig) {
        configs = await pAny.assessmentConfig.findMany({ 
          orderBy: [{ categoryType: "asc" }, { sortOrder: "asc" }] 
        }).catch(() => []);
      }
      if (pAny.destinationSchool) {
        destinationSchools = await pAny.destinationSchool.findMany({ orderBy: [{ level: "desc" }, { name: "asc" }] }).catch(() => []);
      }
      if (pAny.department) {
        departments = await pAny.department.findMany({ 
          where: { status: "ACTIVE" }, orderBy: { name: "asc" } 
        }).catch(() => []);
      }
      if (pAny.teacher) {
        const rawTeachers = await pAny.teacher.findMany({
          where: { status: "ACTIVE" },
          include: {
            departmentRel: true,
            campus: true,
            user: true
          },
          orderBy: { teacherName: "asc" }
        }).catch(() => []);
        teachers = Array.isArray(rawTeachers)
          ? rawTeachers.map((t: any) => ({
              ...t,
              signatureProfile: sigByTeacherId.get(t.id) || null,
            }))
          : [];
      }
      if (pAny.educationSystem) {
        eduSystems = await pAny.educationSystem.findMany({
          orderBy: { createdAt: "asc" }
        }).catch(() => []);
      }
      if (pAny.academicYear) {
        const activeYear = await getDefaultAcademicYear(pAny);

        if (activeYear) {
          if (pAny.class) {
            const uniqueGrades = await pAny.class.findMany({
              where: { academicYearId: activeYear.id },
              select: { grade: true },
              distinct: ["grade"],
              orderBy: { grade: "asc" }
            }).catch(() => []);
            
            try {
              const dbGrades = uniqueGrades
                .map((g: any) => g.grade)
                .filter(Boolean)
                .filter((g: string) => /^(?:[1-9]|1[0-2])$/.test(String(g).trim()));
              if (dbGrades.length > 0) {
                grades = dbGrades.sort((a: any, b: any) => {
                  const na = parseInt(a);
                  const nb = parseInt(b);
                  if (isNaN(na) || isNaN(nb)) return String(a).localeCompare(String(b));
                  return na - nb;
                });
              }
            } catch (sortError) {
              console.error("Sorting grades error handled:", sortError);
            }
          }
        }
      }
    }
  } catch (error) {
    console.error("Critical XetDuyetKetQuaPage fetch error:", error);
  }

  const safeJson = (data: any) => {
    try {
      if (!data) return [];
      return JSON.parse(JSON.stringify(data));
    } catch (e) {
      return [];
    }
  }

  return (
    <div className="p-3 sm:p-4 lg:p-5 space-y-4">
      <EntranceWorkflowStepper activeStep="approval" />
      <XetDuyetKetQuaClient
        classes={safeJson(mầmNonClasses)}
        academicYears={safeJson(academicYears)}
        campuses={safeJson(campuses)}
        examBoardUsers={safeJson(examBoardUsers)}
        giaoVuCSUsers={safeJson(giaoVuCSUsers)}
        gdcsUsers={safeJson(gdcsUsers)}
        subjects={safeJson(subjects)}
        eduSystems={safeJson(eduSystems)}
        k12Grades={safeJson(grades)}
        preschoolGrades={preschoolGrades}
        configs={safeJson(configs)}
        teachers={safeJson(teachers)}
        departments={safeJson(departments)}
        destinationSchools={safeJson(destinationSchools)}
        currentUser={session?.user ? { id: session.user.id, role: (session.user as any).role, campusIds: liveCampusIds, fullName: session.user.name || '' } : null}
        rolePermissions={await (async () => {
          try {
            const roleCode = (session?.user as any)?.role || "ADMIN";
            const { getRolePermissions } = await import("@/lib/permissions");
            return await getRolePermissions(roleCode);
          } catch (e) {
            console.error("Error fetching permissions for xet-duyet-ket-qua page:", e);
            return [];
          }
        })()}
      />
    </div>
  )
}
