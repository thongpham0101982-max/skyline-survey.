"use client"

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import toast from "react-hot-toast"
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Database,
  Lock,
  Plus,
  RefreshCw,
  Settings,
  X,
} from "lucide-react"
import type {
  WorkHubKpiDefinitionRecord,
  WorkHubKpiDirection,
  WorkHubKpiEvaluationResult,
  WorkHubKpiFormulaType,
  WorkHubKpiPeriodTargets,
  WorkHubKpiTargetScope,
} from "@/lib/workhub/types"
import type { KtdbclPositionMeta } from "@/lib/workhub/ktdbclKpiCatalog2627"
import { DateInput } from "@/components/ui/date-input"

const DIRECTION_VI: Record<string, string> = {
  HIGHER_IS_BETTER: "Càng cao càng tốt (Tăng)",
  LOWER_IS_BETTER: "Càng thấp càng tốt (Giảm)",
  WITHIN_RANGE: "Đạt trong khoảng",
}

const FORMULA_VI: Record<string, string> = {
  ON_TIME_TASK_RATE: "Tự động • Tỷ lệ CV đúng hạn",
  ACCEPTED_TASK_RATE: "Tự động • Tỷ lệ CV nghiệm thu",
  ON_TIME_REPORT_RATE: "Tự động • Tỷ lệ báo cáo tuần",
  DELIVERABLE_PASS_RATE: "Tự động • Tỷ lệ sản phẩm đạt",
  CONFIRMED_OUTPUT_COUNT: "Tự động • Đếm sản phẩm",
  MANUAL_METRIC: "Đối soát minh chứng / Nhập tay",
}

const BAND_META: Record<string, { label: string; cls: string }> = {
  PASS: { label: "Đạt ngưỡng", cls: "bg-emerald-50 text-[#059669] border-emerald-200" },
  WARNING: { label: "Cảnh báo", cls: "bg-amber-50 text-[#D97706] border-amber-200" },
  FAIL: { label: "Chưa đạt", cls: "bg-rose-50 text-[#E11D48] border-rose-200" },
  INSUFFICIENT_DATA: {
    label: "Chưa đủ dữ liệu",
    cls: "bg-slate-100 text-slate-600 border-slate-300",
  },
}

type EvalPeriodMode = "DOT_1" | "DOT_2" | "DOT_HE" | "MONTHLY"

function formatSlot(
  slot: { target: number | null; weight: number | null } | undefined,
  unit: string
) {
  if (!slot || slot.target === null || slot.target === undefined) {
    return { targetText: "—", weightText: "" }
  }
  const tVal =
    unit === "%"
      ? `${slot.target}%`
      : unit === "follower"
      ? `${slot.target.toLocaleString("vi-VN")}`
      : `${slot.target} ${unit}`
  const wText =
    slot.weight !== null && slot.weight !== undefined ? `Tỷ trọng ${slot.weight}%` : ""
  return { targetText: tVal, weightText: wText }
}

