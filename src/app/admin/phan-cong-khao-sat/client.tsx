"use client"
import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import { useState, useEffect, useMemo } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { GraduationCap, ArrowRightLeft, AlertCircle } from "lucide-react"
import { PhanCongK12Client } from "./k12-client"
import { PhanCongMamNonClient } from "./mam-non-client"
import { EntranceLevelSwitcher } from "@/components/entrance/EntranceLevelSwitcher"
import { resolveEntrancePermissions } from "@/lib/entrance-progress/permissions"

function isTransferPeriod(p: any): boolean {
  if (!p) return false
  const name = String(p.name || "").toLowerCase()
  const hasBatch = (p.batches || []).some((b: any) => {
    const bName = String(b?.name || "").toLowerCase()
    return bName.includes("chuyen_he") || bName.includes("chuyển hệ") || bName.includes("chuyen he")
  })
  return name.includes("chuyển hệ") || name.includes("chuyen he") || name.includes("chuyenhe") || hasBatch
}

interface Props {
  academicYears: any[]
  k12Periods: any[]
  preschoolPeriods: any[]
  teachers: any[]
  departments: any[]
  subjects: any[]
  eduSystems: any[]
  k12Grades: string[]
  preschoolGrades: string[]
  campuses: any[]
  giaoVuCSUsers?: any[]
  currentUser?: {
    id: string
    role: string
    campusIds: string[]
    fullName?: string
    email?: string
    primaryCampus?: { id: string; campusCode: string; campusName: string } | null
  } | null
  rolePermissions?: any[]
}

