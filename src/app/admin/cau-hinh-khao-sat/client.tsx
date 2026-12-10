"use client"

import Link from "next/link"
import { useSearchParams, useRouter, usePathname } from "next/navigation"
import { FileSpreadsheet, ShieldAlert } from "lucide-react"
import { InputAssessmentsClient } from "../input-assessments/client"
import { PreschoolTemplatesConfigHub } from "@/components/preschool/PreschoolTemplatesConfigHub"
import { EntranceLevelSwitcher } from "@/components/entrance/EntranceLevelSwitcher"
import { resolveEntrancePermissions } from "@/lib/entrance-progress/permissions"

interface SurveyConfigClientProps {
  initialTab: string
  academicYears: any[]
  campuses: any[]
  giaoVuCSUsers: any[]
  nhomTruongUsers?: any[]
  teachers: any[]
  departments: any[]
  
  // K12
  examBoardUsers: any[]
  gdcsUsers: any[]
  subjects: any[]
  eduSystems: any[]
  gradesK12: string[]
  configs: any[]
  rolePermissions: any[]
  destinationSchools?: any[]

  // Mầm non
  gradesPreschool: string[]

  // User
  currentUser: any
}

export function SurveyConfigClient({
  initialTab,
  academicYears,
  campuses,
  giaoVuCSUsers,
  nhomTruongUsers = [],
  teachers,
  departments,
  examBoardUsers,
  gdcsUsers,
  subjects,
  eduSystems,
  gradesK12,
  configs,
  rolePermissions,
  destinationSchools = [],
  gradesPreschool,
  currentUser
}: SurveyConfigClientProps) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const perms = resolveEntrancePermissions(currentUser?.role, rolePermissions)
  const hasK12Permission = perms.canConfig && perms.canAccessK12
  const hasPreschoolPermission = perms.canConfig && perms.canAccessPreschool

  // Xác định tab đang hoạt động
  const paramTab = searchParams.get("tab") || initialTab
  let activeTab: "k12" | "preschool" | "" = ""

  if (paramTab === "preschool" && hasPreschoolPermission) {
    activeTab = "preschool"
  } else if (paramTab === "k12" && hasK12Permission) {
    activeTab = "k12"
  } else {
    if (hasK12Permission) activeTab = "k12"
    else if (hasPreschoolPermission) activeTab = "preschool"
  }

  const handleTabChange = (tabName: "k12" | "preschool") => {
    const params = new URLSearchParams(searchParams.toString())
    params.set("tab", tabName)
    router.replace(`${pathname}?${params.toString()}`)
  }

  // Trường hợp không có bất kỳ quyền nào
  if (!hasK12Permission && !hasPreschoolPermission) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] px-4">
        <div className="w-16 h-16 flex items-center justify-center mb-4 text-xs font-semibold">
          <ShieldAlert className="w-8 h-8 text-rose-500" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Không có quyền truy cập</h2>
        <p className="text-sm text-slate-500 text-center max-w-md">
          Tài khoản của bạn không được phân quyền truy cập trang Cấu hình Khảo sát. Vui lòng liên hệ Quản trị viên để được hỗ trợ.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-4 max-w-[1440px] mx-auto">
      {/* Sky-Line Academic Ledger Masthead */}
      <header className="bg-white border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-2xs rounded-2xl px-4 py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1] text-[11px] font-semibold whitespace-nowrap">
              Thiết lập hệ thống
            </span>
            <h1 className="text-base sm:text-lg font-bold text-[#003B3A] tracking-tight">
              Cấu hình khảo sát đầu vào
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {activeTab === "k12"
              ? "Thiết lập danh mục, môn khảo sát, cấu hình theo khối, quy chế tuyển sinh và file điểm KSĐV (Phổ thông K-12)"
              : "Thiết lập tiêu chí đánh giá phát triển, lĩnh vực và danh mục hệ đào tạo bậc Mầm non"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTab === "k12" && hasK12Permission && (
            <Link
              href="/admin/cau-hinh-file-diem-ksdv"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#003B3A] bg-[#F0FDFA] border border-[#99F6E4] hover:bg-[#CCFBF1] transition-colors whitespace-nowrap"
              title="Thiết lập cấu trúc cột điểm, công thức & mapping xuất file điểm KSĐV cho Phổ thông K-12"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#008B85]" />
              <span>Cấu hình file điểm KSĐV</span>
            </Link>
          )}
          <EntranceLevelSwitcher
            activeLevel={activeTab === "preschool" ? "preschool" : "k12"}
            onChange={handleTabChange}
            canAccessK12={hasK12Permission}
            canAccessPreschool={hasPreschoolPermission}
            k12Label="Phổ thông K-12"
            preschoolLabel="Mầm non"
          />
        </div>
      </header>

      {/* Tab Contents */}
      <div className="transition-all duration-200">
        {activeTab === "k12" && hasK12Permission && (
          <InputAssessmentsClient
            mode="config"
            academicYears={academicYears}
            campuses={campuses}
            examBoardUsers={examBoardUsers}
            giaoVuCSUsers={giaoVuCSUsers}
            gdcsUsers={gdcsUsers}
            subjects={subjects}
            eduSystems={eduSystems}
            grades={gradesK12}
            configs={configs}
            teachers={teachers}
            departments={departments}
            currentUser={currentUser}
            rolePermissions={rolePermissions}
            destinationSchools={destinationSchools}
          />
        )}

        {activeTab === "preschool" && hasPreschoolPermission && (
          <PreschoolTemplatesConfigHub
            campuses={campuses}
            grades={gradesPreschool}
          />
        )}
      </div>
    </div>
  )
}
