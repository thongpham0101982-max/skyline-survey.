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
}

type CellState = { minutes: string; allowSameSession: boolean }

const pairKey = (a: string, b: string) => [a, b].sort().join("::")

/**
 * Ma trận thời gian di chuyển giữa các cơ sở: mỗi cặp cơ sở nhập một lần (lưu cả hai chiều).
 * Đây là dữ liệu bắt buộc để kiểm tra GV dạy liên cơ sở theo giờ thực.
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
      map[p.key] = rule
        ? { minutes: String(rule.minTravelMinutes), allowSameSession: rule.allowSameSession }
        : { minutes: "", allowSameSession: true }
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

  const configuredCount = pairs.filter((p) => initial[p.key]?.minutes !== "").length
  const dirty = pairs.some(
    (p) =>
      cells[p.key]?.minutes !== initial[p.key]?.minutes ||
      cells[p.key]?.allowSameSession !== initial[p.key]?.allowSameSession
  )

  const save = async () => {
    const entries = pairs
      .filter((p) => cells[p.key] && cells[p.key].minutes.trim() !== "")
      .map((p) => ({
        campusA: p.a.id,
        campusB: p.b.id,
        minTravelMinutes: Number(cells[p.key].minutes),
        allowSameSession: cells[p.key].allowSameSession,
      }))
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
    toast.success(`Đã lưu thời gian di chuyển cho ${res.saved} cặp cơ sở.`)
    await onSaved()
  }

  if (pairs.length === 0) return null

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3 tabular-nums">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-[#003B3A]">Ma trận thời gian di chuyển giữa các cơ sở</h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Nhập số phút đi lại thực tế cho từng cặp cơ sở (áp dụng cả hai chiều). Đã khai báo{" "}
            <strong className={configuredCount === pairs.length ? "text-[#059669]" : "text-[#D97706]"}>
              {configuredCount}/{pairs.length}
            </strong>{" "}
            cặp; cặp chưa khai báo đang tạm tính 40 phút và cấm dạy hai cơ sở trong cùng buổi.
          </p>
        </div>
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] disabled:opacity-50 cursor-pointer"
        >
          {saving ? "Đang lưu..." : "Lưu ma trận"}
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F8FAFC] border-y border-[#E2E8F0]">
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600">Cặp cơ sở</th>
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600 w-40">Thời gian di chuyển (phút)</th>
              <th className="py-2 px-3 text-[11px] font-semibold text-slate-600">Cho phép dạy hai cơ sở trong cùng buổi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs">
            {pairs.map((p) => {
              const cell = cells[p.key] || { minutes: "", allowSameSession: true }
              return (
                <tr key={p.key}>
                  <td className="py-2 px-3 font-medium text-slate-800">
                    {p.a.displayName} ↔ {p.b.displayName}
                  </td>
                  <td className="py-2 px-3">
                    <input
                      type="number"
                      min={0}
                      max={240}
                      placeholder="Chưa khai báo"
                      value={cell.minutes}
                      onChange={(e) =>
                        setCells((prev) => ({ ...prev, [p.key]: { ...cell, minutes: e.target.value } }))
                      }
                      className="w-32 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs focus:border-[#00A19A] focus:outline-none"
                    />
                  </td>
                  <td className="py-2 px-3">
                    <label className="inline-flex items-center gap-2 text-slate-700">
                      <input
                        type="checkbox"
                        checked={cell.allowSameSession}
                        onChange={(e) =>
                          setCells((prev) => ({ ...prev, [p.key]: { ...cell, allowSameSession: e.target.checked } }))
                        }
                        className="accent-[#003B3A]"
                      />
                      <span>{cell.allowSameSession ? "Có, nếu đủ thời gian di chuyển" : "Không"}</span>
                    </label>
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
