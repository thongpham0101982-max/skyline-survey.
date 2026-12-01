"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  Users,
  Compass,
  FileSpreadsheet,
  FolderOpen,
  Calendar,
  HeartHandshake,
  GraduationCap,
  Search,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  RefreshCw,
  BookOpen,
  MessageSquare,
  Award
} from "lucide-react"

interface CatalogClass {
  id: string
  className: string
  grade: string
  campusId: string
  campusName: string
  homeroomTeacherName: string
  homeroomTeacherCode: string
  studentCount: number
}

interface ClassStudent {
  id: string
  studentCode: string
  studentName: string
  goalCount: number
  consultationCount: number
  hollandCode: string
  parents: Array<{ id: string; parentName: string; phone: string }>
}

export function AdminTeacherClassMonitorCard({
  academicYearId = ""
}: {
  academicYearId?: string
}) {
  const [classes, setClasses] = useState<CatalogClass[]>([])
  const [loadingClasses, setLoadingClasses] = useState(true)
  const [hasAccess, setHasAccess] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedClassId, setSelectedClassId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      return sessionStorage.getItem("ssm_advisory_classId") || ""
    }
    return ""
  })

  const [students, setStudents] = useState<ClassStudent[]>([])
  const [loadingStudents, setLoadingStudents] = useState(false)
  const [showStudentTable, setShowStudentTable] = useState(false)

  const loadClasses = useCallback(async () => {
    setLoadingClasses(true)
    try {
      const qs = new URLSearchParams({ mode: "catalog" })
      if (academicYearId) qs.set("academicYearId", academicYearId)
      const res = await fetch(`/api/admin/advisory/role-preview?${qs.toString()}`, {
        cache: "no-store"
      })
      if (res.status === 403 || res.status === 401) {
        setHasAccess(false)
        return
      }
      const json = await res.json()
      if (res.ok && json.success) {
        setHasAccess(true)
        const list: CatalogClass[] = json.classes || []
        setClasses(list)
        setSelectedClassId(prev =>
          prev && list.some(c => c.id === prev) ? prev : list[0]?.id || ""
        )
      }
    } catch {
    } finally {
      setLoadingClasses(false)
    }
  }, [academicYearId])

  useEffect(() => {
    loadClasses()
  }, [loadClasses])

  // Persist selectedClassId so GVCN sub-pages inherit it cleanly
  useEffect(() => {
    if (selectedClassId && typeof window !== "undefined") {
      sessionStorage.setItem("ssm_advisory_classId", selectedClassId)
    }
  }, [selectedClassId])

  useEffect(() => {
    if (!selectedClassId || !hasAccess) {
      setStudents([])
      return
    }
    let cancelled = false
    setLoadingStudents(true)
    fetch(
      `/api/admin/advisory/role-preview?mode=students&classId=${encodeURIComponent(selectedClassId)}`,
      { cache: "no-store" }
    )
      .then(r => (r.ok ? r.json() : null))
      .then(json => {
        if (!cancelled && json?.success && Array.isArray(json.students)) {
          setStudents(json.students)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingStudents(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedClassId, hasAccess])

  const filteredClasses = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return classes
    return classes.filter(
      c =>
        c.className.toLowerCase().includes(q) ||
        c.homeroomTeacherName.toLowerCase().includes(q) ||
        c.campusName.toLowerCase().includes(q)
    )
  }, [classes, searchTerm])

  const activeClass = useMemo(
    () => classes.find(c => c.id === selectedClassId) || null,
    [classes, selectedClassId]
  )

  const summary = useMemo(() => {
    const total = students.length
    const withGoals = students.filter(s => s.goalCount > 0).length
    const withHolland = students.filter(s => Boolean(s.hollandCode)).length
    const withConsult = students.filter(s => s.consultationCount > 0).length
    const withParents = students.filter(s => (s.parents?.length || 0) > 0).length
    return { total, withGoals, withHolland, withConsult, withParents }
  }, [students])

  if (!hasAccess) return null

  const quickModules = activeClass
    ? [
        {
          label: "Cố vấn học tập 8 bước",
          desc: "Mục tiêu SMART, Holland, Rubric",
          href: `/teacher/co-van-hoc-tap?classId=${encodeURIComponent(activeClass.id)}&adminPreview=1`,
          icon: Compass,
          primary: true
        },
        {
          label: "Sổ điểm lớp chủ nhiệm",
          desc: "Bảng điểm & tổng hợp học lực lớp",
          href: `/teacher/diem-lop-chu-nhiem?classId=${encodeURIComponent(activeClass.id)}`,
          icon: FileSpreadsheet
        },
        {
          label: "Hồ sơ học sinh 360°",
          desc: "Tra cứu hồ sơ từng học sinh",
          href: `/teacher/ho-so-hoc-sinh?classId=${encodeURIComponent(activeClass.id)}`,
          icon: FolderOpen
        },
        {
          label: "Họp phụ huynh số",
          desc: "Biên bản, phản hồi & nhiệm vụ PHHS",
          href: `/teacher/hop-phu-huynh?classId=${encodeURIComponent(activeClass.id)}`,
          icon: MessageSquare
        },
        {
          label: "Phụ đạo & Hỗ trợ học tập",
          desc: "Cam kết học tập, tâm lý, hướng nghiệp",
          href: `/teacher/ho-tro-hoc-tap?classId=${encodeURIComponent(activeClass.id)}`,
          icon: BookOpen
        },
        {
          label: "Thời khóa biểu lớp",
          desc: "Lịch giảng dạy & phân công bộ môn",
          href: `/teacher/thoi-khoa-bieu?classId=${encodeURIComponent(activeClass.id)}`,
          icon: Calendar
        },
        {
          label: "Xem góc nhìn Phụ huynh",
          desc: "Mô phỏng Cổng PHHS của lớp",
          href: `/admin/co-van-hoc-tap?view=phhs`,
          icon: HeartHandshake
        },
        {
          label: "Xem góc nhìn Học sinh",
          desc: "Mô phỏng Cổng Học sinh của lớp",
          href: `/admin/co-van-hoc-tap?view=hoc_sinh`,
          icon: GraduationCap
        }
      ]
    : []

  return (
    <section className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] shadow-xs overflow-hidden">
      {/* Header & Class Picker */}
      <div className="p-4 sm:p-5 bg-[#F8FAFC] border-b border-[#E2E8F0] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#003B3A] text-[#5EEAD4]">
                <Users className="w-3.5 h-3.5" />
                <span>Giám sát dữ liệu GVCN theo Lớp</span>
              </span>
              {activeClass && (
                <span className="text-xs font-bold text-[#003B3A]">
                  Lớp {activeClass.className} • GVCN: {activeClass.homeroomTeacherName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 mt-1">
              Chọn 1 lớp bất kỳ để xem nhanh chỉ số và mở trực tiếp toàn bộ chức năng dữ liệu GVCN liên quan của lớp đó.
            </p>
          </div>

          <button
            type="button"
            onClick={loadClasses}
            disabled={loadingClasses}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingClasses ? "animate-spin" : ""}`} />
            <span>Làm mới</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-4 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Tìm tên lớp, GVCN, cơ sở..."
              className="w-full rounded-xl border border-[#CBD5E1] bg-white pl-8 pr-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-[#008B85]"
            />
          </div>

          <div className="md:col-span-8">
            <select
              aria-label="Chọn lớp để xem dữ liệu GVCN"
              value={selectedClassId}
              onChange={e => setSelectedClassId(e.target.value)}
              disabled={loadingClasses}
              className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#003B3A] focus:outline-none focus:border-[#008B85] cursor-pointer"
            >
              {filteredClasses.length === 0 ? (
                <option value="">
                  {loadingClasses ? "Đang tải danh sách lớp..." : "Không tìm thấy lớp phù hợp"}
                </option>
              ) : (
                filteredClasses.map(c => (
                  <option key={c.id} value={c.id}>
                    Lớp {c.className} ({c.studentCount} HS) — GVCN: {c.homeroomTeacherName}
                    {c.campusName ? ` • ${c.campusName}` : ""}
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Selected Class Summary + Quick GVCN Modules */}
      {activeClass && (
        <div className="p-4 sm:p-5 space-y-4">
          {/* Unified Ledger Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 tabular-nums">
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Sĩ số lớp</div>
              <div className="text-lg font-bold text-[#003B3A] mt-0.5">
                {loadingStudents ? "…" : `${summary.total} HS`}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Có mục tiêu SMART</div>
              <div className="text-lg font-bold text-[#008B85] mt-0.5">
                {loadingStudents ? "…" : `${summary.withGoals}/${summary.total}`}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Đã làm Holland</div>
              <div className="text-lg font-bold text-[#003B3A] mt-0.5">
                {loadingStudents ? "…" : `${summary.withHolland}/${summary.total}`}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">Đã tư vấn 1:1</div>
              <div className="text-lg font-bold text-emerald-700 mt-0.5">
                {loadingStudents ? "…" : `${summary.withConsult}/${summary.total}`}
              </div>
            </div>
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5 col-span-2 sm:col-span-1">
              <div className="text-[11px] font-medium text-slate-500">Liên kết PHHS</div>
              <div className="text-lg font-bold text-amber-700 mt-0.5">
                {loadingStudents ? "…" : `${summary.withParents}/${summary.total}`}
              </div>
            </div>
          </div>

          {/* Quick GVCN Module Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {quickModules.map(mod => {
              const Icon = mod.icon
              return (
                <Link
                  key={mod.label}
                  href={mod.href}
                  className={`group rounded-xl border p-3 transition-all flex items-start justify-between gap-2 ${
                    mod.primary
                      ? "bg-[#003B3A] border-[#003B3A] text-white hover:bg-[#005250]"
                      : "bg-white border-[#E2E8F0] text-slate-800 hover:border-[#008B85] hover:bg-[#F0FDFA]/60"
                  }`}
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        mod.primary
                          ? "bg-white/15 text-[#5EEAD4]"
                          : "bg-[#F0FDFA] text-[#008B85] border border-[#CCFBF1]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold truncate ${
                          mod.primary ? "text-white" : "text-[#003B3A]"
                        }`}
                      >
                        {mod.label}
                      </div>
                      <div
                        className={`text-[11px] truncate mt-0.5 ${
                          mod.primary ? "text-teal-100" : "text-slate-500"
                        }`}
                      >
                        {mod.desc}
                      </div>
                    </div>
                  </div>
                  <ArrowUpRight
                    className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                      mod.primary
                        ? "text-[#5EEAD4]"
                        : "text-slate-400 group-hover:text-[#008B85]"
                    }`}
                  />
                </Link>
              )
            })}
          </div>

          {/* Collapsible Student Roster Table */}
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowStudentTable(v => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00736E] hover:text-[#003B3A] cursor-pointer"
            >
              {showStudentTable ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              <span>
                {showStudentTable
                  ? "Thu gọn danh sách học sinh lớp"
                  : `Xem nhanh danh sách ${summary.total} học sinh lớp ${activeClass.className}`}
              </span>
            </button>

            {showStudentTable && (
              <div className="mt-3 bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full border-collapse text-left">
                    <thead className="sticky top-0 z-10">
                      <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 w-10">
                          TT
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                          Học sinh
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                          Mục tiêu SMART
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                          Mã Holland
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                          Tư vấn 1:1
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                          Phụ huynh liên kết
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                      {students.map((s, idx) => (
                        <tr key={s.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3 text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-[#003B3A]">{s.studentName}</span>{" "}
                            <span className="text-[11px] text-slate-500">({s.studentCode})</span>
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                s.goalCount > 0
                                  ? "bg-emerald-50 text-emerald-700"
                                  : "bg-slate-100 text-slate-500"
                              }`}
                            >
                              {s.goalCount}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center font-semibold text-[#008B85]">
                            {s.hollandCode || "—"}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-700">
                            {s.consultationCount}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-600">
                            {s.parents?.length > 0
                              ? s.parents.map(p => p.parentName).join(", ")
                              : "Chưa liên kết"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
