"use client"

import React from "react"

/**
 * Header trang quản trị gọn — Sky-Line Academic Ledger.
 * Thay cho các "hero banner" gradient lớn: một thẻ trắng, tiêu đề cỡ vừa, mô tả 1 dòng,
 * bộ lọc ngữ cảnh (năm học/học kỳ…) bên phải và thanh tab gạch chân ở đáy.
 *
 * Nguyên tắc bố trí nút: tối đa 1 hành động chính hiển thị trực tiếp (`actions`),
 * các thao tác phụ gom vào <RowActionMenu label="Thêm" … />.
 */
export interface AdminPageHeaderProps {
  title: React.ReactNode
  /** Nhãn nhóm chức năng nhỏ phía trên tiêu đề (vd. "Sổ điểm - Nhận xét"). */
  eyebrow?: React.ReactNode
  icon?: React.ReactNode
  /** Mô tả ngắn — hiển thị 1 dòng, đầy đủ khi hover. */
  description?: string
  /** Dòng phụ dưới tiêu đề (chip phạm vi, trạng thái…). */
  meta?: React.ReactNode
  /** Bộ lọc ngữ cảnh: chọn năm học, học kỳ… */
  controls?: React.ReactNode
  /** Hành động chính + menu "Thêm". */
  actions?: React.ReactNode
  /** Thanh tab (thường là <AdminTabBar />). */
  tabs?: React.ReactNode
  className?: string
}

export function AdminPageHeader({
  title,
  eyebrow,
  icon,
  description,
  meta,
  controls,
  actions,
  tabs,
  className = "",
}: AdminPageHeaderProps) {
  return (
    <header className={`rounded-xl border border-[#E2E8F0] bg-white shadow-xs ${className}`}>
      <div className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon && (
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#003B3A] text-[#5EEAD4]" aria-hidden="true">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            {eyebrow && <div className="text-[11px] font-medium text-[#00736E]">{eyebrow}</div>}
            <h1 className="text-lg font-bold leading-tight tracking-tight text-[#003B3A]">{title}</h1>
            {description && (
              <p className="mt-0.5 max-w-3xl truncate text-xs text-slate-500" title={description}>
                {description}
              </p>
            )}
            {meta && <div className="mt-1.5">{meta}</div>}
          </div>
        </div>
        {(controls || actions) && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 tabular-nums">
            {controls}
            {actions}
          </div>
        )}
      </div>
      {tabs && <div className="border-t border-[#E2E8F0] px-2">{tabs}</div>}
    </header>
  )
}

export interface AdminTabItem<T extends string = string> {
  id: T
  label: React.ReactNode
  icon?: React.ReactNode
  /** Số/nhãn nhỏ cạnh tab (vd. "3/5"). */
  badge?: React.ReactNode
  badgeTone?: "neutral" | "warning"
  hidden?: boolean
}

/** Thanh tab gạch chân, cuộn ngang trên màn hình hẹp. */
export function AdminTabBar<T extends string>({
  items,
  value,
  onChange,
  ariaLabel = "Chức năng",
}: {
  items: AdminTabItem<T>[]
  value: T
  onChange: (id: T) => void
  ariaLabel?: string
}) {
  return (
    <nav role="tablist" aria-label={ariaLabel} className="-mb-px flex items-center gap-1 overflow-x-auto">
      {items
        .filter((t) => !t.hidden)
        .map((t) => {
          const active = t.id === value
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(t.id)}
              className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:bg-[#F0FDFA] ${
                active
                  ? "border-[#00A19A] text-[#003B3A]"
                  : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
              }`}
            >
              {t.icon && (
                <span className={`flex h-3.5 w-3.5 items-center justify-center ${active ? "text-[#00A19A]" : ""}`} aria-hidden="true">
                  {t.icon}
                </span>
              )}
              <span className="whitespace-nowrap">{t.label}</span>
              {t.badge !== undefined && t.badge !== null && t.badge !== false && (
                <span
                  className={`rounded px-1.5 py-px text-[10px] font-semibold tabular-nums ${
                    t.badgeTone === "warning" ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          )
        })}
    </nav>
  )
}

/** Nhóm nút chọn 1 trong N (học kỳ, chế độ xem…). */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  size = "sm",
}: {
  options: { value: T; label: React.ReactNode; title?: string }[]
  value: T
  onChange: (v: T) => void
  ariaLabel?: string
  size?: "sm" | "md"
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex rounded-lg border border-[#E2E8F0] bg-slate-50 p-0.5">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={`rounded-md font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A]/30 ${
              size === "md" ? "px-3.5 py-1.5 text-xs" : "px-3 py-1 text-xs"
            } ${active ? "bg-white text-[#003B3A] shadow-xs ring-1 ring-[#E2E8F0]" : "text-slate-500 hover:text-slate-800"}`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Select chuẩn dùng trong vùng controls của header. */
export const headerSelectClass =
  "h-8 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30"
