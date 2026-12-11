"use client"
import { confirmDialog } from "@/lib/confirmDialog";

import { useState, useEffect, useCallback } from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import {
  ArrowLeft,
  Trophy,
  Lock,
  Unlock,
  Plus,
  Trash2,
  UserPlus,
  Download,
  Loader2,
  AlertCircle,
  CheckCircle2,
  RotateCcw,
  X,
  Search,
  History,
  Layers,
  Award,
} from "lucide-react"

interface BatchDetail {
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
}

interface CategoryItem {
  id: string
  code: string
  name: string
  sortOrder: number
  presenterName: string | null
  presenterTitle: string | null
  description: string | null
}

interface EntryItem {
  id: string
  categoryId: string
  studentId: string
  studentCode: string
  studentName: string
  className: string
  campusName: string
  awardOrder: number
  awardTitle: string
  examName: string | null
  examLevel: string | null
  certificateNo: string | null
  rewardItem: string | null
  presenterName: string | null
  presenterTitle: string | null
  deliveryStatus: string
  note: string | null
  isWithdrawn: boolean
}

interface SnapshotHistoryItem {
  id: string
  version: number
  isActive: boolean
  lockedByName: string
  lockedAt: string
  note: string | null
}

interface StudentSummaryInfo {
  semester: string
  isFallback: boolean
  academicRating: string | null
  conductRating: string | null
  gpa: number | null
  reward: string | null
  rewardUnexpected: string | null
  promoted: boolean | null
  notes: string | null
}

interface StudentSearchItem {
  id: string
  studentCode: string
  studentName: string
  classId: string
  className: string
  grade: string
  campusId: string | null
  campusName: string
  summary: StudentSummaryInfo | null
}

interface ClassOptionItem {
  id: string
  className: string
  grade: string
  level: string
  campusId: string
  campusName: string
  studentCount: number
}

interface CampusOptionItem {
  id: string
  campusCode: string
  campusName: string
}

interface AchievementImportItem {
  id: string
  studentId: string
  studentCode: string
  studentName: string
  className: string
  campusName: string
  awardTitle: string
  examName: string | null
  examLevel: string | null
}

function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString("vi-VN")
}

