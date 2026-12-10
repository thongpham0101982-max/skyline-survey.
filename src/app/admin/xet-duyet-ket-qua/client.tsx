"use client"
import { useState, useEffect, useMemo } from "react"
import Link from "next/link"
import { useSearchParams, useRouter } from "next/navigation"
import { AlertCircle, ClipboardList } from "lucide-react"
import { XetDuyetK12Client } from "./k12-client"
import { XetDuyetMamNonClient } from "./mam-non-client"
import { EntranceLevelSwitcher } from "@/components/entrance/EntranceLevelSwitcher"
import { resolveEntrancePermissions } from "@/lib/entrance-progress/permissions"

interface Props {
  academicYears: any[]
  campuses: any[]
  examBoardUsers: any[]
  giaoVuCSUsers: any[]
  gdcsUsers: any[]
  subjects: any[]
  eduSystems: any[]
  k12Grades: string[]
  preschoolGrades: string[]
  configs: any[]
  teachers: any[]
  departments: any[]
  destinationSchools?: any[]
  currentUser?: { id: string; role: string; campusIds: string[]; fullName?: string } | null
  rolePermissions?: any[]
  classes?: any[]
}

export function XetDuyetKetQuaClient({
  academicYears = [],
  campuses = [],
  examBoardUsers = [],
  giaoVuCSUsers = [],
  gdcsUsers = [],
  subjects = [],
  eduSystems = [],
  k12Grades = [],
  preschoolGrades = [],
  configs = [],
  teachers = [],
  departments = [],
  destinationSchools = [],
  currentUser = null,
  rolePermissions = [],
  classes = []
}: Props) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const tabParam = searchParams?.get("tab")

  const entrancePerms = useMemo(
    () => resolveEntrancePermissions(currentUser?.role, rolePermissions),
    [currentUser?.role, rolePermissions]
  )
  const isReadOnlyViewer = entrancePerms.isReadOnlyApproval
  const hasK12 = entrancePerms.canViewApproval && entrancePerms.canAccessK12
  const hasPreschool = entrancePerms.canViewApproval && entrancePerms.canAccessPreschool

  const isPreschoolParam = tabParam === "preschool" || tabParam === "mam-non"

  const defaultTab = isPreschoolParam && hasPreschool
    ? "preschool"
    : tabParam === "k12" && hasK12
    ? "k12"
    : hasK12 ? "k12" : (hasPreschool ? "preschool" : null)

  const [activeTab, setActiveTab] = useState<"k12" | "preschool" | null>(defaultTab)

  useEffect(() => {
    if ((tabParam === "preschool" || tabParam === "mam-non") && hasPreschool && activeTab !== "preschool") {
      setActiveTab("preschool")
    } else if (tabParam === "k12" && hasK12 && activeTab !== "k12") {
      setActiveTab("k12")
    }
  }, [tabParam, hasPreschool, hasK12])

  const handleTabChange = (newTab: "k12" | "preschool") => {
    setActiveTab(newTab)
    const newParams = new URLSearchParams(searchParams?.toString() || "")
    newParams.set("tab", newTab)
    router.replace(`/admin/xet-duyet-ket-qua?${newParams.toString()}`)
  }

  if (!hasK12 && !hasPreschool) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center max-w-md mx-auto">
        <div className="w-16 h-16 flex items-center justify-center mb-5 text-xs font-semibold">
          <AlertCircle className="w-8 h-8 text-rose-500" />
        </div>
        <h3 className="text-base font-black text-slate-800 mb-1">Không có quyền truy cập</h3>
        <p className="text-sm text-slate-500 font-medium leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền truy cập tính năng Xét duyệt K-12 hoặc Xét duyệt Mầm non. Vui lòng liên hệ quản trị viên để biết thêm chi tiết.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      {/* AUTHORITATIVE ADMISSIONS LEDGER MASTHEAD */}
      <header className="bg-white border border-[#E2E8F0] border-l-4 border-l-[#003B3A] rounded-2xl px-3.5 py-3 sm:px-5 sm:py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="min-w-0 flex flex-col gap-0.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold whitespace-nowrap shrink-0">
              Hội đồng Tuyển sinh
            </span>
            <h1 className="text-base sm:text-lg font-bold text-[#003B3A] tracking-tight sm:whitespace-nowrap">
              {activeTab === "k12" ? "Xét duyệt kết quả đầu vào K-12" : "Xét duyệt đầu vào Mầm non"}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium line-clamp-2 sm:truncate">
            {activeTab === "k12"
              ? "Thẩm định hồ sơ khảo sát năng lực, định hướng đầu vào và phê duyệt trúng tuyển phổ thông"
              : "Đánh giá sự phát triển của trẻ và phê duyệt kết quả tiếp nhận bậc Mầm non"}
          </p>
        </div>

        {/* Actions & Level Switcher */}
        <div className="flex items-center gap-2.5 flex-wrap shrink-0">
          {isReadOnlyViewer && (
            <span
              className="inline-flex items-center px-2.5 py-1 rounded-xl text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 whitespace-nowrap"
              title="Tài khoản Giáo vụ / Tư vấn chỉ được tra cứu tiến độ xét duyệt, không có thẩm quyền phê duyệt kết luận"
            >
              Chế độ theo dõi (Chỉ xem)
            </span>
          )}
          {((activeTab === "k12" && hasK12) || (activeTab === "preschool" && hasPreschool)) && (
            <Link
              href={activeTab === "preschool" ? "/admin/ket-qua-khao-sat?tab=preschool" : "/admin/ket-qua-khao-sat?tab=general"}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#003B3A] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] transition-colors whitespace-nowrap"
              title={
                activeTab === "preschool"
                  ? "Mở bảng tra cứu kết quả theo đợt, danh sách khảo sát lại và theo dõi nhập học Mầm non"
                  : "Mở bảng tra cứu kết quả theo đợt, danh sách khảo sát lại và theo dõi nhập học K-12"
              }
            >
              <ClipboardList className="w-3.5 h-3.5 text-[#008B85]" />
              <span>KQ theo đợt, KS lại &amp; Nhập học</span>
            </Link>
          )}

          <EntranceLevelSwitcher
            activeLevel={activeTab === "preschool" ? "preschool" : "k12"}
            onChange={handleTabChange}
            canAccessK12={hasK12}
            canAccessPreschool={hasPreschool}
            k12Label="Phổ thông K-12"
            preschoolLabel="Bậc Mầm non"
          />
        </div>
      </header>

      {/* Tab Contents */}
      <div className="transition-all duration-350 ease-in-out">
        {activeTab === "k12" && hasK12 && (
          <XetDuyetK12Client
            academicYears={academicYears}
            campuses={campuses}
            examBoardUsers={examBoardUsers}
            giaoVuCSUsers={giaoVuCSUsers}
            gdcsUsers={gdcsUsers}
            subjects={subjects}
            eduSystems={eduSystems}
            grades={k12Grades}
            configs={configs}
            teachers={teachers}
            departments={departments}
            destinationSchools={destinationSchools}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
          />
        )}
        {activeTab === "preschool" && hasPreschool && (
          <XetDuyetMamNonClient
            academicYears={academicYears}
            campuses={campuses}
            giaoVuCSUsers={giaoVuCSUsers}
            grades={preschoolGrades}
            teachers={teachers}
            departments={departments}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
            classes={classes}
          />
        )}
      </div>
    </div>
  )
}
