"use client"

import React, { Suspense, useEffect, useRef, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Building2, UserCheck, GraduationCap, HeartHandshake, Eye, ChevronDown, Check } from "lucide-react"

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
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const viewParam = (searchParams.get("view") || "").toUpperCase()
  const currentMode: RoleViewKey =
    pathname?.startsWith("/admin/co-van-hoc-tap") &&
    (viewParam === "GVCN" || viewParam === "HOC_SINH" || viewParam === "PHHS")
      ? (viewParam as RoleViewKey)
      : "ADMIN"

  const activeOption = ROLE_OPTIONS.find(o => o.id === currentMode) || ROLE_OPTIONS[0]
  const ActiveIcon = activeOption.icon

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }
    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  const handleSelect = (mode: RoleViewKey) => {
    setOpen(false)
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
    <div ref={containerRef} className="relative flex items-center shrink-0">
      <button
        type="button"
        onClick={() => setOpen(prev => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Chế độ xem hiển thị theo vai trò"
        title="Chế độ xem hiển thị theo vai trò"
        className="inline-flex items-center gap-1.5 p-1 pl-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#008B85]/50 transition-colors cursor-pointer"
      >
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
          <Eye className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
          <span className="hidden sm:inline">Xem theo:</span>
        </span>
        <span
          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors ${
            currentMode === "ADMIN"
              ? "bg-[#003B3A] text-white"
              : "bg-[#008B85] text-white"
          }`}
        >
          <ActiveIcon className="w-3 h-3 shrink-0" />
          <span>{activeOption.label}</span>
          <ChevronDown className={`w-3 h-3 opacity-80 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
        </span>
      </button>

      {open && (
        <div
          role="listbox"
          aria-label="Chọn giao diện xem theo vai trò"
          className="absolute left-0 top-full mt-1.5 w-44 rounded-xl bg-white border border-[#E2E8F0] shadow-lg py-1 z-50"
        >
          {ROLE_OPTIONS.map(opt => {
            const Icon = opt.icon
            const active = currentMode === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => handleSelect(opt.id)}
                className={`w-full px-3 py-2 text-left text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#F0FDFA] text-[#003B3A]"
                    : "text-slate-600 hover:bg-[#F8FAFC] hover:text-[#003B3A]"
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Icon className={`w-3.5 h-3.5 ${active ? "text-[#008B85]" : "text-slate-400"}`} />
                  <span>{opt.label}</span>
                </span>
                {active && <Check className="w-3.5 h-3.5 text-[#008B85] shrink-0" />}
              </button>
            )
          })}
        </div>
      )}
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
