"use client"

import React, { useMemo, useState } from "react"
import toast from "react-hot-toast"
import {
  deleteTimetableCombinedGroupAction,
  saveTimetableCombinedGroupAction,
} from "@/app/admin/thoi-khoa-bieu/actions"
import { confirmDialog } from "@/lib/confirmDialog"
import type { ManageableScopeGroup } from "@/lib/timetable/types"

interface GroupRow {
  id: string
  name: string
  campusId: string
  subjectId: string
  teacherId: string
  classIds: string[]
  weeklyPeriods: number
  notes: string | null
}

interface Props {
  academicYearId: string
  semester: number
  campusId: string
  campusName: string
  scopeGroup: ManageableScopeGroup
  groups: GroupRow[]
  classes: Array<{ id: string; className: string; grade: string; campusId: string }>
  subjects: Array<{ id: string; subjectCode: string; subjectName: string }>
  teachers: Array<{ id: string; teacherCode: string; teacherName: string }>
  onSaved: () => Promise<unknown> | void
}

const EMPTY_FORM = { id: "", name: "", subjectId: "", teacherId: "", classIds: [] as string[], weeklyPeriods: "0", notes: "" }

/**
 * Khai báo lớp ghép / nhóm học: một GV dạy một môn cho nhiều lớp cùng cơ sở trong cùng tiết.
 * Bộ xếp lịch đặt mỗi buổi ghép vào ô tiết trống của MỌI lớp trong nhóm; bộ kiểm tra không tính
 * các tiết ghép đã khai báo là trùng lịch GV.
 */