function WorkHubKpisInner() {
  const searchParams = useSearchParams()
  const now = new Date()

  const [activeSubTab, setActiveSubTab] = useState<"EVALUATION" | "DEFINITIONS">(() =>
    searchParams?.get("tab") === "definitions" ? "DEFINITIONS" : "EVALUATION"
  )
  const [targetScope, setTargetScope] = useState<WorkHubKpiTargetScope>(
    () => (searchParams?.get("targetScope") as WorkHubKpiTargetScope) || "INDIVIDUAL"
  )
  const [evalPositionKey, setEvalPositionKey] = useState<string>("NV_KT_PT")
  const [defPositionFilter, setDefPositionFilter] = useState<string>("ALL")
  const [targetEntityId, setTargetEntityId] = useState<string>(
    () => searchParams?.get("targetEntityId") || ""
  )
  const [periodMode, setPeriodMode] = useState<EvalPeriodMode>("DOT_1")
  const [month, setMonth] = useState<number>(now.getMonth() + 1)
  const [year, setYear] = useState<number>(now.getFullYear())

  const [loading, setLoading] = useState<boolean>(true)
  const [seeding, setSeeding] = useState<boolean>(false)
  const [data, setData] = useState<any | null>(null)

  const [inspectItem, setInspectItem] = useState<WorkHubKpiEvaluationResult | null>(null)
  const [manualInputItem, setManualInputItem] = useState<WorkHubKpiEvaluationResult | null>(null)
  const [manualValue, setManualValue] = useState<string>("")
  const [manualEvidence, setManualEvidence] = useState<string>("")

  // KPI Definition Builder Modal State
  const [showKpiModal, setShowKpiModal] = useState<boolean>(false)
  const [editingKpi, setEditingKpi] = useState<WorkHubKpiDefinitionRecord | null>(null)
  const [kpiCode, setKpiCode] = useState("")
  const [kpiName, setKpiName] = useState("")
  const [kpiPurpose, setKpiPurpose] = useState("")
  const [kpiUnit, setKpiUnit] = useState("%")
  const [kpiScope, setKpiScope] = useState<WorkHubKpiTargetScope>("INDIVIDUAL")
  const [kpiPositionKey, setKpiPositionKey] = useState<string>("NV_KT_PT")
  const [kpiGradeGroup, setKpiGradeGroup] = useState<string>("SKL04.3 trở xuống")
  const [kpiEvaluatorNote, setKpiEvaluatorNote] = useState<string>("")
  const [kpiRaciNote, setKpiRaciNote] = useState<string>("")
  const [kpiFormula, setKpiFormula] = useState<WorkHubKpiFormulaType>("MANUAL_METRIC")
  const [kpiDirection, setKpiDirection] = useState<WorkHubKpiDirection>("HIGHER_IS_BETTER")
  const [kpiTarget, setKpiTarget] = useState<number>(95)
  const [kpiPass, setKpiPass] = useState<number>(95)
  const [kpiWarn, setKpiWarn] = useState<number>(85)
  const [kpiFail, setKpiFail] = useState<number>(70)
  const [kpiRangeMin, setKpiRangeMin] = useState<string>("5")
  const [kpiRangeMax, setKpiRangeMax] = useState<string>("15")
  const [kpiWeight, setKpiWeight] = useState<string>("15")
  const [kpiCap, setKpiCap] = useState<number>(100)
  const [kpiEffectiveFrom, setKpiEffectiveFrom] = useState<string>("2026-09-01")
  const [kpiChangeReason, setKpiChangeReason] = useState<string>("")
  // Per-period targets in modal
  const [dot1Target, setDot1Target] = useState<string>("95")
  const [dot1Weight, setDot1Weight] = useState<string>("15")
  const [dot2Target, setDot2Target] = useState<string>("95")
  const [dot2Weight, setDot2Weight] = useState<string>("15")
  const [dotHeTarget, setDotHeTarget] = useState<string>("")
  const [dotHeWeight, setDotHeWeight] = useState<string>("")

  const loadKpis = useCallback(async () => {
    setLoading(true)
    try {
      const activePosKey =
        targetScope === "DEPARTMENT" ? "BAN_KT_DBCL" : evalPositionKey || "ALL"
      const qs = new URLSearchParams({
        resource: "kpis",
        targetScope,
        positionKey: activePosKey,
        targetEntityId,
        periodMode,
        month: String(month),
        year: String(year),
      })
      const res = await fetch(`/api/workhub?${qs.toString()}`)
      const json = await res.json()
      if (json.success) {
        setData(json)
        if (!targetEntityId && json.actor) {
          if (targetScope === "INDIVIDUAL") setTargetEntityId(json.actor.userId)
          else if (targetScope === "DEPARTMENT")
            setTargetEntityId(json.departments?.[0]?.id || json.actor.primaryDepartmentId || "")
          else setTargetEntityId(json.actor.primaryCampusId || json.campuses?.[0]?.id || "")
        }
      } else {
        toast.error(json.error || "Không tải được dữ liệu KPI")
      }
    } finally {
      setLoading(false)
    }
  }, [targetScope, evalPositionKey, targetEntityId, periodMode, month, year])

  useEffect(() => {
    loadKpis()
  }, [loadKpis])

  const handleSeedOfficialCatalog = async () => {
    setSeeding(true)
    try {
      const res = await fetch("/api/workhub", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEED_KTDBCL_KPI_CATALOG",
          payload: {},
        }),
      })
      const json = await res.json()
      if (json.success) {
        toast.success(
          `Đã đồng bộ bộ KPI chuẩn 2026–2027: thêm mới ${json.created} chỉ số (bỏ qua ${json.skipped} chỉ số đã có).`
        )
        await loadKpis()
      } else {
        toast.error(json.error || "Không thể đồng bộ bộ KPI chuẩn")
      }
    } finally {
      setSeeding(false)
    }
  }

  const handleSaveManualOrConfirm = async (
    kpi: WorkHubKpiEvaluationResult,
    mode: "SAVE_MANUAL_VALUE" | "CONFIRM_RESULT"
  ) => {
    const periodStart =
      data?.periodMeta?.periodStart ||
      new Date(Date.UTC(year, month - 1, 1, 0, 0, 0)).toISOString()
    const periodEnd =
      data?.periodMeta?.periodEnd ||
      new Date(Date.UTC(year, month, 0, 23, 59, 59)).toISOString()

    const res = await fetch("/api/workhub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_OR_CONFIRM_KPI",
        payload: {
          kpiId: kpi.kpiId,
          targetScope: kpi.targetScope,
          targetEntityId: kpi.targetEntityId,
          periodKey: kpi.periodKey,
          periodLabel: kpi.periodLabel,
          periodStart,
          periodEnd,
          mode,
          manualActualValue: mode === "SAVE_MANUAL_VALUE" ? Number(manualValue) : undefined,
          manualEvidenceNote: mode === "SAVE_MANUAL_VALUE" ? manualEvidence : undefined,
        },
      }),
    })
    const json = await res.json()
    if (json.success) {
      toast.success(
        mode === "CONFIRM_RESULT"
          ? `Đã xác nhận chốt kết quả ${kpi.kpiCode} (khóa phiên bản v${kpi.kpiVersion})`
          : "Đã lưu số liệu KPI nhập tay"
      )
      setManualInputItem(null)
      await loadKpis()
    } else {
      toast.error(json.error || "Lỗi lưu kết quả KPI")
    }
  }

  const positions: KtdbclPositionMeta[] = useMemo(() => data?.positions || [], [data])

  const openCreateKpi = () => {
    const selectedPos = positions.find((p) => p.positionKey === defPositionFilter)
    setEditingKpi(null)
    setKpiCode("")
    setKpiName("")
    setKpiPurpose("")
    setKpiUnit("%")
    setKpiScope(selectedPos?.targetScope || "INDIVIDUAL")
    setKpiPositionKey(selectedPos?.positionKey || "NV_KT_PT")
    setKpiGradeGroup(selectedPos?.gradeGroup || "SKL04.3 trở xuống")
    setKpiEvaluatorNote(selectedPos?.evaluatorNote || "")
    setKpiRaciNote("")
    setKpiFormula("MANUAL_METRIC")
    setKpiDirection("HIGHER_IS_BETTER")
    setKpiTarget(95)
    setKpiPass(95)
    setKpiWarn(85)
    setKpiFail(70)
    setKpiWeight("10")
    setKpiCap(100)
    setKpiEffectiveFrom("2026-09-01")
    setDot1Target("95")
    setDot1Weight("10")
    setDot2Target("95")
    setDot2Weight("10")
    setDotHeTarget("")
    setDotHeWeight("")
    setKpiChangeReason("")
    setShowKpiModal(true)
  }

  const openEditKpi = (def: WorkHubKpiDefinitionRecord) => {
    setEditingKpi(def)
    setKpiCode(def.kpiCode)
    setKpiName(def.name)
    setKpiPurpose(def.purpose)
    setKpiUnit(def.unit)
    setKpiScope(def.targetScope)
    setKpiPositionKey(def.positionKey || "")
    setKpiGradeGroup(def.gradeGroup || "")
    setKpiEvaluatorNote(def.evaluatorNote || "")
    setKpiRaciNote(def.raciNote || "")
    setKpiFormula(def.formulaType)
    setKpiDirection(def.direction)
    setKpiTarget(def.targetValue)
    setKpiPass(def.passThreshold)
    setKpiWarn(def.warningThreshold)
    setKpiFail(def.failThreshold)
    setKpiRangeMin(String(def.formulaConfig.rangeMin ?? 5))
    setKpiRangeMax(String(def.formulaConfig.rangeMax ?? 15))
    setKpiWeight(def.weight !== null ? String(def.weight) : "")
    setKpiCap(def.capScorePercent)
    setKpiEffectiveFrom(def.effectiveFrom.slice(0, 10))
    setDot1Target(
      def.periodTargets?.dot1?.target !== null && def.periodTargets?.dot1?.target !== undefined
        ? String(def.periodTargets.dot1.target)
        : ""
    )
    setDot1Weight(
      def.periodTargets?.dot1?.weight !== null && def.periodTargets?.dot1?.weight !== undefined
        ? String(def.periodTargets.dot1.weight)
        : ""
    )
    setDot2Target(
      def.periodTargets?.dot2?.target !== null && def.periodTargets?.dot2?.target !== undefined
        ? String(def.periodTargets.dot2.target)
        : ""
    )
    setDot2Weight(
      def.periodTargets?.dot2?.weight !== null && def.periodTargets?.dot2?.weight !== undefined
        ? String(def.periodTargets.dot2.weight)
        : ""
    )
    setDotHeTarget(
      def.periodTargets?.dotHe?.target !== null && def.periodTargets?.dotHe?.target !== undefined
        ? String(def.periodTargets.dotHe.target)
        : ""
    )
    setDotHeWeight(
      def.periodTargets?.dotHe?.weight !== null && def.periodTargets?.dotHe?.weight !== undefined
        ? String(def.periodTargets.dotHe.weight)
        : ""
    )
    setKpiChangeReason("")
    setShowKpiModal(true)
  }

  const handleSaveKpiDefinition = async (e: React.FormEvent) => {
    e.preventDefault()
    const posMeta = positions.find((p) => p.positionKey === kpiPositionKey)
    const parseOptNum = (s: string) => (s.trim() === "" ? null : Number(s))
    const periodTargets: WorkHubKpiPeriodTargets = {
      dot1: { target: parseOptNum(dot1Target), weight: parseOptNum(dot1Weight) },
      dot2: { target: parseOptNum(dot2Target), weight: parseOptNum(dot2Weight) },
      dotHe: { target: parseOptNum(dotHeTarget), weight: parseOptNum(dotHeWeight) },
    }

    const res = await fetch("/api/workhub", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SAVE_KPI_DEFINITION",
        payload: {
          id: editingKpi?.id,
          kpiCode,
          name: kpiName,
          purpose: kpiPurpose,
          unit: kpiUnit,
          targetScope: kpiScope,
          positionKey: kpiPositionKey || null,
          positionLabel: posMeta?.positionLabel || (kpiPositionKey || null),
          gradeGroup: kpiGradeGroup || null,
          evaluatorNote: kpiEvaluatorNote || null,
          raciNote: kpiRaciNote || null,
          periodTargets,
          evaluationCycle: "SEMESTER",
          effectiveFrom: kpiEffectiveFrom,
          targetValue: kpiTarget,
          direction: kpiDirection,
          formulaType: kpiFormula,
          formulaConfig:
            kpiDirection === "WITHIN_RANGE"
              ? { rangeMin: Number(kpiRangeMin), rangeMax: Number(kpiRangeMax) }
              : undefined,
          passThreshold: kpiPass,
          warningThreshold: kpiWarn,
          failThreshold: kpiFail,
          weight: kpiWeight.trim() ? Number(kpiWeight) : null,
          capScorePercent: kpiCap,
          changeReason: kpiChangeReason,
        },
      }),
    })
    const json = await res.json()
    if (json.success) {
      toast.success(
        editingKpi
          ? `Đã cập nhật KPI sang phiên bản v${json.versionNumber} (không ảnh hưởng kết quả đã chốt)`
          : "Đã tạo mới cấu hình chỉ số KPI"
      )
      setShowKpiModal(false)
      await loadKpis()
    } else {
      toast.error(json.error || "Không lưu được cấu hình KPI")
    }
  }

  const evaluations: WorkHubKpiEvaluationResult[] = data?.evaluations || []
  const definitions: WorkHubKpiDefinitionRecord[] = data?.definitions || []
  const scorecard = data?.scorecard
  const actor = data?.actor
  const canConfirm =
    actor?.isExecutive || actor?.isDepartmentHead || actor?.isCampusHead
  const canManageDefinitions = Boolean(actor?.canManageKpiDefinitions || canConfirm)

  const filteredDefinitions = useMemo(() => {
    if (defPositionFilter === "ALL") return definitions
    return definitions.filter((d) => d.positionKey === defPositionFilter)
  }, [definitions, defPositionFilter])

  const selectedPositionMeta = useMemo(
    () => positions.find((p) => p.positionKey === defPositionFilter) || null,
    [positions, defPositionFilter]
  )

  const selectedPositionWeightTotals = useMemo(() => {
    if (!selectedPositionMeta) return null
    const sumSlot = (slotKey: "dot1" | "dot2" | "dotHe") =>
      Number(
        filteredDefinitions
          .reduce((acc, d) => acc + Number(d.periodTargets?.[slotKey]?.weight || 0), 0)
          .toFixed(1)
      )
    return {
      dot1: sumSlot("dot1"),
      dot2: sumSlot("dot2"),
      dotHe: sumSlot("dotHe"),
    }
  }, [filteredDefinitions, selectedPositionMeta])

  const individualPositions = useMemo(
    () => positions.filter((p) => p.targetScope === "INDIVIDUAL"),
    [positions]
  )

  return (
    <div className="space-y-4">
      {/* Thanh chuyển đổi chế độ: Đánh giá KPI & Thiết lập bộ chỉ số KPI */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab("EVALUATION")}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
              activeSubTab === "EVALUATION"
                ? "bg-[#003B3A] text-white shadow-xs"
                : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:border-[#00A19A]"
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Đánh giá &amp; xác nhận kết quả KPI
          </button>

          {canManageDefinitions && (
            <button
              type="button"
              onClick={() => setActiveSubTab("DEFINITIONS")}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                activeSubTab === "DEFINITIONS"
                  ? "bg-[#003B3A] text-white shadow-xs"
                  : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:border-[#00A19A]"
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Thiết lập &amp; phiên bản bộ chỉ số KPI ({definitions.length})
            </button>
          )}
        </div>

        {activeSubTab === "EVALUATION" && (
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <select
              value={targetScope}
              onChange={(e) => {
                setTargetScope(e.target.value as WorkHubKpiTargetScope)
                setTargetEntityId("")
              }}
              className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 font-semibold text-[#003B3A]"
            >
              <option value="INDIVIDUAL">Đối tượng: Cá nhân theo vị trí</option>
              <option value="DEPARTMENT">Đối tượng: KPI Hệ thống / Toàn Ban (BSC)</option>
            </select>

            {targetScope === "INDIVIDUAL" && (
              <select
                value={evalPositionKey}
                onChange={(e) => setEvalPositionKey(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-[#F0FDFA] px-3 py-1.5 font-semibold text-[#00736E]"
              >
                {individualPositions.map((pos) => (
                  <option key={pos.positionKey} value={pos.positionKey}>
                    Vị trí: {pos.positionLabel}
                  </option>
                ))}
                <option value="ALL">Tất cả vị trí cá nhân</option>
              </select>
            )}

            {targetScope === "INDIVIDUAL" && canConfirm && (
              <select
                value={targetEntityId}
                onChange={(e) => setTargetEntityId(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 max-w-[190px]"
              >
                {(data?.users || []).map((u: any) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                  </option>
                ))}
              </select>
            )}

            {targetScope === "DEPARTMENT" && (
              <select
                value={targetEntityId}
                onChange={(e) => setTargetEntityId(e.target.value)}
                className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5"
              >
                {(data?.departments || []).map((d: any) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}

            <select
              value={periodMode}
              onChange={(e) => setPeriodMode(e.target.value as EvalPeriodMode)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 font-medium text-slate-800"
            >
              <option value="DOT_1">Đợt 1 (01/09 – 31/01)</option>
              <option value="DOT_2">Đợt 2 (01/02 – 31/05)</option>
              <option value="DOT_HE">Đợt Hè (01/06 – 31/08)</option>
              <option value="MONTHLY">Theo tháng</option>
            </select>

            {periodMode === "MONTHLY" && (
              <>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      Tháng {m}
                    </option>
                  ))}
                </select>

                <select
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5"
                >
                  {[year - 1, year, year + 1].map((y) => (
                    <option key={y} value={y}>
                      Năm {y}
                    </option>
                  ))}
                </select>
              </>
            )}
          </div>
        )}
      </div>

      {activeSubTab === "EVALUATION" ? (
        <>
          {/* Bảng điểm tổng hợp & Kiểm tra tổng trọng số */}
          {scorecard && scorecard.configuredKpiCount > 0 && (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-2 tabular-nums">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-slate-500">Số chỉ số áp dụng trong kỳ:</span>
                  <div className="text-base font-bold text-[#003B3A]">
                    {scorecard.configuredKpiCount} chỉ số
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Tổng tỷ trọng cấu hình:</span>
                  <div className="text-base font-bold text-slate-800">
                    {scorecard.weightedKpiCount > 0
                      ? `${scorecard.totalConfiguredWeight}%`
                      : "Không dùng trọng số"}
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Chỉ số chưa đủ dữ liệu:</span>
                  <div className="text-base font-bold text-slate-700">
                    {scorecard.insufficientDataCount} chỉ số
                  </div>
                </div>
                <div>
                  <span className="text-slate-500">Điểm tổng hợp (có trần):</span>
                  <div className="text-base font-bold text-[#00736E]">
                    {scorecard.aggregatedDisplay}
                  </div>
                </div>
              </div>

              {scorecard.weightValidationWarning && targetScope === "INDIVIDUAL" && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-[#D97706] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {scorecard.weightValidationWarning}
                </div>
              )}
            </div>
          )}

          {/* Bảng Chỉ số KPI theo chuẩn Sky-Line Academic Ledger */}
          {loading && !data ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
              <RefreshCw className="w-5 h-5 animate-spin text-[#00A19A] mx-auto mb-2" />
              Đang tính toán kết quả KPI từ dữ liệu công việc &amp; báo cáo...
            </div>
          ) : evaluations.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center space-y-3">
              <p className="text-sm font-bold text-[#003B3A]">
                Chưa có chỉ số KPI nào áp dụng cho đối tượng / kỳ đánh giá này
              </p>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">
                Vui lòng chọn đúng vị trí áp dụng hoặc chuyển sang tab Thiết lập bộ chỉ số KPI để khởi tạo bộ chỉ tiêu chuẩn 2026–2027 của Ban KT&amp;ĐBCL.
              </p>
              {canManageDefinitions && (
                <button
                  type="button"
                  onClick={() => setActiveSubTab("DEFINITIONS")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Mở tab Thiết lập bộ chỉ số KPI
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                        Mã &amp; Tên chỉ số KPI
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                        Nguồn &amp; Chiều đánh giá
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                        Chỉ tiêu &amp; Tỷ trọng kỳ
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                        Kết quả thực tế
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                        Đánh giá ngưỡng
                      </th>
                      <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white text-right">
                        Thao tác
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                    {evaluations.map((ev) => {
                      const bMeta = BAND_META[ev.outcomeBand] || BAND_META.INSUFFICIENT_DATA
                      return (
                        <tr key={ev.kpiId} className="hover:bg-[#F8FAFC] transition-colors align-middle">
                          <td className="py-3 px-3 min-w-[260px]">
                            <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                              <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[10px] font-semibold">
                                {ev.kpiCode}
                              </span>
                              <span>{ev.kpiName}</span>
                              {ev.status === "CONFIRMED" && (
                                <span title="Đã chốt phiên bản">
                                  <Lock className="w-3 h-3 text-[#059669] shrink-0" />
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {ev.raciNote || ev.purpose}
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                ev.dataSourceType === "AUTO"
                                  ? "bg-[#F0FDFA] text-[#00736E] border-teal-200"
                                  : "bg-amber-50 text-[#D97706] border-amber-200"
                              }`}
                            >
                              {ev.dataSourceType === "AUTO" ? "Tự động từ nguồn" : "Nhập tay có minh chứng"}
                            </span>
                            <div className="text-[11px] text-slate-500 mt-1">
                              {DIRECTION_VI[ev.direction] || ev.direction}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="font-semibold text-slate-800">
                              {ev.direction === "LOWER_IS_BETTER" ? "≤ " : ""}
                              {ev.unit === "follower"
                                ? ev.targetValue.toLocaleString("vi-VN")
                                : ev.targetValue}
                              {ev.unit === "%" ? "%" : ` ${ev.unit}`}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {ev.weight
                                ? `Tỷ trọng: ${ev.weight}% (Trần ${ev.capScorePercent}%)`
                                : "Theo dõi độc lập"}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="font-bold text-[#003B3A] text-sm">{ev.actualDisplay}</div>
                            {ev.denominatorValue !== null && (
                              <div className="text-[11px] text-slate-500">
                                Tử số: {ev.numeratorValue ?? 0} / Mẫu số: {ev.denominatorValue}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold border ${bMeta.cls}`}
                            >
                              {bMeta.label}
                            </span>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {ev.status === "CONFIRMED"
                                ? `Đã xác nhận bởi ${ev.confirmedByName}`
                                : "Tạm tính"}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => setInspectItem(ev)}
                              className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] text-[#003B3A] border border-[#E2E8F0] hover:border-[#00A19A]"
                            >
                              Công thức &amp; RACI
                            </button>

                            {ev.dataSourceType === "MANUAL" && ev.status !== "CONFIRMED" && (
                              <button
                                type="button"
                                onClick={() => {
                                  setManualInputItem(ev)
                                  setManualValue(
                                    ev.actualValue !== null ? String(ev.actualValue) : ""
                                  )
                                  setManualEvidence(ev.manualEvidenceNote || "")
                                }}
                                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-50 text-[#D97706] border border-amber-200"
                              >
                                Nhập tay
                              </button>
                            )}

                            {canConfirm &&
                              ev.status !== "CONFIRMED" &&
                              ev.outcomeBand !== "INSUFFICIENT_DATA" && (
                                <button
                                  type="button"
                                  onClick={() => handleSaveManualOrConfirm(ev, "CONFIRM_RESULT")}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-50 text-[#059669] border border-emerald-200"
                                >
                                  Xác nhận chốt
                                </button>
                              )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        /* TAB 2: THIẾT LẬP & PHIÊN BẢN BỘ CHỈ SỐ KPI BAN KT&ĐBCL */
        <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="border-l-4 border-[#003B3A] pl-3">
              <h2 className="text-sm font-bold text-[#003B3A]">
                Thiết lập bộ chỉ số KPI theo từng vị trí – Ban KT&amp;ĐBCL (Năm học 2026–2027)
              </h2>
              <p className="text-xs text-slate-500">
                Mọi điều chỉnh mục tiêu, công thức hoặc tỷ trọng sẽ tạo phiên bản mới để giữ nguyên kết quả các kỳ đã chốt
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {definitions.length < 61 && (
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedOfficialCatalog}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#F0FDFA] text-[#00736E] border border-teal-200 hover:bg-teal-100 disabled:opacity-50"
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? "Đang đồng bộ..." : "Đồng bộ bộ 61 KPI chuẩn 2026–2027"}
                </button>
              )}
              <button
                type="button"
                onClick={openCreateKpi}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#003B3A] text-white"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm chỉ số KPI tùy chỉnh
              </button>
            </div>
          </div>

          {/* Bộ lọc theo Vị trí công việc */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => setDefPositionFilter("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors tabular-nums ${
                defPositionFilter === "ALL"
                  ? "bg-[#003B3A] text-white"
                  : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:border-[#00A19A]"
              }`}
            >
              Tất cả ({definitions.length})
            </button>
            {positions.map((pos) => {
              const count = definitions.filter((d) => d.positionKey === pos.positionKey).length
              const active = defPositionFilter === pos.positionKey
              return (
                <button
                  key={pos.positionKey}
                  type="button"
                  onClick={() => setDefPositionFilter(pos.positionKey)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors tabular-nums ${
                    active
                      ? "bg-[#003B3A] text-white"
                      : "bg-[#F8FAFC] text-slate-700 border border-[#E2E8F0] hover:border-[#00A19A]"
                  }`}
                >
                  {pos.shortLabel} ({count})
                </button>
              )
            })}
          </div>

          {/* Dải thông tin chuẩn vị trí đang chọn */}
          {selectedPositionMeta && selectedPositionWeightTotals && (
            <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
              <div className="space-y-0.5">
                <div className="font-bold text-[#003B3A]">
                  {selectedPositionMeta.positionLabel}{" "}
                  <span className="font-normal text-slate-500">
                    • Nhóm ngạch: {selectedPositionMeta.gradeGroup}
                  </span>
                </div>
                <div className="text-[11px] text-slate-600">
                  Người đánh giá: {selectedPositionMeta.evaluatorNote}
                </div>
              </div>
              {selectedPositionMeta.targetScope === "INDIVIDUAL" ? (
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ["Đợt 1", selectedPositionWeightTotals.dot1],
                      ["Đợt 2", selectedPositionWeightTotals.dot2],
                      ["Đợt Hè", selectedPositionWeightTotals.dotHe],
                    ] as const
                  ).map(([lbl, total]) => (
                    <span
                      key={lbl}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                        Math.abs(total - 100) <= 0.1
                          ? "bg-emerald-50 text-[#059669] border-emerald-200"
                          : "bg-amber-50 text-[#D97706] border-amber-200"
                      }`}
                    >
                      {Math.abs(total - 100) <= 0.1 && <CheckCircle2 className="w-3 h-3" />}
                      {lbl}: {total}%
                    </span>
                  ))}
                </div>
              ) : (
                <div className="text-[11px] text-slate-600">
                  Tổng trọng số hệ thống (BSC):{" "}
                  <strong className="text-[#003B3A]">25%</strong> (13 chỉ số giao cho Ban KT&amp;ĐBCL)
                </div>
              )}
            </div>
          )}

          {/* Bảng danh mục chỉ số KPI */}
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#003B3A] border-b border-[#003B3A]">
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white">
                      Mã &amp; Tên chỉ số KPI
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                      Vị trí áp dụng
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100">
                      Công thức &amp; Chiều
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                      Đợt 1 (01/09–31/01)
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                      Đợt 2 (01/02–31/05)
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-[#5EEAD4] text-center">
                      Đợt Hè (01/06–31/08)
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-teal-100 text-center">
                      Phiên bản
                    </th>
                    <th className="py-3 px-3 text-[11px] font-semibold whitespace-nowrap text-white text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
                  {filteredDefinitions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-4 text-center text-slate-500">
                        Chưa có chỉ số KPI nào được khai báo cho vị trí này. Nhấn &quot;Đồng bộ bộ 61 KPI chuẩn 2026–2027&quot; hoặc thêm chỉ số mới.
                      </td>
                    </tr>
                  ) : (
                    filteredDefinitions.map((def) => {
                      const d1 = formatSlot(def.periodTargets?.dot1, def.unit)
                      const d2 = formatSlot(def.periodTargets?.dot2, def.unit)
                      const dHe = formatSlot(def.periodTargets?.dotHe, def.unit)
                      return (
                        <tr key={def.id} className="hover:bg-[#F8FAFC] transition-colors align-middle">
                          <td className="py-3 px-3 min-w-[260px]">
                            <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                              <span className="shrink-0 px-1.5 py-0.5 rounded bg-[#F0FDFA] text-[#00736E] border border-teal-200 text-[10px] font-semibold">
                                {def.kpiCode}
                              </span>
                              <span>{def.name}</span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{def.purpose}</div>
                            {def.raciNote && (
                              <div className="text-[10px] text-[#00736E] mt-0.5">{def.raciNote}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="inline-flex px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-[#003B3A] border border-slate-200">
                              {def.positionLabel ||
                                (def.targetScope === "INDIVIDUAL"
                                  ? "Cá nhân thành viên"
                                  : "Toàn Ban")}
                            </span>
                            {def.gradeGroup && (
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {def.gradeGroup}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="font-semibold text-slate-700 text-[11px]">
                              {FORMULA_VI[def.formulaType] || def.formulaType}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {DIRECTION_VI[def.direction] || def.direction}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="font-bold text-[#003B3A]">{d1.targetText}</div>
                            {d1.weightText && (
                              <div className="text-[10px] text-slate-500">{d1.weightText}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="font-bold text-[#003B3A]">{d2.targetText}</div>
                            {d2.weightText && (
                              <div className="text-[10px] text-slate-500">{d2.weightText}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="font-bold text-[#003B3A]">{dHe.targetText}</div>
                            {dHe.weightText && (
                              <div className="text-[10px] text-slate-500">{dHe.weightText}</div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 font-semibold">
                              v{def.currentVersion}
                            </span>
                            {def.capScorePercent > 100 && (
                              <div className="text-[10px] text-[#059669] mt-0.5">
                                Trần {def.capScorePercent}%
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openEditKpi(def)}
                              className="px-3 py-1 rounded-lg text-[11px] font-semibold bg-[#F8FAFC] border border-[#E2E8F0] text-[#003B3A] hover:border-[#00A19A]"
                            >
                              Điều chỉnh (v{def.currentVersion + 1})
                            </button>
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

      {/* Modal Minh bạch Công thức, Tử số, Mẫu số & Dữ liệu nguồn */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-lg w-full p-5 space-y-3 text-xs tabular-nums">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h3 className="text-sm font-bold text-[#003B3A]">
                Chi tiết công thức &amp; RACI: {inspectItem.kpiCode} (v{inspectItem.kpiVersion})
              </h3>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-[#F0FDFA] border border-teal-200 p-3.5 space-y-1.5">
              <div>
                <strong>Tên chỉ số:</strong> {inspectItem.kpiName}
              </div>
              <div>
                <strong>Công thức đo &amp; điều kiện tính:</strong> {inspectItem.purpose}
              </div>
              {inspectItem.positionLabel && (
                <div>
                  <strong>Vị trí áp dụng:</strong> {inspectItem.positionLabel}
                  {inspectItem.gradeGroup ? ` (${inspectItem.gradeGroup})` : ""}
                </div>
              )}
              {inspectItem.evaluatorNote && (
                <div>
                  <strong>Người đánh giá:</strong> {inspectItem.evaluatorNote}
                </div>
              )}
              {inspectItem.raciNote && (
                <div>
                  <strong>Căn cứ RACI &amp; nguồn minh chứng:</strong> {inspectItem.raciNote}
                </div>
              )}
              <div>
                <strong>Chiều đánh giá:</strong> {DIRECTION_VI[inspectItem.direction]} • Ngưỡng Đạt:{" "}
                {inspectItem.passThreshold} • Ngưỡng Cảnh báo: {inspectItem.warningThreshold} • Trần điểm:{" "}
                {inspectItem.capScorePercent}%
              </div>
              {inspectItem.manualEvidenceNote && (
                <div>
                  <strong>Minh chứng đã nhập:</strong> {inspectItem.manualEvidenceNote}
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500">
              Quy tắc hệ thống: Không suy diễn chất lượng nhân sự chỉ từ số lượng đầu việc; khi mẫu số bằng 0 hoặc thiếu dữ liệu đối soát, hệ thống hiển thị &quot;Chưa đủ dữ liệu&quot;.
            </p>
          </div>
        </div>
      )}

      {/* Modal Nhập số liệu thủ công cho KPI loại MANUAL */}
      {manualInputItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-md w-full p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-[#F1F5F9]">
              <h3 className="text-sm font-bold text-[#003B3A]">
                Nhập số liệu thực tế: {manualInputItem.kpiCode}
              </h3>
              <button
                type="button"
                onClick={() => setManualInputItem(null)}
                className="p-1 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px] text-slate-600 bg-[#F8FAFC] p-2.5 rounded-xl border border-[#E2E8F0]">
              {manualInputItem.kpiName}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Giá trị thực tế ({manualInputItem.unit}) *
              </label>
              <input
                type="number"
                step="0.01"
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2 tabular-nums"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Nguồn số liệu / Minh chứng đối chiếu *
              </label>
              <textarea
                rows={3}
                value={manualEvidence}
                onChange={(e) => setManualEvidence(e.target.value)}
                placeholder="Ghi rõ biên bản, bảng kiểm RACI, báo cáo SSM hoặc đường dẫn minh chứng..."
                className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setManualInputItem(null)}
                className="px-3.5 py-2 rounded-xl font-semibold border border-[#E2E8F0]"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleSaveManualOrConfirm(manualInputItem, "SAVE_MANUAL_VALUE")}
                className="px-4 py-2 rounded-xl font-semibold bg-[#003B3A] text-white"
              >
                Lưu số liệu nhập tay
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Thiết lập / Cập nhật Phiên bản Chỉ số KPI */}
      {showKpiModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xl max-w-2xl w-full p-5 space-y-4 text-xs my-8">
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
              <h3 className="text-base font-bold text-[#003B3A]">
                {editingKpi
                  ? `Điều chỉnh chỉ số ${editingKpi.kpiCode} (Tạo phiên bản v${editingKpi.currentVersion + 1})`
                  : "Thiết lập chỉ số KPI mới cho Ban KT&ĐBCL"}
              </h3>
              <button
                type="button"
                onClick={() => setShowKpiModal(false)}
                className="p-1 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveKpiDefinition} className="space-y-3 tabular-nums">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mã KPI *</label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingKpi)}
                    value={kpiCode}
                    onChange={(e) => setKpiCode(e.target.value)}
                    placeholder="VD: KPI-KTPT-09"
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Tên chỉ số KPI *</label>
                  <input
                    type="text"
                    required
                    value={kpiName}
                    onChange={(e) => setKpiName(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Công thức đo &amp; Điều kiện tính *
                </label>
                <textarea
                  rows={2}
                  required
                  value={kpiPurpose}
                  onChange={(e) => setKpiPurpose(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Vị trí áp dụng</label>
                  <select
                    value={kpiPositionKey}
                    onChange={(e) => {
                      const val = e.target.value
                      setKpiPositionKey(val)
                      const meta = positions.find((p) => p.positionKey === val)
                      if (meta) {
                        setKpiScope(meta.targetScope)
                        setKpiGradeGroup(meta.gradeGroup)
                        if (!kpiEvaluatorNote) setKpiEvaluatorNote(meta.evaluatorNote)
                      }
                    }}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  >
                    {positions.map((pos) => (
                      <option key={pos.positionKey} value={pos.positionKey}>
                        {pos.positionLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nhóm ngạch</label>
                  <input
                    type="text"
                    value={kpiGradeGroup}
                    onChange={(e) => setKpiGradeGroup(e.target.value)}
                    placeholder="SKL04.3 trở xuống"
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Công thức nguồn</label>
                  <select
                    value={kpiFormula}
                    onChange={(e) => setKpiFormula(e.target.value as WorkHubKpiFormulaType)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  >
                    <option value="MANUAL_METRIC">Đối soát minh chứng / Nhập tay</option>
                    <option value="ON_TIME_TASK_RATE">Tự động • Tỷ lệ CV đúng hạn</option>
                    <option value="ACCEPTED_TASK_RATE">Tự động • Tỷ lệ CV nghiệm thu</option>
                    <option value="ON_TIME_REPORT_RATE">Tự động • Tỷ lệ báo cáo tuần</option>
                    <option value="DELIVERABLE_PASS_RATE">Tự động • Tỷ lệ sản phẩm đạt</option>
                    <option value="CONFIRMED_OUTPUT_COUNT">Tự động • Đếm sản phẩm</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Người đánh giá</label>
                  <input
                    type="text"
                    value={kpiEvaluatorNote}
                    onChange={(e) => setKpiEvaluatorNote(e.target.value)}
                    placeholder="Cấp 1: ... | Cấp 2: Giám đốc Ban KT&ĐBCL"
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Căn cứ RACI &amp; Minh chứng
                  </label>
                  <input
                    type="text"
                    value={kpiRaciNote}
                    onChange={(e) => setKpiRaciNote(e.target.value)}
                    placeholder="RACI 4.1..."
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
              </div>

              {/* Chỉ tiêu & tỷ trọng từng đợt */}
              <div className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2">
                <div className="font-semibold text-[#003B3A]">
                  Chỉ tiêu &amp; Tỷ trọng theo Đợt (để trống nếu không áp dụng —)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Đợt 1 (01/09–31/01)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Chỉ tiêu"
                        value={dot1Target}
                        onChange={(e) => setDot1Target(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Tỷ trọng %"
                        value={dot1Weight}
                        onChange={(e) => setDot1Weight(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Đợt 2 (01/02–31/05)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Chỉ tiêu"
                        value={dot2Target}
                        onChange={(e) => setDot2Target(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Tỷ trọng %"
                        value={dot2Weight}
                        onChange={(e) => setDot2Weight(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-slate-600">
                      Đợt Hè (01/06–31/08)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        step="0.1"
                        placeholder="Chỉ tiêu"
                        value={dotHeTarget}
                        onChange={(e) => setDotHeTarget(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                      <input
                        type="number"
                        step="0.5"
                        placeholder="Tỷ trọng %"
                        value={dotHeWeight}
                        onChange={(e) => setDotHeWeight(e.target.value)}
                        className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Đơn vị đo</label>
                  <input
                    type="text"
                    value={kpiUnit}
                    onChange={(e) => setKpiUnit(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Chiều đánh giá</label>
                  <select
                    value={kpiDirection}
                    onChange={(e) => setKpiDirection(e.target.value as WorkHubKpiDirection)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2"
                  >
                    <option value="HIGHER_IS_BETTER">Tăng</option>
                    <option value="LOWER_IS_BETTER">Giảm</option>
                    <option value="WITHIN_RANGE">Trong khoảng</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mục tiêu chuẩn</label>
                  <input
                    type="number"
                    step="0.1"
                    value={kpiTarget}
                    onChange={(e) => setKpiTarget(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Trần điểm (%)</label>
                  <input
                    type="number"
                    value={kpiCap}
                    onChange={(e) => setKpiCap(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hiệu lực từ</label>
                  <DateInput
                    value={kpiEffectiveFrom}
                    onChange={(e) => setKpiEffectiveFrom(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E8F0] px-2.5 py-2"
                  />
                </div>
              </div>

              {editingKpi && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Lý do điều chỉnh phiên bản công thức / mục tiêu *
                  </label>
                  <input
                    type="text"
                    required
                    value={kpiChangeReason}
                    onChange={(e) => setKpiChangeReason(e.target.value)}
                    placeholder="Ghi rõ căn cứ điều chỉnh..."
                    className="w-full rounded-xl border border-[#E2E8F0] px-3 py-2"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowKpiModal(false)}
                  className="px-4 py-2 rounded-xl font-semibold border border-[#E2E8F0]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl font-semibold bg-[#003B3A] text-white"
                >
                  Lưu cấu hình KPI
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default function WorkHubKpisPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
          Đang tải dữ liệu Chỉ tiêu &amp; đánh giá KPI...
        </div>
      }
    >
      <WorkHubKpisInner />
    </Suspense>
  )
}