export function PhanCongKhaoSatClient({
  academicYears = [],
  k12Periods = [],
  preschoolPeriods = [],
  giaoVuCSUsers = [],
  teachers = [],
  departments = [],
  subjects = [],
  eduSystems = [],
  k12Grades = [],
  preschoolGrades = [],
  campuses = [],
  currentUser = null,
  rolePermissions = []
}: Props) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const tabParam = searchParams?.get("tab")

  const entrancePerms = useMemo(
    () => resolveEntrancePermissions(currentUser?.role, rolePermissions),
    [currentUser?.role, rolePermissions]
  )
  const hasK12 = entrancePerms.canAssign && entrancePerms.canAccessK12
  const hasPreschool = entrancePerms.canAssign && entrancePerms.canAccessPreschool

  const generalK12Periods = useMemo(
    () => (k12Periods || []).filter((p: any) => !isTransferPeriod(p)),
    [k12Periods]
  )
  const transferPeriods = useMemo(
    () => (k12Periods || []).filter((p: any) => isTransferPeriod(p)),
    [k12Periods]
  )

  // Đặt tab mặc định dựa trên URL query và quyền khả dụng
  const isPreschoolParam = tabParam === "preschool" || tabParam === "mam-non"
  const isTransferParam = tabParam === "transfer" || tabParam === "chuyen-he"
  const defaultTab: "k12" | "preschool" | "transfer" | null =
    isTransferParam && hasK12
      ? "transfer"
      : isPreschoolParam && hasPreschool
      ? "preschool"
      : tabParam === "k12" && hasK12
      ? "k12"
      : hasK12
      ? "k12"
      : hasPreschool
      ? "preschool"
      : null
  const [activeTab, setActiveTab] = useState<"k12" | "preschool" | "transfer" | null>(defaultTab)

  useEffect(() => {
    if ((tabParam === "transfer" || tabParam === "chuyen-he") && hasK12 && activeTab !== "transfer") {
      setActiveTab("transfer")
    } else if ((tabParam === "preschool" || tabParam === "mam-non") && hasPreschool && activeTab !== "preschool") {
      setActiveTab("preschool")
    } else if (tabParam === "k12" && hasK12 && activeTab !== "k12") {
      setActiveTab("k12")
    }
  }, [tabParam, hasPreschool, hasK12])

  const handleTabChange = (newTab: "k12" | "preschool" | "transfer") => {
    setActiveTab(newTab)
    const newParams = new URLSearchParams(searchParams?.toString() || "")
    newParams.set("tab", newTab)
    router.replace(`/admin/phan-cong-khao-sat?${newParams.toString()}`)
  }

  if (!hasK12 && !hasPreschool) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center max-w-md mx-auto">
        <div className="w-16 h-16 flex items-center justify-center mb-5 text-xs font-semibold">
          <AlertCircle className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-base font-black text-slate-800 mb-1">Không có quyền truy cập</h3>
        <p className="text-sm text-slate-500 font-medium leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền truy cập tính năng Phân công K-12 hoặc Phân công Mầm non. Vui lòng liên hệ quản trị viên để biết thêm chi tiết.
        </p>
      </div>
    )
  }

  const activeYearObj = academicYears.find((y: any) => !y.isOff) || academicYears[0]
  const activeYearName = activeYearObj?.name || currentSchoolYearLabel()

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      {/* Sky-Line Academic Ledger Masthead */}
      <header className="bg-white border border-[#E2E8F0] border-l-4 border-l-[#003B3A] rounded-2xl px-4 py-3.5 sm:px-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold whitespace-nowrap">
                Năm học {activeYearName}
              </span>
              <h1 className="text-base sm:text-lg font-bold text-[#003B3A] tracking-tight">
                {activeTab === "preschool"
                  ? "Phân công Giáo viên khảo sát Mầm non"
                  : "Phân công Giáo viên khảo sát Phổ thông K-12"}
              </h1>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5 line-clamp-2 sm:truncate">
              {activeTab === "preschool"
                ? "Điều phối giáo viên đánh giá phát triển, học trải nghiệm, tâm lý & y tế bậc Mầm non theo đợt"
                : "Điều phối giáo viên phụ trách môn thi, tư duy, tâm lý & phỏng vấn định hướng bậc Phổ thông"}
            </p>
          </div>

          <EntranceLevelSwitcher
            activeLevel={activeTab === "preschool" ? "preschool" : "k12"}
            onChange={(lvl) => handleTabChange(lvl === "preschool" ? "preschool" : "k12")}
            canAccessK12={hasK12}
            canAccessPreschool={hasPreschool}
            k12Label="Phổ thông K-12"
            preschoolLabel="Mầm non"
            k12Badge={`${generalK12Periods.length + transferPeriods.length} kỳ`}
            preschoolBadge={`${preschoolPeriods.length} kỳ`}
          />
        </div>

        {/* K-12 Sub-track toggle: Tuyển mới K-12 vs Chuyển hệ */}
        {activeTab !== "preschool" && hasK12 && (
          <div className="pt-2.5 border-t border-[#E2E8F0] flex flex-wrap items-center gap-1.5 tabular-nums">
            <div className="inline-flex items-center gap-1 bg-[#F8FAFC] p-1 rounded-xl border border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => handleTabChange("k12")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "k12"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "text-slate-600 hover:text-[#003B3A] hover:bg-white"
                }`}
              >
                <GraduationCap className={`w-3.5 h-3.5 ${activeTab === "k12" ? "text-[#5EEAD4]" : "text-slate-400"}`} />
                <span>Tuyển mới K-12</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  activeTab === "k12" ? "bg-white/15 text-white" : "bg-slate-200/70 text-slate-600"
                }`}>
                  {generalK12Periods.length} kỳ
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleTabChange("transfer")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === "transfer"
                    ? "bg-amber-600 text-white shadow-2xs"
                    : "text-slate-600 hover:text-amber-700 hover:bg-white"
                }`}
              >
                <ArrowRightLeft className={`w-3.5 h-3.5 ${activeTab === "transfer" ? "text-white" : "text-amber-500"}`} />
                <span>Học sinh Chuyển hệ</span>
                <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                  activeTab === "transfer" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-800"
                }`}>
                  {transferPeriods.length} kỳ
                </span>
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Tab Contents */}
      <div className="transition-all duration-350 ease-in-out">
        {activeTab === "k12" && hasK12 && (
          <PhanCongK12Client
            key="k12"
            mode="k12"
            academicYears={academicYears}
            initialPeriods={generalK12Periods}
            teachers={teachers}
            departments={departments}
            subjects={subjects}
            eduSystems={eduSystems}
            grades={k12Grades}
            campuses={campuses}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
          />
        )}
        {activeTab === "preschool" && hasPreschool && (
          <PhanCongMamNonClient
            academicYears={academicYears}
            initialPeriods={preschoolPeriods}
            teachers={teachers}
            departments={departments}
            campuses={campuses}
            grades={preschoolGrades}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
            giaoVuCSUsers={giaoVuCSUsers}
          />
        )}
        {activeTab === "transfer" && hasK12 && (
          <PhanCongK12Client
            key="transfer"
            mode="transfer"
            academicYears={academicYears}
            initialPeriods={transferPeriods}
            teachers={teachers}
            departments={departments}
            subjects={subjects}
            eduSystems={eduSystems}
            grades={k12Grades}
            campuses={campuses}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
          />
        )}
      </div>
    </div>
  )
}
