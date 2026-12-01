"use client"

import React, { Suspense } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Building2, UserCheck, GraduationCap, HeartHandshake, Eye } from "lucide-react"

type RoleViewKey = "ADMIN" | "GVCN" | "HOC_SINH" | "PHHS"

const ROLE_OPTIONS: Array<{
  id: RoleViewKey
  label: string
  shortLabel: string
  href: string
  icon: React.ComponentType<{ className?: string }>
}> = [
  {
    id: "ADMIN",
    label: "Quản trị",
    shortLabel: "Quản trị",
    href: "/admin/co-van-hoc-tap",
    icon: Building2
  },
  {
    id: "GVCN",
    label: "GVCN",
    shortLabel: "GVCN",
    href: "/admin/co-van-hoc-tap?view=gvcn",
    icon: UserCheck
  },
  {
    id: "HOC_SINH",
    label: "Học sinh",
    shortLabel: "Học sinh",
    href: "/admin/co-van-hoc-tap?view=hoc_sinh",
    icon: GraduationCap
  },
  {
    id: "PHHS",
    label: "Phụ huynh",
    shortLabel: "Phụ huynh",
    href: "/admin/co-van-hoc-tap?view=phhs",
    icon: HeartHandshake
  }
]

function AdminRoleViewSwitcherInner() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()

  const viewParam = (searchParams.get("view") || "").toUpperCase()
  const currentMode: RoleViewKey =
    pathname?.startsWith("/admin/co-van-hoc-tap") &&
    (viewParam === "GVCN" || viewParam === "HOC_SINH" || viewParam === "PHHS")
      ? (viewParam as RoleViewKey)
      : "ADMIN"

  const handleSelect = (mode: RoleViewKey) => {
    if (mode === "ADMIN") {
      if (pathname?.startsWith("/admin/co-van-hoc-tap")) {
        router.push("/admin/co-van-hoc-tap")
      }
      return
    }
    const target = ROLE_OPTIONS.find(o => o.id === mode)
    if (target) router.push(target.href)
  }

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      {/* Desktop segmented pill switcher */}
      <div
        className="hidden xl:inline-flex items-center gap-0.5 p-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]"
        title="Chế độ xem hiển thị theo vai trò"
      >
        <span className="inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-slate-500">
          <Eye className="w-3.5 h-3.5 text-[#008B85]" />
          <span>Xem theo:</span>
        </span>
        {ROLE_OPTIONS.map(opt => {
          const Icon = opt.icon
          const active = currentMode === opt.id
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelect(opt.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors inline-flex items-center gap-1 cursor-pointer ${
                active
                  ? opt.id === "ADMIN"
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : "bg-[#008B85] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-white hover:text-[#003B3A]"
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{opt.label}</span>
            </button>
          )
        })}
      </div>

      {/* Tablet / smaller desktop compact dropdown */}
      <div className="xl:hidden flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
        <Eye className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
        <select
          aria-label="Chế độ xem hiển thị theo vai trò"
          value={currentMode}
          onChange={e => handleSelect(e.target.value as RoleViewKey)}
          className="bg-transparent text-[11px] font-semibold text-[#003B3A] focus:outline-none cursor-pointer"
        >
          {ROLE_OPTIONS.map(opt => (
            <option key={opt.id} value={opt.id}>
              Xem: {opt.shortLabel}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

export function AdminRoleViewSwitcher() {
  return (
    <Suspense fallback={null}>
      <AdminRoleViewSwitcherInner />
    </Suspense>
  )
}