export function RewardBatchDetailClient({ batchId }: { batchId: string }) {
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [batch, setBatch] = useState<BatchDetail | null>(null)
  const [categories, setCategories] = useState<CategoryItem[]>([])
  const [entries, setEntries] = useState<EntryItem[]>([])
  const [snapshots, setSnapshots] = useState<SnapshotHistoryItem[]>([])
  const [canManage, setCanManage] = useState(false)
  const [activeTab, setActiveTab] = useState<"entries" | "categories" | "snapshots">("entries")
  const [categoryFilter, setCategoryFilter] = useState("")
  const [locking, setLocking] = useState(false)

  // Add category modal
  const [showCatModal, setShowCatModal] = useState(false)
  const [catName, setCatName] = useState("")
  const [catSortOrder, setCatSortOrder] = useState("1")
  const [catPresenterName, setCatPresenterName] = useState("")
  const [catPresenterTitle, setCatPresenterTitle] = useState("")
  const [savingCat, setSavingCat] = useState(false)

  // Add manual / class-roster entry modal
  const [showEntryModal, setShowEntryModal] = useState(false)
  const [studentQuery, setStudentQuery] = useState("")
  const [pickerCampusId, setPickerCampusId] = useState("")
  const [pickerClassId, setPickerClassId] = useState("")
  const [pickerSemester, setPickerSemester] = useState<"CN" | "HK2" | "HK1">("CN")
  const [pickerQuickFilter, setPickerQuickFilter] = useState<"ALL" | "HAS_REWARD" | "TOP_ACADEMIC">("ALL")
  const [pickerCampuses, setPickerCampuses] = useState<CampusOptionItem[]>([])
  const [pickerClasses, setPickerClasses] = useState<ClassOptionItem[]>([])
  const [studentOptions, setStudentOptions] = useState<StudentSearchItem[]>([])
  const [searchingStudents, setSearchingStudents] = useState(false)
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([])
  const [useSummaryRewardAsTitle, setUseSummaryRewardAsTitle] = useState(true)
  const [sameAwardOrder, setSameAwardOrder] = useState(false)
  const [entryCategoryId, setEntryCategoryId] = useState("")
  const [entryAwardOrder, setEntryAwardOrder] = useState("1")
  const [entryAwardTitle, setEntryAwardTitle] = useState("")
  const [entryExamName, setEntryExamName] = useState("")
  const [entryExamLevel, setEntryExamLevel] = useState("")
  const [entryCertNo, setEntryCertNo] = useState("")
  const [entryRewardItem, setEntryRewardItem] = useState("")
  const [savingEntry, setSavingEntry] = useState(false)

  // Import from SSM achievements modal
  const [showImportModal, setShowImportModal] = useState(false)
  const [importCategoryId, setImportCategoryId] = useState("")
  const [importQuery, setImportQuery] = useState("")
  const [importOptions, setImportOptions] = useState<AchievementImportItem[]>([])
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([])
  const [loadingImports, setLoadingImports] = useState(false)
  const [importing, setImporting] = useState(false)

  const fetchDetail = useCallback(async () => {
    setLoading(true)
    setErrorMsg(null)
    try {
      const res = await fetch(`/api/admin/rewards/batches/${encodeURIComponent(batchId)}`)
      const data = await res.json()
      if (!res.ok) {
        setErrorMsg(data.error || "Không thể tải chi tiết đợt khen thưởng.")
        return
      }
      setBatch(data.batch)
      setCategories(data.categories || [])
      setEntries(data.entries || [])
      setSnapshots(data.snapshots || [])
      setCanManage(Boolean(data.permissions?.canManage))
      if (data.categories?.length > 0) {
        setEntryCategoryId((prev) => prev || data.categories[0].id)
        setImportCategoryId((prev) => prev || data.categories[0].id)
      }
      setCatSortOrder(String((data.categories?.length || 0) + 1))
    } catch {
      setErrorMsg("Lỗi kết nối khi tải chi tiết đợt khen thưởng.")
    } finally {
      setLoading(false)
    }
  }, [batchId])

  useEffect(() => {
    fetchDetail()
  }, [fetchDetail])

  const isLocked = batch?.status === "LOCKED"

  const handleToggleLock = async (action: "LOCK" | "UNLOCK") => {
    if (!batch) return
    setLocking(true)
    try {
      const res = await fetch(`/api/admin/rewards/batches/${batch.id}/lock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Không thể cập nhật trạng thái chốt.")
        return
      }
      toast.success(
        action === "LOCK"
          ? `Đã chốt danh sách thành công (Phiên bản v${data.lockedVersion}).`
          : "Đã mở khóa đợt khen thưởng để chỉnh sửa."
      )
      await fetchDetail()
    } catch {
      toast.error("Lỗi kết nối máy chủ.")
    } finally {
      setLocking(false)
    }
  }

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!batch || !catName.trim()) return
    setSavingCat(true)
    try {
      const res = await fetch(`/api/admin/rewards/batches/${batch.id}/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName.trim(),
          sortOrder: Number(catSortOrder || 1),
          presenterName: catPresenterName.trim() || null,
          presenterTitle: catPresenterTitle.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Không thể thêm hạng mục.")
        return
      }
      toast.success("Đã thêm hạng mục khen thưởng.")
      setShowCatModal(false)
      setCatName("")
      setCatPresenterName("")
      setCatPresenterTitle("")
      await fetchDetail()
    } catch {
      toast.error("Lỗi kết nối khi thêm hạng mục.")
    } finally {
      setSavingCat(false)
    }
  }

  const handleDeleteCategory = async (categoryId: string) => {
    if (!batch || !(await confirmDialog("Xóa hạng mục này cùng các lượt khen thuộc hạng mục?"))) return
    const res = await fetch(
      `/api/admin/rewards/batches/${batch.id}/categories?categoryId=${encodeURIComponent(categoryId)}`,
      { method: "DELETE" }
    )
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || "Không thể xóa hạng mục.")
      return
    }
    toast.success("Đã xóa hạng mục.")
    await fetchDetail()
  }

  const searchStudents = useCallback(async () => {
    if (!batch) return
    setSearchingStudents(true)
    try {
      const qs = new URLSearchParams({
        academicYearId: batch.academicYearId,
        mode: "students",
        semester: pickerSemester,
      })
      const effectiveCampus =
        batch.scopeType === "CAMPUS" && batch.campusId ? batch.campusId : pickerCampusId
      if (effectiveCampus) qs.set("campusId", effectiveCampus)
      if (pickerClassId) qs.set("classId", pickerClassId)
      if (studentQuery.trim()) qs.set("q", studentQuery.trim())

      const res = await fetch(`/api/admin/rewards/students?${qs.toString()}`)
      const data = await res.json()
      setPickerCampuses(data.campuses || [])
      setPickerClasses(data.classes || [])
      setStudentOptions(data.students || [])
    } finally {
      setSearchingStudents(false)
    }
  }, [batch, pickerCampusId, pickerClassId, pickerSemester, studentQuery])

  useEffect(() => {
    if (showEntryModal) {
      searchStudents()
    }
  }, [showEntryModal, searchStudents])

  const searchAchievements = useCallback(async () => {
    if (!batch) return
    setLoadingImports(true)
    try {
      const qs = new URLSearchParams({
        academicYearId: batch.academicYearId,
        mode: "achievements",
      })
      if (batch.scopeType === "CAMPUS" && batch.campusId) {
        qs.set("campusId", batch.campusId)
      }
      if (importQuery.trim()) qs.set("q", importQuery.trim())
      const res = await fetch(`/api/admin/rewards/students?${qs.toString()}`)
      const data = await res.json()
      setImportOptions(data.achievements || [])
    } finally {
      setLoadingImports(false)
    }
  }, [batch, importQuery])

  useEffect(() => {
    if (showImportModal) {
      searchAchievements()
    }
  }, [showImportModal, searchAchievements])

  const handleAddEntry = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!batch || selectedStudentIds.length === 0 || !entryCategoryId) {
      toast.error("Vui lòng chọn ít nhất một học sinh và hạng mục khen thưởng.")
      return
    }

    const stuMap = new Map(studentOptions.map((s) => [s.id, s]))
    const items = selectedStudentIds.map((sid) => {
      const stu = stuMap.get(sid)
      const summaryReward =
        stu?.summary?.reward?.trim() || stu?.summary?.rewardUnexpected?.trim() || ""
      const resolvedTitle =
        useSummaryRewardAsTitle && summaryReward ? summaryReward : entryAwardTitle.trim()
      return {
        studentId: sid,
        awardTitle: resolvedTitle,
      }
    })

    if (items.some((i) => !i.awardTitle)) {
      toast.error(
        "Một số học sinh chưa có danh hiệu cuối năm. Vui lòng nhập Giải thưởng / Danh hiệu mặc định."
      )
      return
    }

    setSavingEntry(true)
    try {
      const res = await fetch(`/api/admin/rewards/batches/${batch.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "bulk_students",
          categoryId: entryCategoryId,
          items,
          awardOrder: Number(entryAwardOrder || 1),
          sameAwardOrder,
          awardTitle: entryAwardTitle.trim() || undefined,
          examName: entryExamName.trim() || null,
          examLevel: entryExamLevel.trim() || null,
          certificateNo: entryCertNo.trim() || null,
          rewardItem: entryRewardItem.trim() || null,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Không thể thêm học sinh.")
        return
      }
      toast.success(`Đã thêm ${data.inserted || items.length} học sinh vào danh sách xét khen.`)
      setShowEntryModal(false)
      setSelectedStudentIds([])
      setEntryAwardTitle("")
      setEntryExamName("")
      setEntryExamLevel("")
      setEntryCertNo("")
      setEntryRewardItem("")
      await fetchDetail()
    } finally {
      setSavingEntry(false)
    }
  }

  const handleImportAchievements = async () => {
    if (!batch || !importCategoryId || selectedImportIds.length === 0) {
      toast.error("Vui lòng chọn hạng mục và ít nhất một thành tích.")
      return
    }
    setImporting(true)
    try {
      const res = await fetch(`/api/admin/rewards/batches/${batch.id}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "import_achievements",
          categoryId: importCategoryId,
          studentAchievementIds: selectedImportIds,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Không thể kéo thành tích.")
        return
      }
      toast.success(`Đã thêm ${data.inserted} lượt khen từ thành tích SSM.`)
      setShowImportModal(false)
      setSelectedImportIds([])
      await fetchDetail()
    } finally {
      setImporting(false)
    }
  }

  const handleUpdateEntry = async (entryId: string, patch: Record<string, unknown>) => {
    if (!batch) return
    const res = await fetch(`/api/admin/rewards/batches/${batch.id}/entries`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryId, ...patch }),
    })
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || "Không thể cập nhật lượt khen.")
      return
    }
    toast.success("Đã cập nhật.")
    await fetchDetail()
  }

  const handleDeleteEntry = async (entryId: string) => {
    if (!batch || !(await confirmDialog("Xóa lượt khen này khỏi đợt?"))) return
    const res = await fetch(
      `/api/admin/rewards/batches/${batch.id}/entries?entryId=${encodeURIComponent(entryId)}`,
      { method: "DELETE" }
    )
    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || "Không thể xóa lượt khen.")
      return
    }
    toast.success("Đã xóa lượt khen.")
    await fetchDetail()
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6 flex items-center justify-center text-slate-600">
        <div className="inline-flex items-center gap-2">
          <Loader2 className="w-5 h-5 animate-spin text-[#00A19A]" />
          <span>Đang tải chi tiết đợt khen thưởng...</span>
        </div>
      </div>
    )
  }

  if (errorMsg || !batch) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] p-6 space-y-4">
        <Link
          href="/admin/khen-thuong"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003B3A] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Quản lý khen thưởng</span>
        </Link>
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-5 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg || "Không tìm thấy đợt khen thưởng."}</span>
        </div>
      </div>
    )
  }

  const categoryMap = new Map(categories.map((c) => [c.id, c]))
  const activeEntries = entries.filter((e) => !e.isWithdrawn)
  const uniqueStudents = new Set(activeEntries.map((e) => e.studentId)).size
  const filteredEntries = categoryFilter
    ? entries.filter((e) => e.categoryId === categoryFilter)
    : entries

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-6 space-y-5">
      {/* Back breadcrumb */}
      <div className="flex items-center justify-between">
        <Link
          href="/admin/khen-thuong"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#003B3A]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại danh sách đợt khen thưởng</span>
        </Link>
      </div>

      {/* Detail Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#00A19A]/30 text-xs font-bold tabular-nums">
              {batch.batchCode}
            </span>
            {isLocked ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold tabular-nums">
                <Lock className="w-3 h-3" />
                Đã chốt • Phiên bản v{batch.lockedVersion}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold">
                Bản nháp{batch.lockedVersion > 0 ? ` (lần chốt gần nhất v${batch.lockedVersion})` : ""}
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-[#003B3A]">{batch.name}</h1>
          <p className="text-xs md:text-sm text-slate-600 mt-1">
            Năm học: <strong className="text-slate-800">{batch.academicYearName}</strong> • Phạm vi:{" "}
            <strong className="text-slate-800">
              {batch.scopeType === "SYSTEM"
                ? "Toàn hệ thống Sky-Line"
                : batch.campusName || "Cơ sở"}
            </strong>
            {batch.eventDate
              ? ` • Ngày tổ chức: ${new Date(batch.eventDate).toLocaleDateString("vi-VN")}`
              : ""}
          </p>
        </div>

        {/* Primary Action Buttons including "Mở phân hệ vinh danh" */}
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href={`/admin/vinh-danh-hoc-sinh?batchCode=${encodeURIComponent(batch.batchCode)}`}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Trophy className="w-4 h-4" />
            <span>Mở phân hệ vinh danh</span>
          </Link>

          {canManage &&
            (isLocked ? (
              <button
                type="button"
                disabled={locking}
                onClick={() => handleToggleLock("UNLOCK")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {locking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Unlock className="w-4 h-4" />}
                <span>Mở khóa chỉnh sửa</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={locking}
                onClick={() => handleToggleLock("LOCK")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {locking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                <span>Chốt danh sách (v{batch.lockedVersion + 1})</span>
              </button>
            ))}
        </div>
      </div>

      {/* Unified Ledger Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
        <div className="p-4">
          <div className="text-xs text-slate-500">Học sinh duy nhất (hiệu lực)</div>
          <div className="text-2xl font-bold text-[#003B3A] mt-1">{uniqueStudents}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Lượt khen thưởng hiệu lực</div>
          <div className="text-2xl font-bold text-[#00736E] mt-1">{activeEntries.length}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Số hạng mục</div>
          <div className="text-2xl font-bold text-slate-800 mt-1">{categories.length}</div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Phiên bản chốt hiện hành</div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {batch.lockedVersion > 0 ? `v${batch.lockedVersion}` : "Chưa chốt"}
          </div>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setActiveTab("entries")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "entries"
                ? "bg-[#003B3A] text-white"
                : "text-slate-600 hover:text-[#003B3A]"
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>Danh sách xét khen ({entries.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("categories")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "categories"
                ? "bg-[#003B3A] text-white"
                : "text-slate-600 hover:text-[#003B3A]"
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Hạng mục & Người trao ({categories.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("snapshots")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === "snapshots"
                ? "bg-[#003B3A] text-white"
                : "text-slate-600 hover:text-[#003B3A]"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Lịch sử bản chốt ({snapshots.length})</span>
          </button>
        </div>

        {canManage && !isLocked && activeTab === "entries" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={categories.length === 0}
              onClick={() => setShowImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#00A19A] text-[#00736E] bg-white hover:bg-[#F0FDFA] text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Kéo từ Thành tích SSM</span>
            </button>
            <button
              type="button"
              disabled={categories.length === 0}
              onClick={() => setShowEntryModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Thêm học sinh xét khen</span>
            </button>
          </div>
        )}

        {canManage && !isLocked && activeTab === "categories" && (
          <button
            type="button"
            onClick={() => setShowCatModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm hạng mục</span>
          </button>
        )}
      </div>

      {/* Tab 1: Entries */}
      {activeTab === "entries" && (
        <div className="space-y-3">
          {categories.length === 0 && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3.5 text-xs">
              Vui lòng tạo ít nhất một <strong>Hạng mục khen thưởng</strong> trước khi thêm học sinh vào đợt.
            </div>
          )}

          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-600">Lọc theo hạng mục:</label>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white text-slate-800 focus:outline-none focus:border-[#00A19A]"
            >
              <option value="">Tất cả hạng mục</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.sortOrder}. {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse tabular-nums">
                <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                  <tr>
                    <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                      Lượt trao
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                      Học sinh & Lớp
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                      Hạng mục
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                      Giải / Danh hiệu & Kỳ thi
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                      Giấy khen & Phần thưởng
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                      Kết quả trao
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                  {filteredEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        Chưa có học sinh nào trong danh sách xét khen.
                      </td>
                    </tr>
                  ) : (
                    filteredEntries.map((entry) => {
                      const cat = categoryMap.get(entry.categoryId)
                      return (
                        <tr
                          key={entry.id}
                          className={`transition-colors align-middle ${
                            entry.isWithdrawn
                              ? "bg-slate-50 text-slate-400 line-through"
                              : "hover:bg-[#F8FAFC]"
                          }`}
                        >
                          <td className="py-3 px-3 font-bold text-[#003B3A] whitespace-nowrap">
                            #{entry.awardOrder}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{entry.studentName}</div>
                            <div className="text-[11px] text-slate-500">
                              {entry.studentCode} • {entry.className} • {entry.campusName}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700">
                            {cat ? `${cat.sortOrder}. ${cat.name}` : "—"}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">{entry.awardTitle}</div>
                            {(entry.examName || entry.examLevel) && (
                              <div className="text-[11px] text-slate-500">
                                {[entry.examName, entry.examLevel].filter(Boolean).join(" • ")}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-600">
                            <div>{entry.certificateNo ? `GK: ${entry.certificateNo}` : "—"}</div>
                            {entry.rewardItem && (
                              <div className="text-[11px] text-slate-500">{entry.rewardItem}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {canManage && !entry.isWithdrawn ? (
                              <select
                                value={entry.deliveryStatus}
                                onChange={(e) =>
                                  handleUpdateEntry(entry.id, { deliveryStatus: e.target.value })
                                }
                                className="rounded-lg border border-slate-200 px-2 py-1 text-xs bg-white text-slate-800"
                              >
                                <option value="PENDING">Chờ trao</option>
                                <option value="AWARDED">Đã trao</option>
                                <option value="ABSENT">Vắng mặt</option>
                              </select>
                            ) : (
                              <span>
                                {entry.isWithdrawn
                                  ? "Đã rút"
                                  : entry.deliveryStatus === "AWARDED"
                                    ? "Đã trao"
                                    : entry.deliveryStatus === "ABSENT"
                                      ? "Vắng mặt"
                                      : "Chờ trao"}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {canManage && !isLocked && (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateEntry(entry.id, { isWithdrawn: !entry.isWithdrawn })
                                  }
                                  className="px-2 py-1 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-medium cursor-pointer"
                                >
                                  {entry.isWithdrawn ? (
                                    <span className="inline-flex items-center gap-1">
                                      <RotateCcw className="w-3 h-3" /> Khôi phục
                                    </span>
                                  ) : (
                                    "Rút HS"
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEntry(entry.id)}
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                                  title="Xóa"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Categories */}
      {activeTab === "categories" && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                <tr>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                    Thứ tự
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                    Tên hạng mục
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                    Người trao thưởng
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                    Số lượt khen
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap text-right">
                    Thao tác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                {categories.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500">
                      Chưa có hạng mục nào.
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => {
                    const count = activeEntries.filter((e) => e.categoryId === cat.id).length
                    return (
                      <tr key={cat.id} className="hover:bg-[#F8FAFC] align-middle">
                        <td className="py-3 px-3 font-bold text-[#003B3A]">#{cat.sortOrder}</td>
                        <td className="py-3 px-3 font-semibold text-slate-900">{cat.name}</td>
                        <td className="py-3 px-3 text-slate-700">
                          {cat.presenterName ? (
                            <span>
                              {cat.presenterTitle ? `${cat.presenterTitle} ` : ""}
                              {cat.presenterName}
                            </span>
                          ) : (
                            <span className="text-slate-400">Mặc định: Đại diện Nhà trường</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-semibold text-slate-900">
                          {count}
                        </td>
                        <td className="py-3 px-3 text-right">
                          {canManage && !isLocked && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Snapshots */}
      {activeTab === "snapshots" && (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse tabular-nums">
              <thead className="bg-[#003B3A] border-b border-[#003B3A]">
                <tr>
                  <th className="py-3 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                    Phiên bản
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                    Người chốt
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                    Thời điểm chốt
                  </th>
                  <th className="py-3 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                    Trạng thái hiệu lực
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                {snapshots.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-10 text-center text-slate-500">
                      Chưa có phiên bản chốt nào.
                    </td>
                  </tr>
                ) : (
                  snapshots.map((s) => (
                    <tr key={s.id} className="hover:bg-[#F8FAFC] align-middle">
                      <td className="py-3 px-3 font-bold text-[#003B3A]">v{s.version}</td>
                      <td className="py-3 px-3 text-slate-800 font-medium">{s.lockedByName}</td>
                      <td className="py-3 px-3 text-slate-600">{formatDateTimeVi(s.lockedAt)}</td>
                      <td className="py-3 px-3">
                        {s.isActive ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                            <CheckCircle2 className="w-3 h-3" /> Đang hiệu lực
                          </span>
                        ) : (
                          <span className="text-slate-400">Bản cũ</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Category Modal */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-bold">Thêm hạng mục khen thưởng</h3>
              <button type="button" onClick={() => setShowCatModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddCategory} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên hạng mục *
                </label>
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="VD: Giải thưởng Kỳ thi Học sinh Giỏi cấp Thành phố"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Thứ tự trình chiếu *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={catSortOrder}
                  onChange={(e) => setCatSortOrder(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Chức danh người trao
                  </label>
                  <input
                    type="text"
                    value={catPresenterTitle}
                    onChange={(e) => setCatPresenterTitle(e.target.value)}
                    placeholder="VD: Thầy / Cô / Hiệu trưởng"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Họ tên người trao
                  </label>
                  <input
                    type="text"
                    value={catPresenterName}
                    onChange={(e) => setCatPresenterName(e.target.value)}
                    placeholder="Để trống = Đại diện Nhà trường"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:border-[#00A19A]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCatModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingCat}
                  className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {savingCat ? "Đang lưu..." : "Lưu hạng mục"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Entry Modal: Class Roster + End-of-Year Academic Results Picker */}
      {showEntryModal && (() => {
        const existingStudentIdsInBatch = new Set(
          entries.filter((e) => !e.isWithdrawn).map((e) => e.studentId)
        )
        const visiblePickerStudents = studentOptions.filter((s) => {
          if (pickerQuickFilter === "HAS_REWARD") {
            return Boolean(s.summary?.reward?.trim() || s.summary?.rewardUnexpected?.trim())
          }
          if (pickerQuickFilter === "TOP_ACADEMIC") {
            const rating = (s.summary?.academicRating || "").toLowerCase()
            return (
              rating.includes("tốt") ||
              rating.includes("giỏi") ||
              rating.includes("xuất sắc") ||
              rating.includes("htxs")
            )
          }
          return true
        })

        const allVisibleSelected =
          visiblePickerStudents.length > 0 &&
          visiblePickerStudents.every((s) => selectedStudentIds.includes(s.id))

        const toggleSelectAllVisible = () => {
          if (allVisibleSelected) {
            const visibleSet = new Set(visiblePickerStudents.map((s) => s.id))
            setSelectedStudentIds((prev) => prev.filter((id) => !visibleSet.has(id)))
          } else {
            const merged = new Set([
              ...selectedStudentIds,
              ...visiblePickerStudents.map((s) => s.id),
            ])
            setSelectedStudentIds(Array.from(merged))
          }
        }

        const selectAllWithReward = () => {
          const rewardIds = visiblePickerStudents
            .filter((s) => Boolean(s.summary?.reward?.trim() || s.summary?.rewardUnexpected?.trim()))
            .map((s) => s.id)
          if (rewardIds.length === 0) {
            toast("Không có học sinh nào có danh hiệu cuối năm trong danh sách đang hiển thị.")
            return
          }
          setSelectedStudentIds(Array.from(new Set([...selectedStudentIds, ...rewardIds])))
        }

        const getRatingBadgeClass = (rating?: string | null) => {
          const r = (rating || "").toLowerCase()
          if (r.includes("xuất sắc") || r.includes("tốt") || r.includes("giỏi") || r.includes("htxs")) {
            return "bg-emerald-50 text-emerald-700 border-emerald-200"
          }
          if (r.includes("khá") || r.includes("hoàn thành")) {
            return "bg-[#F0FDFA] text-[#00736E] border-[#00A19A]/30"
          }
          if (r.includes("đạt")) {
            return "bg-amber-50 text-amber-700 border-amber-200"
          }
          return "bg-slate-100 text-slate-600 border-slate-200"
        }

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 md:p-5">
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
              <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white shrink-0">
                <div>
                  <h3 className="text-sm md:text-base font-bold">
                    Chọn học sinh theo lớp & Kết quả học tập cuối năm
                  </h3>
                  <p className="text-[11px] text-teal-100 mt-0.5">
                    Chọn lớp để xem đầy đủ danh sách học sinh kèm xếp loại Học lực, Rèn luyện, ĐTB và Danh hiệu cuối năm.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="text-teal-100 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddEntry} className="flex-1 flex flex-col overflow-hidden">
                {/* Top Filters */}
                <div className="p-4 border-b border-slate-200 bg-[#F8FAFC] space-y-3 shrink-0">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                    {batch.scopeType === "SYSTEM" && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Cơ sở
                        </label>
                        <select
                          value={pickerCampusId}
                          onChange={(e) => {
                            setPickerCampusId(e.target.value)
                            setPickerClassId("")
                          }}
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                        >
                          <option value="">Tất cả cơ sở</option>
                          {pickerCampuses.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.campusName}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className={batch.scopeType === "SYSTEM" ? "" : "lg:col-span-2"}>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Chọn lớp học ({pickerClasses.length} lớp)
                      </label>
                      <select
                        value={pickerClassId}
                        onChange={(e) => setPickerClassId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800 font-medium"
                      >
                        <option value="">Tất cả lớp (tối đa 120 HS)</option>
                        {pickerClasses.map((cl) => (
                          <option key={cl.id} value={cl.id}>
                            Lớp {cl.className} ({cl.studentCount} HS) • {cl.campusName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Kỳ kết quả học tập
                      </label>
                      <select
                        value={pickerSemester}
                        onChange={(e) =>
                          setPickerSemester(e.target.value as "CN" | "HK2" | "HK1")
                        }
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                      >
                        <option value="CN">Cả năm (Cuối năm)</option>
                        <option value="HK2">Học kỳ II</option>
                        <option value="HK1">Học kỳ I</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Lọc nhanh kết quả
                      </label>
                      <select
                        value={pickerQuickFilter}
                        onChange={(e) =>
                          setPickerQuickFilter(
                            e.target.value as "ALL" | "HAS_REWARD" | "TOP_ACADEMIC"
                          )
                        }
                        className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white text-slate-800"
                      >
                        <option value="ALL">Tất cả học sinh</option>
                        <option value="HAS_REWARD">Có danh hiệu khen thưởng</option>
                        <option value="TOP_ACADEMIC">Học lực Tốt / Giỏi / Xuất sắc</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Tìm tên / mã HS
                      </label>
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={studentQuery}
                          onChange={(e) => setStudentQuery(e.target.value)}
                          placeholder="Tìm nhanh..."
                          className="w-full rounded-xl border border-slate-200 pl-8 pr-2.5 py-1.5 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-slate-600 tabular-nums">
                      Hiển thị <strong>{visiblePickerStudents.length}</strong> học sinh • Đã chọn{" "}
                      <strong className="text-[#00736E]">{selectedStudentIds.length}</strong> học sinh
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={selectAllWithReward}
                        className="px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#00736E] border border-[#00A19A]/40 hover:bg-[#CCFBF1]/60 font-semibold cursor-pointer"
                      >
                        Chọn nhanh HS có danh hiệu cuối năm
                      </button>
                      {selectedStudentIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedStudentIds([])}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 font-medium cursor-pointer"
                        >
                          Bỏ chọn tất cả
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Class Roster Table with End-of-Year Academic Results */}
                <div className="flex-1 overflow-auto min-h-[220px]">
                  <table className="w-full text-left border-collapse tabular-nums">
                    <thead className="bg-[#003B3A] border-b border-[#003B3A] sticky top-0 z-10">
                      <tr>
                        <th className="py-2.5 px-3 w-10">
                          <input
                            type="checkbox"
                            checked={allVisibleSelected}
                            onChange={toggleSelectAllVisible}
                            className="rounded border-slate-300 cursor-pointer"
                          />
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-white whitespace-nowrap">
                          Học sinh & Mã HS
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                          Lớp & Cơ sở
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                          Học lực / KQGD ({pickerSemester})
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap">
                          Rèn luyện
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-teal-100 whitespace-nowrap text-right">
                          ĐTB
                        </th>
                        <th className="py-2.5 px-3 text-[11px] font-semibold text-[#5EEAD4] whitespace-nowrap">
                          Danh hiệu / Khen thưởng cuối năm
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white">
                      {searchingStudents ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            <div className="inline-flex items-center gap-2">
                              <Loader2 className="w-4 h-4 animate-spin text-[#00A19A]" />
                              <span>Đang tải danh sách lớp & kết quả học tập...</span>
                            </div>
                          </td>
                        </tr>
                      ) : visiblePickerStudents.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            Không có học sinh nào phù hợp với bộ lọc lớp / kết quả hiện tại.
                          </td>
                        </tr>
                      ) : (
                        visiblePickerStudents.map((s) => {
                          const checked = selectedStudentIds.includes(s.id)
                          const alreadyInBatch = existingStudentIdsInBatch.has(s.id)
                          const rewardText =
                            [s.summary?.reward, s.summary?.rewardUnexpected]
                              .filter(Boolean)
                              .join(" • ") || ""

                          return (
                            <tr
                              key={s.id}
                              onClick={() =>
                                setSelectedStudentIds((prev) =>
                                  checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                                )
                              }
                              className={`transition-colors align-middle cursor-pointer ${
                                checked
                                  ? "bg-[#F0FDFA]/80 hover:bg-[#F0FDFA]"
                                  : "hover:bg-[#F8FAFC]"
                              }`}
                            >
                              <td className="py-2.5 px-3" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedStudentIds((prev) =>
                                      checked ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                                    )
                                  }
                                  className="rounded border-slate-300 cursor-pointer"
                                />
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-900">
                                    {s.studentName}
                                  </span>
                                  {alreadyInBatch && (
                                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                                      Đã có trong đợt
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">{s.studentCode}</div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                <div className="font-semibold text-[#003B3A]">{s.className}</div>
                                <div className="text-[11px] text-slate-500">{s.campusName}</div>
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap">
                                {s.summary?.academicRating ? (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-semibold ${getRatingBadgeClass(
                                      s.summary.academicRating
                                    )}`}
                                  >
                                    {s.summary.academicRating}
                                    {s.summary.isFallback ? ` (${s.summary.semester})` : ""}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Chưa có</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 whitespace-nowrap text-slate-700">
                                {s.summary?.conductRating || (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap font-semibold text-slate-800">
                                {s.summary?.gpa !== null && s.summary?.gpa !== undefined
                                  ? s.summary.gpa.toFixed(2)
                                  : "—"}
                              </td>
                              <td className="py-2.5 px-3">
                                {rewardText ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold text-[11px]">
                                    {rewardText}
                                  </span>
                                ) : (
                                  <span className="text-slate-400">Chưa ghi nhận</span>
                                )}
                              </td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Bottom Award Configuration Bar */}
                <div className="p-4 border-t border-slate-200 bg-[#F8FAFC] space-y-3 shrink-0">
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Hạng mục khen thưởng *
                      </label>
                      <select
                        required
                        value={entryCategoryId}
                        onChange={(e) => setEntryCategoryId(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                      >
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.sortOrder}. {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Lượt lên sân khấu bắt đầu *
                      </label>
                      <input
                        type="number"
                        min={1}
                        required
                        value={entryAwardOrder}
                        onChange={(e) => setEntryAwardOrder(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                      />
                    </div>

                    <div className="flex items-end pb-1">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sameAwardOrder}
                          onChange={(e) => setSameAwardOrder(e.target.checked)}
                          className="rounded border-slate-300"
                        />
                        <span>Cùng 1 lượt lên sân khấu</span>
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="md:col-span-2">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-medium text-slate-700">
                          Giải thưởng / Danh hiệu mặc định
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#00736E] font-medium cursor-pointer">
                          <input
                            type="checkbox"
                            checked={useSummaryRewardAsTitle}
                            onChange={(e) => setUseSummaryRewardAsTitle(e.target.checked)}
                            className="rounded border-slate-300"
                          />
                          <span>Tự lấy theo danh hiệu cuối năm của HS</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        value={entryAwardTitle}
                        onChange={(e) => setEntryAwardTitle(e.target.value)}
                        placeholder="VD: Học sinh Xuất sắc năm học 2025–2026"
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Kỳ thi / Cấp thi (nếu có)
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={entryExamName}
                          onChange={(e) => setEntryExamName(e.target.value)}
                          placeholder="Kỳ thi..."
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={entryExamLevel}
                          onChange={(e) => setEntryExamLevel(e.target.value)}
                          placeholder="Cấp thi..."
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        Số giấy khen / Phần thưởng
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          type="text"
                          value={entryCertNo}
                          onChange={(e) => setEntryCertNo(e.target.value)}
                          placeholder="Số GK..."
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        />
                        <input
                          type="text"
                          value={entryRewardItem}
                          onChange={(e) => setEntryRewardItem(e.target.value)}
                          placeholder="Phần thưởng..."
                          className="w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs bg-white"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                    <span className="text-xs text-slate-600 tabular-nums">
                      Đã chọn <strong className="text-[#003B3A]">{selectedStudentIds.length}</strong>{" "}
                      học sinh để thêm vào đợt khen thưởng
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowEntryModal(false)}
                        className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={savingEntry || selectedStudentIds.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {savingEntry && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {savingEntry
                            ? "Đang thêm..."
                            : `Thêm ${selectedStudentIds.length || ""} học sinh vào danh sách`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )
      })()}

      {/* Import from SSM Achievements Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="bg-[#003B3A] px-5 py-3.5 flex items-center justify-between text-white">
              <h3 className="text-sm font-bold">Kéo thành tích học sinh từ KT&ĐBCL SSM</h3>
              <button type="button" onClick={() => setShowImportModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Đưa vào hạng mục *
                  </label>
                  <select
                    value={importCategoryId}
                    onChange={(e) => setImportCategoryId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.sortOrder}. {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tìm theo tên/mã học sinh
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={importQuery}
                      onChange={(e) => setImportQuery(e.target.value)}
                      placeholder="Nhập tên HS..."
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={searchAchievements}
                      className="px-3 py-2 rounded-xl bg-slate-100 text-xs font-semibold cursor-pointer"
                    >
                      Lọc
                    </button>
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                {loadingImports ? (
                  <div className="py-8 text-center text-xs text-slate-500">Đang tải thành tích...</div>
                ) : importOptions.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Không tìm thấy thành tích học sinh nào trong phạm vi năm học / cơ sở này.
                  </div>
                ) : (
                  importOptions.map((item) => {
                    const checked = selectedImportIds.includes(item.id)
                    return (
                      <label
                        key={item.id}
                        className="flex items-start gap-3 p-3 hover:bg-slate-50 cursor-pointer text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedImportIds((prev) =>
                              e.target.checked
                                ? [...prev, item.id]
                                : prev.filter((x) => x !== item.id)
                            )
                          }
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <div className="flex-1">
                          <div className="font-semibold text-slate-900">
                            {item.studentName} ({item.className} • {item.campusName})
                          </div>
                          <div className="text-[#00736E] font-medium">{item.awardTitle}</div>
                          {(item.examName || item.examLevel) && (
                            <div className="text-[11px] text-slate-500">
                              {[item.examName, item.examLevel].filter(Boolean).join(" • ")}
                            </div>
                          )}
                        </div>
                      </label>
                    )
                  })
                )}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <span className="text-xs text-slate-600 tabular-nums">
                  Đã chọn: <strong>{selectedImportIds.length}</strong> thành tích
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowImportModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    disabled={importing || selectedImportIds.length === 0}
                    onClick={handleImportAchievements}
                    className="px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    {importing ? "Đang thêm..." : "Kéo vào đợt khen thưởng"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
