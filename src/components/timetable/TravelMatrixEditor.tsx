"use client"

import React, { useMemo, useState } from "react"
import toast from "react-hot-toast"
import { saveTimetableTravelMatrixAction } from "@/app/admin/thoi-khoa-bieu/actions"

interface CampusOption {
  id: string
  displayName: string
}

interface TravelRuleRow {
  fromCampusId: string
  toCampusId: string
  minTravelMinutes: number
  allowSameSession: boolean
  allowSameDay?: boolean
}

/**
 * Cách bố trí GV dạy giữa hai cơ sở:
 * - TIME: theo khung giờ, được đổi cơ sở ngay trong buổi nếu đủ phút di chuyển.
 * - SESSION: theo buổi, chỉ đổi cơ sở giữa buổi sáng và buổi chiều.
 * - DAY: theo ngày, ngày nào dạy ở cơ sở này thì không dạy cơ sở kia.
 */
type TravelMode = "TIME" | "SESSION" | "DAY"

type CellState = { minutes: string; mode: TravelMode }

const MODE_OPTIONS: Array<{ value: TravelMode; label: string; short: string }> = [
  { value: "TIME", label: "Theo khung giờ (đổi cơ sở trong buổi nếu đủ phút)", short: "Theo khung giờ" },
  { value: "SESSION", label: "Theo buổi (chỉ đổi cơ sở giữa sáng và chiều)", short: "Theo buổi" },
  { value: "DAY", label: "Theo ngày (không dạy hai cơ sở trong một ngày)", short: "Theo ngày" },
]

// Cặp chưa khai báo: bộ xếp lịch tạm tính 40 phút và không đổi cơ sở trong cùng buổi.
const UNDECLARED: CellState = { minutes: "", mode: "SESSION" }
const DEFAULT_MINUTES = 40

const pairKey = (a: string, b: string) => [a, b].sort().join("::")

function modeOf(rule: TravelRuleRow): TravelMode {
  if (rule.allowSameDay === false) return "DAY"
  return rule.allowSameSession ? "TIME" : "SESSION"
}

/**
 * Bố trí GV liên cơ sở: mỗi cặp cơ sở nhập một lần (lưu cả hai chiều), gồm cách bố trí
 * (theo khung giờ / theo buổi / theo ngày) và số phút đi lại. Có thể đặt nhanh cho mọi cặp của
 * một cơ sở, ví dụ CS4 bố trí theo ngày: GV đến CS4 thì dạy trọn ngày ở đó.
 */
