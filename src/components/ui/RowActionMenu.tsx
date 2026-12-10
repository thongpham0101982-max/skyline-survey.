"use client"

import React, { useEffect, useRef, useState } from "react"
import { ChevronDown, MoreHorizontal } from "lucide-react"

export interface RowActionItem {
  id: string
  label: string
  icon?: React.ReactNode
  onClick: () => void
  disabled?: boolean
  disabledReason?: string
  danger?: boolean
  hidden?: boolean
  dividerBefore?: boolean
}

interface RowActionMenuProps {
  items: RowActionItem[]
  ariaLabel?: string
  align?: "left" | "right"
  buttonClassName?: string
  /** Khi có nhãn: hiển thị nút dạng "Thêm ▾" (dùng cho thanh công cụ trang) thay vì nút "⋯". */
  label?: string
  /** Icon đứng trước nhãn (chỉ dùng khi có label). */
  labelIcon?: React.ReactNode
}

/**
 * Menu thao tác dòng chuẩn Sky-Line Academic Ledger ("⋯").
 * Dùng để gom các thao tác ít dùng trên mỗi dòng bảng, giữ mỗi dòng tối đa 1 nút chính trực tiếp.
 * Hỗ trợ bàn phím (Escape), click ngoài để đóng, focus ring chuẩn #00A19A và nhãn truy cập (aria-label).
 */
export function RowActionMenu({
  items,
  ariaLabel = "Thao tác khác",
  align = "right",
  buttonClassName = "",
  label,
  labelIcon,
}: RowActionMenuProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const visibleItems = items.filter((item) => !item.hidden)

  useEffect(() => {
    if (!open) return

    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }

    document.addEventListener("mousedown", handleClickOutside)
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleClickOutside)
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [open])

  if (visibleItems.length === 0) return null

  return (
    <div ref={containerRef} className="relative inline-block text-left">
      <button
        ref={triggerRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((prev) => !prev)
        }}
        aria-label={label ? undefined : ariaLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label ? undefined : ariaLabel}
        className={`inline-flex h-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:border-[#00A19A]/40 hover:bg-[#F0FDFA] hover:text-[#00736E] focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 ${
          label ? "gap-1.5 px-3 text-xs font-medium" : "w-8"
        } ${buttonClassName}`}
      >
        {label ? (
          <>
            {labelIcon && <span className="flex h-3.5 w-3.5 items-center justify-center" aria-hidden="true">{labelIcon}</span>}
            <span>{label}</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </>
        ) : (
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-50 mt-1.5 min-w-[200px] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg ring-1 ring-slate-900/5 ${
            align === "left" ? "left-0" : "right-0"
          }`}
        >
          {visibleItems.map((item, idx) => (
            <React.Fragment key={item.id}>
              {item.dividerBefore && idx > 0 && (
                <div className="my-1 h-px bg-slate-100" role="separator" />
              )}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                title={item.disabled && item.disabledReason ? item.disabledReason : item.label}
                onClick={() => {
                  if (item.disabled) return
                  setOpen(false)
                  item.onClick()
                }}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 ${
                  item.disabled
                    ? "cursor-not-allowed text-slate-300"
                    : item.danger
                      ? "text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      : "text-slate-700 hover:bg-[#F0FDFA] hover:text-[#005854]"
                }`}
              >
                {item.icon && (
                  <span className="flex h-4 w-4 shrink-0 items-center justify-center" aria-hidden="true">
                    {item.icon}
                  </span>
                )}
                <span className="flex-1 truncate">{item.label}</span>
              </button>
            </React.Fragment>
          ))}
        </div>
      )}
    </div>
  )
}
