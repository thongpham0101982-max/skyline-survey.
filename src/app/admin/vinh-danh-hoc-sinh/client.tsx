"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import toast from "react-hot-toast"
import {
  Trophy,
  Play,
  FileDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  AlertCircle,
  Loader2,
  RefreshCw,
  Minimize2,
  User,
  Users,
  ExternalLink,
  ShieldAlert,
} from "lucide-react"
import { HonorSlideCanvas } from "@/components/rewards/HonorSlideCanvas"
import type { HonorDeckResult, HonorLayoutMode } from "@/lib/rewards/types"

interface AcademicYearOption {
  id: string
  name: string
}

interface CampusOption {
  id: string
  campusCode: string
  campusName: string
}

interface HonorBatchOption {
  id: string
  batchCode: string
  name: string
  academicYearId: string
  academicYearName: string
  scopeType: string
  campusId: string | null
  campusName: string | null
  status: string
  lockedVersion: number
  lockedAt: string | null
  lockedByName: string | null
}

interface CategoryOption {
  id: string
  code: string
  name: string
  sortOrder: number
  entryCount: number
}

export function StudentHonorsClient() {
  const searchParams = useSearchParams()
  const initialBatchCodeParam = searchParams?.get("batchCode")?.trim() || ""

  // Filter options & selections
  const [loadingBatches, setLoadingBatches] = useState(true)
  const [accessError, setAccessError] = useState<string | null>(null)
  const [academicYears, setAcademicYears] = useState<AcademicYearOption[]>([])
  const [campuses, setCampuses] = useState<CampusOption[]>([])
  const [canAccessSystemScope, setCanAccessSystemScope] = useState(false)
  const [batches, setBatches] = useState<HonorBatchOption[]>([])

  const [academicYearId, setAcademicYearId] = useState("")
  const [campusId, setCampusId] = useState("")
  const [selectedBatchCode, setSelectedBatchCode] = useState(initialBatchCodeParam)
  const [categoryId, setCategoryId] = useState("")
  const [layoutMode, setLayoutMode] = useState<HonorLayoutMode>("individual")

  // Preview state
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [previewReady, setPreviewReady] = useState(false)
  const [previewBlockedReason, setPreviewBlockedReason] = useState<string | null>(null)
  const [previewBatchMeta, setPreviewBatchMeta] = useState<HonorBatchOption | null>(null)
  const [categories, setCategories] = useState<CategoryOption[]>([])
  const [deck, setDeck] = useState<HonorDeckResult | null>(null)
  const [currentSlideIdx, setCurrentSlideIdx] = useState(0)

  // Export & Version conflict state
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [staleVersionInfo, setStaleVersionInfo] = useState<{
    expectedVersion: number
    currentVersion: number
    message: string
  } | null>(null)

  // Fullscreen presentation state
  const [isPresenting, setIsPresenting] = useState(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const didApplyUrlBatchRef = useRef(false)

  const fetchBatches = useCallback(async () => {
    setLoadingBatches(true)
    setAccessError(null)
    try {
      const qs = new URLSearchParams()
      if (academicYearId) qs.set("academicYearId", academicYearId)
      if (campusId) qs.set("campusId", campusId)

      const res = await fetch(`/api/admin/honors/batches?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setAccessError(data.error || "Bạn không có quyền truy cập phân hệ Vinh danh học sinh.")
        setBatches([])
        return
      }

      const list: HonorBatchOption[] = data.batches || []
      setBatches(list)
      setAcademicYears(data.academicYears || [])
      setCampuses(data.campuses || [])
      setCanAccessSystemScope(Boolean(data.canAccessSystemScope))

      // Pre-select batch ONLY when explicitly provided via URL param (?batchCode=...) — Blank-First compliant
      if (!didApplyUrlBatchRef.current && initialBatchCodeParam) {
        didApplyUrlBatchRef.current = true
        setSelectedBatchCode(initialBatchCodeParam)
      } else if (list.length > 0) {
        setSelectedBatchCode((prev) =>
          prev && list.some((b) => b.batchCode === prev || b.id === prev) ? prev : ""
        )
      } else {
        setSelectedBatchCode("")
      }
    } catch {
      setAccessError("Không thể kết nối máy chủ để tải danh sách đợt khen thưởng.")
    } finally {
      setLoadingBatches(false)
    }
  }, [academicYearId, campusId, initialBatchCodeParam])

  useEffect(() => {
    fetchBatches()
  }, [fetchBatches])

  const fetchPreview = useCallback(async () => {
    if (!selectedBatchCode) {
      setDeck(null)
      setPreviewReady(false)
      setPreviewBlockedReason(null)
      setPreviewBatchMeta(null)
      setCategories([])
      return
    }

    setLoadingPreview(true)
    setExportError(null)
    setStaleVersionInfo(null)
    setPreviewBlockedReason(null)
    try {
      const qs = new URLSearchParams({
        batchCode: selectedBatchCode,
        layout: layoutMode,
      })
      if (categoryId) qs.set("categoryId", categoryId)

      const res = await fetch(`/api/admin/honors/preview?${qs.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        setPreviewReady(false)
        setDeck(null)
        setPreviewBlockedReason(data.error || "Không thể tải bản xem trước slide.")
        return
      }

      setPreviewBatchMeta(data.batch || null)
      setCategories(data.categories || [])

      if (!data.ready || !data.deck) {
        setPreviewReady(false)
        setDeck(null)
        setPreviewBlockedReason(
          data.message || "Đợt khen thưởng chưa sẵn sàng để trình chiếu hoặc xuất PowerPoint."
        )
        return
      }

      setPreviewReady(true)
      setDeck(data.deck)
      setCurrentSlideIdx(0)
    } catch {
      setPreviewReady(false)
      setDeck(null)
      setPreviewBlockedReason("Lỗi kết nối khi tải bản xem trước slide.")
    } finally {
      setLoadingPreview(false)
    }
  }, [selectedBatchCode, layoutMode, categoryId])

  useEffect(() => {
    fetchPreview()
  }, [fetchPreview])

  // Keyboard navigation for fullscreen presentation (ArrowLeft, ArrowRight, Space, Escape)
  useEffect(() => {
    if (!isPresenting || !deck) return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault()
        setCurrentSlideIdx((idx) => Math.min(deck.slides.length - 1, idx + 1))
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault()
        setCurrentSlideIdx((idx) => Math.max(0, idx - 1))
      } else if (e.key === "Escape") {
        e.preventDefault()
        setIsPresenting(false)
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {})
        }
      }
    }

    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsPresenting(false)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    document.addEventListener("fullscreenchange", onFullscreenChange)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      document.removeEventListener("fullscreenchange", onFullscreenChange)
    }
  }, [isPresenting, deck])

  const startPresentation = async () => {
    if (!previewReady || !deck || deck.slides.length === 0) return
    setIsPresenting(true)
    try {
      if (stageRef.current?.requestFullscreen) {
        await stageRef.current.requestFullscreen()
      }
    } catch {
      // Fallback fixed fullscreen overlay still works
    }
  }

  const exitPresentation = () => {
    setIsPresenting(false)
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {})
    }
  }

  const handleExportPowerPoint = async () => {
    if (!previewReady || !deck) return
    setExporting(true)
    setExportError(null)
    setStaleVersionInfo(null)
    try {
      const res = await fetch("/api/admin/honors/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: deck.batchId,
          expectedVersion: deck.lockedVersion,
          layoutMode,
          categoryId: categoryId || null,
        }),
      })

      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        if (res.status === 409 && data.code === "VERSION_MISMATCH") {
          setStaleVersionInfo({
            expectedVersion: data.expectedVersion,
            currentVersion: data.currentVersion,
            message:
              data.error ||
              "Danh sách đã được chốt lại phiên bản mới. Vui lòng tải lại trước khi xuất.",
          })
          return
        }
        const msg = data.error || "Không thể xuất tệp PowerPoint."
        setExportError(msg)
        toast.error(msg)
        return
      }

      const blob = await res.blob()
      const headerName = res.headers.get("X-Honors-FileName")
      const fileName = headerName || `Vinh_danh_${deck.batchCode}_v${deck.lockedVersion}.pptx`
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
      toast.success(`Đã xuất tệp PowerPoint (${fileName}).`)
    } catch {
      const msg = "Lỗi kết nối máy chủ khi xuất tệp PowerPoint."
      setExportError(msg)
      toast.error(msg)
    } finally {
      setExporting(false)
    }
  }

  const activeSlide = deck?.slides[currentSlideIdx] || null

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-6 space-y-5">
      {/* Masthead */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#003B3A] p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-[#00736E] text-xs font-semibold mb-1">
            <Trophy className="w-4 h-4" />
            <span>Học sinh • Vinh danh học sinh</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold text-[#003B3A]">
            Trình chiếu & Xuất PowerPoint Vinh danh học sinh
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1">
            Đọc trực tiếp bản chốt còn hiệu lực từ phân hệ Quản lý khen thưởng. Hỗ trợ trình chiếu sân khấu toàn màn hình và xuất PowerPoint 16:9 chỉnh sửa được.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {previewBatchMeta && (
            <Link
              href={`/admin/khen-thuong/${previewBatchMeta.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở đợt nguồn</span>
            </Link>
          )}
          <button
            type="button"
            disabled={!previewReady || !deck || loadingPreview}
            onClick={startPresentation}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00A19A] hover:bg-[#008B85] text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            <Play className="w-4 h-4" />
            <span>Trình chiếu</span>
          </button>
          <button
            type="button"
            disabled={!previewReady || !deck || loadingPreview || exporting}
            onClick={handleExportPowerPoint}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#003B3A] hover:bg-[#00514F] text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
          >
            {exporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileDown className="w-4 h-4" />
            )}
            <span>{exporting ? "Đang xuất .pptx..." : "Xuất PowerPoint"}</span>
          </button>
        </div>
      </div>

      {/* Permission error */}
      {accessError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-4 flex items-center gap-3 text-sm">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>{accessError}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 shadow-xs grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Năm học</label>
          <select
            value={academicYearId}
            onChange={(e) => {
              setAcademicYearId(e.target.value)
              setCategoryId("")
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-800 focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">Tất cả năm học</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Cơ sở</label>
          <select
            value={campusId}
            onChange={(e) => {
              setCampusId(e.target.value)
              setCategoryId("")
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-800 focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">Tất cả cơ sở được cấp</option>
            {canAccessSystemScope && <option value="SYSTEM">Toàn hệ thống Sky-Line</option>}
            {campuses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.campusName}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Đợt khen thưởng</label>
          <select
            value={selectedBatchCode}
            onChange={(e) => {
              setSelectedBatchCode(e.target.value)
              setCategoryId("")
            }}
            disabled={loadingBatches}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-800 focus:outline-none focus:border-[#00A19A]"
          >
            <option value="">
              {loadingBatches ? "Đang tải đợt..." : "Chọn đợt khen thưởng"}
            </option>
            {batches.map((b) => (
              <option key={b.id} value={b.batchCode}>
                [{b.batchCode}] {b.name} {b.status === "LOCKED" ? `(Đã chốt v${b.lockedVersion})` : "(Nháp)"}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Hạng mục</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={!previewReady || categories.length === 0}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white text-slate-800 focus:outline-none focus:border-[#00A19A] disabled:bg-slate-50"
          >
            <option value="">Tất cả hạng mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.sortOrder}. {c.name} ({c.entryCount} lượt)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Unified Ledger Strip: Status, Locked Version, Unique Students, Awards, Categories */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs grid grid-cols-2 md:grid-cols-5 divide-y md:divide-y-0 md:divide-x divide-[#E2E8F0] tabular-nums">
        <div className="p-4">
          <div className="text-xs text-slate-500">Trạng thái đợt</div>
          <div className="mt-1.5 font-bold text-sm">
            {previewBatchMeta?.status === "LOCKED" ? (
              <span className="inline-flex items-center gap-1 text-emerald-700">
                <Lock className="w-3.5 h-3.5" /> Đã chốt
              </span>
            ) : previewBatchMeta ? (
              <span className="text-amber-600">
                {previewBatchMeta.status === "ARCHIVED" ? "Đã lưu trữ" : "Bản nháp"}
              </span>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Phiên bản chốt</div>
          <div className="text-xl font-bold text-[#003B3A] mt-1">
            {previewBatchMeta && previewBatchMeta.lockedVersion > 0
              ? `v${previewBatchMeta.lockedVersion}`
              : "Chưa chốt"}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Số học sinh duy nhất</div>
          <div className="text-xl font-bold text-[#003B3A] mt-1">
            {deck ? deck.stats.uniqueStudents : 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Số lượt khen</div>
          <div className="text-xl font-bold text-[#00736E] mt-1">
            {deck ? deck.stats.totalAwards : 0}
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs text-slate-500">Số hạng mục hiển thị</div>
          <div className="text-xl font-bold text-slate-800 mt-1">
            {deck ? deck.stats.totalCategories : 0}
          </div>
        </div>
      </div>

      {/* Stale version conflict alert */}
      {staleVersionInfo && (
        <div className="bg-amber-50 border border-amber-300 text-amber-900 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Phiên bản bản chốt đã thay đổi</div>
              <div className="text-xs mt-0.5">{staleVersionInfo.message}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchPreview}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Tải phiên bản mới (v{staleVersionInfo.currentVersion})</span>
          </button>
        </div>
      )}

      {/* Export error */}
      {exportError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3.5 flex items-center gap-2 text-xs font-medium">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{exportError}</span>
        </div>
      )}

      {/* Layout Switcher & Slide Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-white border border-[#E2E8F0] p-1 shadow-xs">
          <button
            type="button"
            onClick={() => setLayoutMode("individual")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              layoutMode === "individual"
                ? "bg-[#003B3A] text-white"
                : "text-slate-600 hover:text-[#003B3A]"
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Theo từng học sinh</span>
          </button>
          <button
            type="button"
            onClick={() => setLayoutMode("group")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              layoutMode === "group"
                ? "bg-[#003B3A] text-white"
                : "text-slate-600 hover:text-[#003B3A]"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Theo nhóm</span>
          </button>
        </div>

        {previewReady && deck && (
          <div className="flex items-center gap-2 tabular-nums">
            <button
              type="button"
              disabled={currentSlideIdx <= 0}
              onClick={() => setCurrentSlideIdx((i) => Math.max(0, i - 1))}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Trang trước</span>
            </button>
            <span className="px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#003B3A]">
              Trang {currentSlideIdx + 1} / {deck.slides.length}
            </span>
            <button
              type="button"
              disabled={currentSlideIdx >= deck.slides.length - 1}
              onClick={() =>
                setCurrentSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1))
              }
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <span>Trang sau</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Preview Stage */}
      {loadingPreview ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-16 text-center text-slate-500">
          <div className="inline-flex items-center gap-2.5 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#00A19A]" />
            <span>Đang dựng bản xem trước slide vinh danh...</span>
          </div>
        </div>
      ) : !selectedBatchCode ? (
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-14 text-center space-y-2">
          <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">
            Chưa chọn đợt khen thưởng
          </div>
          <p className="text-xs text-slate-500">
            Chọn một đợt khen thưởng đã chốt ở bộ lọc phía trên hoặc mở trực tiếp từ phân hệ Quản lý khen thưởng.
          </p>
        </div>
      ) : !previewReady || !activeSlide || !deck ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-10 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <div className="text-base font-bold text-slate-800">
            Chưa thể tạo hoặc xuất slide vinh danh
          </div>
          <p className="text-sm text-slate-600 max-w-xl mx-auto">
            {previewBlockedReason ||
              "Đợt khen thưởng chưa chốt hoặc danh sách chốt rỗng."}
          </p>
          {previewBatchMeta && (
            <div className="pt-2">
              <Link
                href={`/admin/khen-thuong/${previewBatchMeta.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Mở đợt trong Quản lý khen thưởng</span>
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <HonorSlideCanvas slide={activeSlide} batchName={deck.batchName} />

          {/* Slide Navigation Strip */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3 shadow-xs">
            <div className="text-xs font-semibold text-slate-600 mb-2">
              Danh sách trang trình chiếu ({deck.slides.length} trang)
            </div>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {deck.slides.map((s, idx) => {
                const isSelected = idx === currentSlideIdx
                const label =
                  s.kind === "cover"
                    ? "Bìa đợt"
                    : s.kind === "category_intro"
                      ? `Mở HM ${s.categoryIndex}`
                      : s.kind === "individual"
                        ? s.studentName
                        : s.kind === "group"
                          ? `Nhóm (${s.items.length} HS)`
                          : s.kind === "category_presenter"
                            ? "Mời trao thưởng"
                            : "Chúc mừng cuối"
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCurrentSlideIdx(idx)}
                    className={`shrink-0 px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer min-w-[130px] max-w-[180px] ${
                      isSelected
                        ? "border-[#00A19A] bg-[#F0FDFA] text-[#003B3A]"
                        : "border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                    }`}
                  >
                    <div className="text-[10px] font-bold text-[#00736E] tabular-nums">
                      Trang {s.slideNumber}
                    </div>
                    <div className="text-xs font-semibold truncate mt-0.5">{label}</div>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Presentation Overlay */}
      <div
        ref={stageRef}
        className={
          isPresenting && activeSlide && deck
            ? "fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center"
            : "hidden"
        }
      >
        {isPresenting && activeSlide && deck && (
          <>
            <div className="w-full h-full flex items-center justify-center p-2">
              <div className="w-full max-w-[177.78vh] max-h-full">
                <HonorSlideCanvas
                  slide={activeSlide}
                  batchName={deck.batchName}
                  fullscreen
                />
              </div>
            </div>

            {/* Subtle stage controls */}
            <div className="fixed bottom-4 right-4 flex items-center gap-2 bg-slate-950/75 backdrop-blur-sm text-white px-3 py-2 rounded-xl border border-white/15 text-xs tabular-nums">
              <button
                type="button"
                disabled={currentSlideIdx <= 0}
                onClick={() => setCurrentSlideIdx((i) => Math.max(0, i - 1))}
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                title="Trang trước (←)"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="font-semibold px-1">
                {currentSlideIdx + 1} / {deck.slides.length}
              </span>
              <button
                type="button"
                disabled={currentSlideIdx >= deck.slides.length - 1}
                onClick={() =>
                  setCurrentSlideIdx((i) => Math.min(deck.slides.length - 1, i + 1))
                }
                className="p-1.5 rounded-lg hover:bg-white/15 disabled:opacity-30 cursor-pointer"
                title="Trang sau (→)"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="w-px h-4 bg-white/20 mx-1" />
              <button
                type="button"
                onClick={exitPresentation}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-white/15 cursor-pointer"
                title="Thoát trình chiếu (Esc)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Esc</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