export function CombinedGroupsEditor(props: Props) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const campusClasses = useMemo(
    () =>
      props.classes
        .filter((c) => !props.campusId || c.campusId === props.campusId)
        .sort((a, b) => a.className.localeCompare(b.className, "vi", { numeric: true })),
    [props.classes, props.campusId]
  )
  const classesByGrade = useMemo(() => {
    const map = new Map<string, typeof campusClasses>()
    for (const c of campusClasses) {
      const list = map.get(c.grade) || []
      list.push(c)
      map.set(c.grade, list)
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0], "vi", { numeric: true }))
  }, [campusClasses])

  const subjectName = (id: string) => props.subjects.find((s) => s.id === id)?.subjectName || "—"
  const teacherName = (id: string) => {
    const t = props.teachers.find((x) => x.id === id)
    return t ? `${t.teacherName} (${t.teacherCode})` : "—"
  }
  const className = (id: string) => props.classes.find((c) => c.id === id)?.className || id

  const toggleClass = (id: string) =>
    setForm((f) => ({
      ...f,
      classIds: f.classIds.includes(id) ? f.classIds.filter((x) => x !== id) : [...f.classIds, id],
    }))

  const save = async () => {
    if (!props.campusId) {
      toast.error("Hãy chọn một cơ sở cụ thể trên thanh lọc trước khi khai báo lớp ghép.")
      return
    }
    setSaving(true)
    const res = await saveTimetableCombinedGroupAction({
      id: form.id || null,
      academicYearId: props.academicYearId,
      semester: props.semester,
      campusId: props.campusId,
      scopeGroup: props.scopeGroup,
      name: form.name,
      subjectId: form.subjectId,
      teacherId: form.teacherId,
      classIds: form.classIds,
      weeklyPeriods: Number(form.weeklyPeriods || 0),
      notes: form.notes || null,
    })
    setSaving(false)
    if (!res.success) {
      toast.error(res.error)
      return
    }
    toast.success(form.id ? "Đã cập nhật lớp ghép." : "Đã thêm lớp ghép.")
    setForm(EMPTY_FORM)
    await props.onSaved()
  }

  const remove = async (g: GroupRow) => {
    if (!(await confirmDialog(`Xóa lớp ghép "${g.name}"? Các tiết đã xếp không bị xóa, nhưng sẽ bị kiểm tra như tiết thường.`))) {
      return
    }
    const res = await deleteTimetableCombinedGroupAction(g.id)
    if (!res.success) {
      toast.error(res.error)
      return
    }
    toast.success("Đã xóa lớp ghép.")
    if (form.id === g.id) setForm(EMPTY_FORM)
    await props.onSaved()
  }

  return (
    <div className="space-y-4 tabular-nums">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs space-y-3">
        <div>
          <h3 className="text-xs font-bold text-[#003B3A]">
            {form.id ? "Sửa lớp ghép" : "Thêm lớp ghép"} — {props.campusName || "chưa chọn cơ sở"}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Một giáo viên dạy một môn cho nhiều lớp cùng lúc (ví dụ ESL chia trình độ, câu lạc bộ, GDTC ghép). Các lớp phải
            cùng cơ sở và đều được phân công môn này cho giáo viên đó.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tên lớp ghép</label>
            <input
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              placeholder="Ví dụ: ESL khối 6 – nhóm A"
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#00A19A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Môn học</label>
            <select
              value={form.subjectId}
              onChange={(e) => setForm((f) => ({ ...f, subjectId: e.target.value }))}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            >
              <option value="">-- Chọn môn --</option>
              {props.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.subjectName}
                  {s.subjectCode ? ` (${s.subjectCode})` : ""}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Giáo viên dạy ghép</label>
            <select
              value={form.teacherId}
              onChange={(e) => setForm((f) => ({ ...f, teacherId: e.target.value }))}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs"
            >
              <option value="">-- Chọn giáo viên --</option>
              {props.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.teacherName} ({t.teacherCode})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">Số tiết ghép/tuần</label>
            <input
              type="number"
              min={0}
              max={20}
              value={form.weeklyPeriods}
              onChange={(e) => setForm((f) => ({ ...f, weeklyPeriods: e.target.value }))}
              className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 text-xs focus:border-[#00A19A] focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-0.5">0 = ghép toàn bộ số tiết GV dạy các lớp này</p>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Các lớp học chung ({form.classIds.length} đã chọn)
          </label>
          {classesByGrade.length === 0 ? (
            <p className="text-[11px] text-slate-500">Không có lớp nào ở cơ sở đang chọn.</p>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto rounded-xl border border-[#E2E8F0] p-2.5">
              {classesByGrade.map(([grade, list]) => (
                <div key={grade} className="flex flex-wrap items-center gap-1.5">
                  <span className="w-16 text-[11px] font-semibold text-slate-500">Khối {grade}</span>
                  {list.map((c) => {
                    const on = form.classIds.includes(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => toggleClass(c.id)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                          on
                            ? "bg-[#F0FDFA] border-[#00A19A] text-[#00736E]"
                            : "bg-white border-[#E2E8F0] text-slate-600 hover:bg-[#F8FAFC]"
                        }`}
                      >
                        {c.className}
                      </button>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="px-3.5 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold hover:bg-[#005250] disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Đang lưu..." : form.id ? "Cập nhật lớp ghép" : "Thêm lớp ghép"}
          </button>
          {form.id && (
            <button
              type="button"
              onClick={() => setForm(EMPTY_FORM)}
              className="px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-slate-700 text-xs font-semibold hover:bg-[#F8FAFC] cursor-pointer"
            >
              Hủy sửa
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#003B3A]">
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Lớp ghép</th>
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Môn</th>
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Giáo viên</th>
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white">Các lớp</th>
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white text-right">Tiết/tuần</th>
              <th className="py-2.5 px-3 text-[11px] font-semibold text-white text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs">
            {props.groups.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 px-3 text-center text-slate-500">
                  Chưa khai báo lớp ghép nào. Các tiết cùng GV, cùng môn, cùng tiết ở nhiều lớp sẽ bị coi là trùng lịch.
                </td>
              </tr>
            ) : (
              props.groups.map((g) => (
                <tr key={g.id} className="hover:bg-[#F8FAFC] align-top">
                  <td className="py-2.5 px-3 font-semibold text-slate-800">{g.name}</td>
                  <td className="py-2.5 px-3 text-slate-700">{subjectName(g.subjectId)}</td>
                  <td className="py-2.5 px-3 text-slate-700">{teacherName(g.teacherId)}</td>
                  <td className="py-2.5 px-3 text-slate-700">{g.classIds.map(className).join(", ")}</td>
                  <td className="py-2.5 px-3 text-right text-slate-700">
                    {g.weeklyPeriods > 0 ? g.weeklyPeriods : "Toàn bộ"}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({
                          id: g.id,
                          name: g.name,
                          subjectId: g.subjectId,
                          teacherId: g.teacherId,
                          classIds: g.classIds,
                          weeklyPeriods: String(g.weeklyPeriods),
                          notes: g.notes || "",
                        })
                      }
                      className="text-[#00736E] hover:underline font-semibold cursor-pointer mr-3"
                    >
                      Sửa
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(g)}
                      className="text-[#E11D48] hover:underline font-semibold cursor-pointer"
                    >
                      Xóa
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
