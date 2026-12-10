"use client"

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import toast from "react-hot-toast"
import {
  Award,
  Plus,
  Search,
  Lock,
  FileEdit,
  Archive,
  ExternalLink,
  Trophy,
  Calendar,
  Building2,
  X,
  Loader2,
  AlertCircle,
} from "lucide-react"
import { DateInput } from "@/components/ui/date-input"
import { EmptyState } from "@/components/ui/EmptyState"

interface AcademicYearOption {
  id: string
  name: string
  status?: string
}

interface CampusOption {
  id: string
  campusCode: string
  campusName: string
}

interface RewardBatchSummary {
  id: string
  batchCode: string
  name: string
  academicYearId: string
  academicYearName: string
  eventDate: string | null
  scopeType: string
  campusId: string | null
  campusName: string | null
  description: string | null
  status: string
  lockedVersion: number
  lockedAt: string | null
  lockedByName: string | null
  categoryCount: number
  entryCount: number
  uniqueStudentCount: number
}

function formatDateVi(iso?: string | null): string {
  if (!iso) return "Chưa đặt ngày"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString("vi-VN")
}

export function RewardsManagementClient() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [batches, setBatches] = useState<RewardBatchSummary[]>([])
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([])
  const [campuses, setCampuses] = useState<CampusOption[]>([])
  const [canManage, setCanManage] = useState(false)
  const [canAccessSystemScope, setCanAccessSystemScope] = useState(false)

  // Filters
  const [academicYearId, setAcademicYearId] = useState("")
  const [campusId, setCampusId] = useState("")
  const [statusFilter, setStatusFilter] = useState("")
  const [search, setSearch] = useState("")

  // Create modal
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [creating, setCreating] = useState(false)
  const [formBatchCode, setFormBatchCode] = useState("")
  const [formName, setFormName] = useState("")
  const [formAcademicYearId, setFormAcademicYearId] = useState("")
  const [formScopeType, setFormScopeType] = useState<"CAMPUS" | "SYSTEM">("CAMPUS")
  const [formCampusId, setFormCampusId] = useState("")
  const [formEventDate, setFormEventDate] = useState("")
  const [formDescription, setFormDescription] = useState("")
  const [formDefaultCategory, setFormDefaultCategory] = useState("Khen thưởng thành tích xuất sắc")

  const hasSelectedFilter = Boolean(academicYearId || campusId || statusFilter || search.trim())

  const fetchBatches = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const qs = new URLSearchParams()
      if (academicYearId && academicYearId !== "ALL") qs.set("academicYearId", academicYearId)
      if (campusId && campusId !== "ALL") qs.set("campusId", campusId)
      if (statusFilter && statusFilter !== "ALL") qs.set("status", statusFilter)
      if (search.trim()) qs.set("search", search.trim())

      const res = await fetch(`/api/admin/rewards/batches?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Không thể tải danh sách đợt khen thưởng.")
        setBatches([])
        return
      }

      setBatches(hasSelectedFilter ? data.batches || [] : [])
      setAcademicYears(data.academicYears || [])
      setCampuses(data.campuses || [])
      setCanManage(Boolean(data.permissions?.canManageRewards))
      setCanAccessSystemScope(Boolean(data.permissions?.canAccessSystemScope))

      if (data.academicYears?.length > 0) {
        const activeYear =
          data.academicYears.find((y: AcademicYearOption) => y.status === "ACTIVE") ||
          data.academicYears[0]
        setFormAcademicYearId((prev) => prev || activeYear.id)
      }
      if (data.campuses?.length > 0) {
        setFormCampusId((prev) => prev || data.campuses[0].id)
      }
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi tải danh sách đợt khen thưởng.")
    } finally {
      setLoading(false)
    }
  }, [academicYearId, campusId, statusFilter, search, hasSelectedFilter])

  useEffect(() => {
    fetchBatches()
  }, [fetchBatches])

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) {
      toast.error("Vui lòng nhập tên đợt khen thưởng.")
      return
    }
    if (!formAcademicYearId) {
      toast.error("Vui lòng chọn năm học.")
      return
    }
    if (formScopeType === "CAMPUS" && !formCampusId) {
      toast.error("Vui lòng chọn cơ sở áp dụng.")
      return
    }

    setCreating(true)
    try {
      const res = await fetch("/api/admin/rewards/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchCode: formBatchCode.trim() || undefined,
          name: formName.trim(),
          academicYearId: formAcademicYearId,
          scopeType: formScopeType,
          campusId: formScopeType === "CAMPUS" ? formCampusId : null,
          eventDate: formEventDate || null,
          description: formDescription.trim() || null,
          categories: formDefaultCategory.trim()
            ? [{ name: formDefaultCategory.trim(), sortOrder: 1 }]
            : [],
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Không thể tạo đợt khen thưởng.")
        return
      }
      toast.success("Đã tạo đợt khen thưởng mới.")
      setShowCreateModal(false)
      setFormBatchCode("")
      setFormName("")
      setFormEventDate("")
      setFormDescription("")
      router.push(`/admin/khen-thuong/${data.id}`)
    } catch {
      toast.error("Lỗi kết nối khi tạo đợt khen thưởng.")
    } finally {
      setCreating(false)
    }
  }

  const totalLocked = batches.filter((b) => b.status === "LOCKED").length
  const totalDraft = batches.filter((b) => b.status === "DRAFT").length
  const totalAwards = batches.reduce((sum, b) => sum + b.entryCount, 0)

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-6 space-y-5">
      {/* Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#00736E] text-xs font-semibold mb-1">
            <Award className="w-4 h-4" />
            <span>Học sinh • Quản lý khen thưởng</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-[#003B3A]">
            Quản lý đợt khen thưởng học sinh
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Quản lý đợt khen thưởng, hạng mục, danh sách xét khen, thứ tự trao, giấy khen và chốt phiên bản cho phân hệ Vinh danh học sinh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/vinh-danh-hoc-sinh"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#00A19A] text-[#00736E] bg-[#F0FDFA] hover:bg-[#CCFBF1]/60 text-sm font-semibold transition-colors"
          >
            <Trophy className="w-4 h-4" />
            <span>Mở phân hệ vinh danh</span>
          </Link>
          {canManage && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo đợt khen thưởng</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Ledger Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
        <div className="p-4">
          <div className="text-xs text-slate-500 font-medium">Tổng số đợt trong phạm vi</div>
          <div className="text-2xl font-bold text-[#003B3A] mt-1">{batches.length}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 font-medium">Đợt đã chốt (sẵn sàng vinh danh)</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">{totalLocked}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 font-medium">Đợt đang soạn (nháp)</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{totalDraft}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500 font-medium">Tổng lượt xét khen thưởng</div>
          <div className="text-2xl font-bold text-[#00736E] mt-1">{totalAwards}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label htmlFor="reward-filter-year" className="block text-xs font-medium text-slate-600 mb-1">Năm học</label>
          <select
            id="reward-filter-year"
            value={academicYearId}
            onChange={(e) => setAcademicYearId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">-- Chọn năm học --</option>
            <option value="ALL">Tất cả năm học</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="reward-filter-campus" className="block text-xs font-medium text-slate-600 mb-1">Phạm vi cơ sở</label>
          <select
            id="reward-filter-campus"
            value={campusId}
            onChange={(e) => setCampusId(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">-- Chọn cơ sở --</option>
            <option value="ALL">Tất cả cơ sở được cấp</option>
            {canAccessSystemScope && <option value="SYSTEM">Toàn hệ thống Sky-Line</option>}
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.campusName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="reward-filter-status" className="block text-xs font-medium text-slate-600 mb-1">Trạng thái chốt</label>
          <select
            id="reward-filter-status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 bg-white focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">-- Chọn trạng thái --</option>
            <option value="ALL">Tất cả trạng thái</option>
            <option value="LOCKED">Đã chốt</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="ARCHIVED">Đã lưu trữ</option>
          </select>
        </div>

        <div>
          <label htmlFor="reward-filter-search" className="block text-xs font-medium text-slate-600 mb-1">Tìm kiếm mã hoặc tên đợt</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              id="reward-filter-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Nhập mã đợt, tên đợt..."
              className="w-full rounded-xl border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-800 focus:outline-none focus:border-[#00A19A]"
            />
          </div>
        </div>
      </div>

      {/* Error alert */}
      {errorMsg && (
        <div role="alert" className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-4 flex items-center gap-2.5 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {!hasSelectedFilter ? (
        <EmptyState
          variant="filter-required"
          title="Chọn tiêu chí lọc để xem danh sách đợt khen thưởng"
          description="Vui lòng chọn Năm học, Phạm vi cơ sở, Trạng thái hoặc nhập từ khóa tìm kiếm để hiển thị dữ liệu."
        />
      ) : (
      /* Academic Ledger Table */
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse tabular-nums">
            <thead className="bg-[#003B3A] border-b border-[#003B3A]">
              <tr>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                  Mã đợt
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                  Tên đợt khen thưởng
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Năm học & Ngày tổ chức
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                  Phạm vi cơ sở
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                  Quy mô danh sách
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                  Trạng thái & Phiên bản
                </th>
                <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">
                  Thao tác
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                      <span>Đang tải danh sách đợt khen thưởng...</span>
                    </div>
                  </td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-500">
                    Chưa có đợt khen thưởng nào phù hợp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                batches.map((b) => (
                  <tr key={b.id} className="transition-colors align-middle hover:bg-[#F8FAFC]">
                    <td className="py-3 px-3 font-semibold text-[#003B3A] whitespace-nowrap">
                      <Link href={`/admin/khen-thuong/${b.id}`} className="hover:underline">
                        {b.batchCode}
                      </Link>
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        href={`/admin/khen-thuong/${b.id}`}
                        className="font-semibold text-slate-900 hover:text-[#00736E] block"
                      >
                        {b.name}
                      </Link>
                      {b.description && (
                        <span className="text-[11px] text-slate-500 line-clamp-1">
                          {b.description}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                      <div className="font-medium">{b.academicYearName}</div>
                      <div className="text-[11px] text-slate-500 inline-flex items-center gap-1 mt-0.5">
                        <Calendar className="w-3 h-3" />
                        <span>{formatDateVi(b.eventDate)}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                        <Building2 className="w-3.5 h-3.5 text-[#00736E]" />
                        {b.scopeType === "SYSTEM"
                          ? "Toàn hệ thống"
                          : b.campusName || "Chưa gán cơ sở"}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap text-slate-700">
                      <div className="font-semibold text-slate-900">
                        {b.uniqueStudentCount} HS • {b.entryCount} lượt
                      </div>
                      <div className="text-[11px] text-slate-500">{b.categoryCount} hạng mục</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {b.status === "LOCKED" ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                          <Lock className="w-3 h-3" />
                          <span>Đã chốt • v{b.lockedVersion}</span>
                        </div>
                      ) : b.status === "ARCHIVED" ? (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-semibold">
                          <Archive className="w-3 h-3" />
                          <span>Đã lưu trữ</span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                          <FileEdit className="w-3 h-3" />
                          <span>
                            Bản nháp{b.lockedVersion > 0 ? ` (đã chốt v${b.lockedVersion})` : ""}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={`/admin/khen-thuong/${b.id}`}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium"
                        >
                          Chi tiết
                        </Link>
                        <Link
                          href={`/admin/vinh-danh-hoc-sinh?batchCode=${encodeURIComponent(b.batchCode)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#00A19A]/40 hover:bg-[#CCFBF1]/60 font-semibold"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Vinh danh</span>
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Create Batch Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-lg overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-4 flex items-center justify-between text-white">
              <h2 className="text-base font-bold">Tạo đợt khen thưởng mới</h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-teal-100 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBatch} className="p-5 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Mã đợt (để trống để tự sinh)
                  </label>
                  <input
                    type="text"
                    value={formBatchCode}
                    onChange={(e) => setFormBatchCode(e.target.value)}
                    placeholder="VD: KT-2025-HK1"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ngày tổ chức lễ
                  </label>
                  <DateInput
                    value={formEventDate}
                    onChange={(e) => setFormEventDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên đợt khen thưởng *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="VD: Lễ Vinh danh Học sinh Tiêu biểu Học kỳ I"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Năm học *
                  </label>
                  <select
                    required
                    value={formAcademicYearId}
                    onChange={(e) => setFormAcademicYearId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#00A19A]"
                  >
                    <option value="">Chọn năm học</option>
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Phạm vi áp dụng *
                  </label>
                  <select
                    value={formScopeType}
                    onChange={(e) => setFormScopeType(e.target.value as "CAMPUS" | "SYSTEM")}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#00A19A]"
                  >
                    <option value="CAMPUS">Theo cơ sở</option>
                    {canAccessSystemScope && <option value="SYSTEM">Toàn hệ thống Sky-Line</option>}
                  </select>
                </div>
              </div>

              {formScopeType === "CAMPUS" && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cơ sở tổ chức *
                  </label>
                  <select
                    required
                    value={formCampusId}
                    onChange={(e) => setFormCampusId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#00A19A]"
                  >
                    <option value="">Chọn cơ sở</option>
                    {campuses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.campusName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Hạng mục đầu tiên (tùy chọn)
                </label>
                <input
                  type="text"
                  value={formDefaultCategory}
                  onChange={(e) => setFormDefaultCategory(e.target.value)}
                  placeholder="VD: Giải thưởng Học sinh Giỏi các cấp"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mô tả ngắn
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Ghi chú phạm vi hoặc thông điệp buổi lễ..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Tạo đợt khen thưởng</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
