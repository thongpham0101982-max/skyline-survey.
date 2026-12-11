"use client"

import { useEffect, useRef } from "react"
import { createRoot } from "react-dom/client"

export interface ConfirmDialogOptions {
  title?: string
  confirmLabel?: string
  cancelLabel?: string
  /** Hành động không hoàn tác được (xóa, thu hồi...): nút xác nhận màu Rose. */
  danger?: boolean
}

const DANGER_HINT = /(xóa|xoá|hủy|huỷ|thu hồi|gỡ|reset|đặt lại|vĩnh viễn|không thể hoàn tác|delete|remove)/i

function ConfirmModal({
  message,
  options,
  onClose,
}: {
  message: string
  options: ConfirmDialogOptions
  onClose: (ok: boolean) => void
}) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  const danger = options.danger ?? DANGER_HINT.test(message)

  useEffect(() => {
    confirmRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose(false)
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="ssm-confirm-title"
        aria-describedby="ssm-confirm-message"
        className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white shadow-xl"
      >
        <div className="px-5 pt-5">
          <h2 id="ssm-confirm-title" className="text-sm font-bold text-[#003B3A]">
            {options.title || "Xác nhận thao tác"}
          </h2>
          <p
            id="ssm-confirm-message"
            className="mt-2 max-h-[50vh] overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-slate-700"
          >
            {message}
          </p>
        </div>
        <div className="mt-5 flex justify-end gap-2 border-t border-[#E2E8F0] bg-slate-50 px-5 py-3 rounded-b-xl">
          <button
            type="button"
            onClick={() => onClose(false)}
            className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            {options.cancelLabel || "Hủy"}
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={() => onClose(true)}
            className={`h-9 rounded-lg px-4 text-sm font-semibold text-white ${
              danger ? "bg-[#E11D48] hover:bg-[#BE123C]" : "bg-[#00736E] hover:bg-[#003B3A]"
            }`}
          >
            {options.confirmLabel || (danger ? "Xác nhận" : "Đồng ý")}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Hộp xác nhận thay cho window.confirm: không chặn luồng trình duyệt, đồng nhất giao diện.
 * Dùng: `if (!(await confirmDialog("Xóa bản ghi này?"))) return`
 */
export function confirmDialog(message: unknown, options: ConfirmDialogOptions = {}): Promise<boolean> {
  if (typeof window === "undefined" || typeof document === "undefined") return Promise.resolve(false)
  const text = message == null ? "" : String(message)
  return new Promise<boolean>((resolve) => {
    const host = document.createElement("div")
    document.body.appendChild(host)
    const root = createRoot(host)
    let settled = false
    const close = (ok: boolean) => {
      if (settled) return
      settled = true
      resolve(ok)
      setTimeout(() => {
        root.unmount()
        host.remove()
      }, 0)
    }
    root.render(<ConfirmModal message={text} options={options} onClose={close} />)
  })
}
