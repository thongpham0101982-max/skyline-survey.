"use client"

import { Baby, GraduationCap } from "lucide-react"

export interface EntranceLevelSwitcherProps {
  activeLevel: "k12" | "preschool"
  onChange: (level: "k12" | "preschool") => void
  canAccessK12?: boolean
  canAccessPreschool?: boolean
  k12Label?: string
  preschoolLabel?: string
  k12Badge?: string | number
  preschoolBadge?: string | number
  className?: string
}

/**
 * Unified Sky-Line Academic Ledger switcher for K-12 vs Preschool.
 * Automatically hides when the user only has permission for a single level,
 * showing a compact single-level badge instead to avoid clutter.
 */
export function EntranceLevelSwitcher({
  activeLevel,
  onChange,
  canAccessK12 = true,
  canAccessPreschool = true,
  k12Label = "Phổ thông K-12",
  preschoolLabel = "Bậc Mầm non",
  k12Badge,
  preschoolBadge,
  className = "",
}: EntranceLevelSwitcherProps) {
  if (!canAccessK12 && !canAccessPreschool) return null

  // Single-level role: show a clean non-interactive scope pill instead of a 2-tab switcher
  if (canAccessK12 !== canAccessPreschool) {
    const isK12 = canAccessK12
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold tabular-nums ${
          isK12
            ? "bg-[#003B3A] border-[#003B3A] text-white"
            : "bg-[#D97706] border-[#D97706] text-white"
        } ${className}`}
      >
        {isK12 ? (
          <GraduationCap className="w-3.5 h-3.5 text-[#5EEAD4]" />
        ) : (
          <Baby className="w-3.5 h-3.5 text-amber-100" />
        )}
        <span>{isK12 ? k12Label : preschoolLabel}</span>
        {isK12 && k12Badge !== undefined && (
          <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-bold">
            {k12Badge}
          </span>
        )}
        {!isK12 && preschoolBadge !== undefined && (
          <span className="px-1.5 py-0.5 rounded-md bg-white/20 text-white text-[10px] font-bold">
            {preschoolBadge}
          </span>
        )}
      </div>
    )
  }

  return (
    <div
      className={`flex w-full sm:w-auto p-1 bg-[#F1F5F9] rounded-xl gap-1.5 shrink-0 border border-[#CBD5E1] tabular-nums ${className}`}
    >
      <button
        type="button"
        onClick={() => onChange("k12")}
        className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap border ${
          activeLevel === "k12"
            ? "bg-[#003B3A] border-[#003B3A] text-white shadow-sm ring-2 ring-[#003B3A]/20"
            : "bg-white border-[#003B3A]/20 text-[#003B3A] hover:bg-[#F0FDFA] hover:border-[#00736E]"
        }`}
      >
        <GraduationCap
          className={`w-3.5 h-3.5 ${
            activeLevel === "k12" ? "text-[#5EEAD4]" : "text-[#00736E]"
          }`}
        />
        <span>{k12Label}</span>
        {k12Badge !== undefined && (
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
              activeLevel === "k12"
                ? "bg-white/20 text-white"
                : "bg-[#F0FDFA] text-[#00736E] border border-[#CCFBF1]"
            }`}
          >
            {k12Badge}
          </span>
        )}
      </button>
      <button
        type="button"
        onClick={() => onChange("preschool")}
        className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all duration-150 cursor-pointer whitespace-nowrap border ${
          activeLevel === "preschool"
            ? "bg-[#D97706] border-[#D97706] text-white shadow-sm ring-2 ring-[#D97706]/25"
            : "bg-amber-50/80 border-amber-200 text-amber-800 hover:bg-amber-100/80 hover:border-amber-400"
        }`}
      >
        <Baby
          className={`w-3.5 h-3.5 ${
            activeLevel === "preschool" ? "text-amber-100" : "text-amber-600"
          }`}
        />
        <span>{preschoolLabel}</span>
        {preschoolBadge !== undefined && (
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
              activeLevel === "preschool"
                ? "bg-white/20 text-white"
                : "bg-white text-amber-800 border border-amber-200"
            }`}
          >
            {preschoolBadge}
          </span>
        )}
      </button>
    </div>
  )
}