export function TravelMatrixEditor({
  academicYearId,
  campuses,
  travelRules,
  onSaved,
}: {
  academicYearId: string
  campuses: CampusOption[]
  travelRules: TravelRuleRow[]
  onSaved: () => Promise<unknown> | void
}) {
  const pairs = useMemo(() => {
    const list: Array<{ key: string; a: CampusOption; b: CampusOption }> = []
    for (let i = 0; i < campuses.length; i++) {
      for (let j = i + 1; j < campuses.length; j++) {
        list.push({ key: pairKey(campuses[i].id, campuses[j].id), a: campuses[i], b: campuses[j] })
      }
    }
    return list
  }, [campuses])

  const initial = useMemo(() => {
    const map: Record<string, CellState> = {}
    for (const p of pairs) {
      const rule =
        travelRules.find((r) => r.fromCampusId === p.a.id && r.toCampusId === p.b.id) ||
        travelRules.find((r) => r.fromCampusId === p.b.id && r.toCampusId === p.a.id)
      map[p.key] = rule ? { minutes: String(rule.minTravelMinutes), mode: modeOf(rule) } : UNDECLARED
    }
    return map
  }, [pairs, travelRules])

  const [cells, setCells] = useState<Record<string, CellState>>(initial)
  const [saving, setSaving] = useState(false)
  const [syncedFrom, setSyncedFrom] = useState(initial)
  if (syncedFrom !== initial) {
    setSyncedFrom(initial)
    setCells(initial)
  }

  const configuredCount = pairs.filter((p) => initial[p.key] !== UNDECLARED).length
  const isChanged = (key: string) =>
    cells[key]?.minutes !== initial[key]?.minutes || cells[key]?.mode !== initial[key]?.mode
  const dirty = pairs.some((p) => isChanged(p.key))

  /** Chế độ chung của một cơ sở: giống nhau ở mọi cặp thì hiện chế độ đó, khác nhau thì "Hỗn hợp". */
  const campusMode = (campusId: string): TravelMode | "MIXED" => {
    const modes = new Set(
      pairs.filter((p) => p.a.id === campusId || p.b.id === campusId).map((p) => (cells[p.key] || UNDECLARED).mode)
    )
    return modes.size === 1 ? Array.from(modes)[0] : "MIXED"
  }

  const applyCampusMode = (campusId: string, mode: TravelMode) => {
    setCells((prev) => {
      const next = { ...prev }
      for (const p of pairs) {
        if (p.a.id !== campusId && p.b.id !== campusId) continue
        next[p.key] = { ...(prev[p.key] || UNDECLARED), mode }
      }
      return next
    })
  }

  const save = async () => {
    // Lưu cặp đã khai báo trước đó và cặp vừa chỉnh; ô phút để trống dùng mặc định 40 phút.
    const entries = pairs
      .filter((p) => initial[p.key] !== UNDECLARED || isChanged(p.key))
      .map((p) => {
        const cell = cells[p.key] || UNDECLARED
        return {
          campusA: p.a.id,
          campusB: p.b.id,
          minTravelMinutes: cell.minutes.trim() === "" ? DEFAULT_MINUTES : Number(cell.minutes),
          allowSameSession: cell.mode === "TIME",
          allowSameDay: cell.mode !== "DAY",
        }
      })
    if (entries.some((e) => !Number.isFinite(e.minTravelMinutes) || e.minTravelMinutes < 0 || e.minTravelMinutes > 240)) {
      toast.error("Thời gian di chuyển phải là số phút từ 0 đến 240.")
      return
    }
    setSaving(true)
    const res = await saveTimetableTravelMatrixAction({ academicYearId, entries })
    setSaving(false)
    if (!res.success) {
      toast.error(res.error)
      return
    }
    toast.success(`Đã lưu cách bố trí liên cơ sở cho ${res.saved} cặp cơ sở.`)
    await onSaved()
  }

  if (pairs.length === 0) return null

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3 tabular-nums">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-[#003B3A]">Bố trí giáo viên dạy liên cơ sở</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Chọn cách bố trí cho từng cơ sở hoặc từng cặp cơ sở (áp dụng cả hai chiều). Đã khai báo{" "}
            <strong className={configuredCount === pairs.length ? "text-[#059669]" : "text-[#D97706]"}>
              {configuredCount}/{pairs.length}
            </strong>{" "}
            cặp; cặp chưa khai báo tạm tính theo buổi, 40 phút di chuyển.
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] disabled:opacity-50 cursor-pointer"
        >
          {saving ? "Đang lưu..." : "Lưu cách bố trí"}
        </button>
      </div>

      <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
        <div className="text-[11px] font-semibold text-[#003B3A]">Đặt nhanh theo cơ sở</div>
        <p className="text-[11px] text-slate-500">
          Ví dụ CS4 chọn &quot;Theo ngày&quot;: giáo viên đến CS4 thì dạy trọn ngày ở CS4. Lựa chọn áp vào mọi cặp có cơ
          sở đó; chọn sau sẽ ghi đè cặp chung, nên xem lại bảng cặp bên dưới trước khi lưu.
        </p>
        <div className="flex flex-wrap gap-2">
          {campuses.map((c) => {
            const mode = campusMode(c.id)
            return (
              <label
                key={c.id}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs"
              >
                <span className="font-medium text-slate-800">{c.displayName}</span>
                <select
                  value={mode}
                  onChange={(e) => {
                    if (e.target.value !== "MIXED") applyCampusMode(c.id, e.target.value as TravelMode)
                  }}
                  className="rounded-md border border-[#E2E8F0] px-1.5 py-1 text-xs text-[#003B3A] focus:border-[#00A19A] focus:outline-none"
                >
                  {mode === "MIXED" && <option value="MIXED">Hỗn hợp</option>}
                  {MODE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.short}
                    </option>
                  ))}
                </select>
              </label>
            )
          })}
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-y border-[#E2E8F0]">
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600">Cặp cơ sở</th>
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600">Cách bố trí</th>
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600 w-40">Thời gian di chuyển (phút)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs">
            {pairs.map((p) => {
              const cell = cells[p.key] || UNDECLARED
              return (
                <tr key={p.key}>
                  <td className="py-2 px-3 font-medium text-slate-800">
                    {p.a.displayName} ↔ {p.b.displayName}
                    {initial[p.key] === UNDECLARED && !isChanged(p.key) && (
                      <span className="ml-2 text-[11px] font-normal text-[#D97706]">Chưa khai báo</span>
                    )}
                  </td>
                  <td className="py-2 px-3">
                    <select
                      value={cell.mode}
                      onChange={(e) =>
                        setCells((prev) => ({ ...prev, [p.key]: { ...cell, mode: e.target.value as TravelMode } }))
                      }
                      className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#00A19A] focus:outline-none"
                    >
                      {MODE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2 px-3">
                    {cell.mode === "DAY" ? (
                      <span className="text-[11px] text-slate-400">Không áp dụng</span>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        max={240}
                        placeholder={`${DEFAULT_MINUTES} (mặc định)`}
                        value={cell.minutes}
                        onChange={(e) =>
                          setCells((prev) => ({ ...prev, [p.key]: { ...cell, minutes: e.target.value } }))
                        }
                        className="w-32 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs focus:border-[#00A19A] focus:outline-none"
                      />
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
