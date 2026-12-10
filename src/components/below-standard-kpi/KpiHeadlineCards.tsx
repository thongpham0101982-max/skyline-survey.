"use client"

import React from "react"
import { ArrowUpRight, BookOpen, Calculator, Languages, Users } from "lucide-react"
import {
  CORE_SUBJECTS,
  CoreSubjectKey,
  HierarchyNodeRow,
  KPI_PERIOD_MAP,
  KPI_WAVE_MAP,
  KpiPeriodCode,
  KpiWaveCode,
  LevelFilterCode,
} from "@/lib/below-standard-kpi/types"

interface KpiHeadlineCardsProps {
  systemNode: HierarchyNodeRow
  selectedPeriod: KpiPeriodCode
  selectedWave: KpiWaveCode
  level: LevelFilterCode
  kpiTarget: number
  onOpenDrilldown: (params: {
    subjectKey: CoreSubjectKey | "ALL"
    mode: "BELOW_PERIOD" | "WAVE_COHORT" | "WAVE_IMPROVED" | "WAVE_STILL_BELOW"
    title: string
  }) => void
}

function getLitLabel(level: LevelFilterCode): string {
  if (level === "TIEU_HOC") return "Tiếng Việt"
  if (level === "THCS" || level === "THPT") return "Ngữ văn"
  return "Tiếng Việt / Ngữ văn"
}

function getKpiStatusBadge(rate: number | null, target: number) {
  if (rate === null) {
    return {
      label: "Chưa có mẫu",
      className: "bg-slate-100 text-slate-600 border-slate-200",
      barColor: "bg-slate-300",
    }
  }
  if (rate >= target) {
    return {
      label: `Đạt chỉ tiêu (≥ ${target}%)`,
      className: "bg-emerald-50 text-[#059669] border-emerald-200",
      barColor: "bg-[#059669]",
    }
  }
  if (rate >= Math.max(40, target - 20)) {
    return {
      label: "Cần chú ý",
      className: "bg-amber-50 text-[#D97706] border-amber-200",
      barColor: "bg-[#D97706]",
    }
  }
  return {
    label: "Chưa đạt chỉ tiêu",
    className: "bg-rose-50 text-[#E11D48] border-rose-200",
    barColor: "bg-[#E11D48]",
  }
}

const SUBJECT_ICONS: Record<CoreSubjectKey, React.ComponentType<{ className?: string }>> = {
  MATH: Calculator,
  LIT: BookOpen,
  ENG: Languages,
}

export function KpiHeadlineCards({
  systemNode,
  selectedPeriod,
  selectedWave,
  level,
  kpiTarget,
  onOpenDrilldown,
}: KpiHeadlineCardsProps) {
  const periodMeta = KPI_PERIOD_MAP[selectedPeriod]
  const waveMeta = KPI_WAVE_MAP[selectedWave]

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 tabular-nums">
      {CORE_SUBJECTS.map((sub) => {
        const Icon = SUBJECT_ICONS[sub.key]
        const subjectLabel = sub.key === "LIT" ? getLitLabel(level) : sub.label
        const pm = systemNode.periodMetrics[sub.key]
        const wp = systemNode.waveProgress[sub.key]
        const status = getKpiStatusBadge(wp.progressRate, kpiTarget)
        const progressWidth = wp.progressRate !== null ? Math.min(100, Math.max(0, wp.progressRate)) : 0

        return (
          <div
            key={sub.key}
            className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-5 flex flex-col justify-between hover:border-[#00A19A]/60 transition-colors"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor:
                      sub.key === "MATH"
                        ? "#E6F4F3"
                        : sub.key === "LIT"
                          ? "#ECFDF5"
                          : "#FFFBEB",
                    color: sub.color,
                  }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#003B3A] leading-tight">
                    Môn {subjectLabel}
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Chỉ tiêu KPI tách riêng
                  </p>
                </div>
              </div>
              <span
                className={`text-[11px] font-medium px-2 py-0.5 rounded-full border whitespace-nowrap ${status.className}`}
              >
                {status.label}
              </span>
            </div>

            {/* Section 1: Dưới chuẩn tại kỳ đang chọn */}
            <div className="py-3.5 border-b border-[#F1F5F9]">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>HS dưới chuẩn ({periodMeta.shortLabel})</span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenDrilldown({
                      subjectKey: sub.key,
                      mode: "BELOW_PERIOD",
                      title: `HS dưới chuẩn môn ${subjectLabel} — ${periodMeta.label}`,
                    })
                  }
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#008B85] hover:text-[#003B3A] transition-colors cursor-pointer"
                >
                  Chi tiết
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold text-[#E11D48]">
                    {pm.belowCount.toLocaleString("vi-VN")}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {pm.testedCount.toLocaleString("vi-VN")} HS
                  </span>
                </div>
                <span className="text-sm font-semibold text-slate-700">
                  {pm.belowRate !== null ? `${pm.belowRate.toFixed(1)}%` : "—"}
                </span>
              </div>
            </div>

            {/* Section 2: KPI Tiến bộ theo Đợt đối sánh */}
            <div className="pt-3.5">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Tiến bộ {waveMeta.shortLabel}</span>
                <button
                  type="button"
                  onClick={() =>
                    onOpenDrilldown({
                      subjectKey: sub.key,
                      mode: "WAVE_COHORT",
                      title: `Theo dõi tiến bộ môn ${subjectLabel} — ${waveMeta.label}`,
                    })
                  }
                  className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#008B85] hover:text-[#003B3A] transition-colors cursor-pointer"
                >
                  DS Cohort
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-bold text-[#003B3A]">
                  {wp.progressRate !== null ? `${wp.progressRate.toFixed(1)}%` : "—"}
                </span>
                <span className="text-xs font-medium text-slate-600">
                  Vượt chuẩn:{" "}
                  <strong className="text-[#059669]">{wp.improvedCount}</strong> / {wp.cohortCount} HS
                </span>
              </div>

              {/* Progress Bar */}
              <div className="mt-2 h-2 w-full rounded-full bg-slate-100 overflow-hidden relative">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${status.barColor}`}
                  style={{ width: `${progressWidth}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#003B3A]/70"
                  style={{ left: `${kpiTarget}%` }}
                  title={`Mục tiêu KPI: ${kpiTarget}%`}
                />
              </div>

              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>Chưa vượt chuẩn: {wp.stillBelowCount} HS</span>
                {wp.missingTargetCount > 0 ? (
                  <span className="text-amber-600">
                    Thiếu điểm {waveMeta.targetPeriod}: {wp.missingTargetCount}
                  </span>
                ) : (
                  <span>Mục tiêu: ≥ {kpiTarget}%</span>
                )}
              </div>
            </div>
          </div>
        )
      })}

      {/* Card 4: Tổng hợp HS duy nhất & KPI chung 3 môn */}
      <div className="bg-[#003B3A] text-white rounded-2xl border border-[#003B3A] shadow-xs p-5 flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/15">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <Users className="w-4 h-4 text-[#5EEAD4]" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">
                Tổng hợp 3 môn cốt lõi
              </h3>
              <p className="text-[11px] text-teal-100/80 mt-0.5">
                Phạm vi: {systemNode.activeStudentCount.toLocaleString("vi-VN")} HS K-12
              </p>
            </div>
          </div>
        </div>

        <div className="py-3.5 border-b border-white/15">
          <div className="flex items-center justify-between text-xs text-teal-100/80">
            <span>HS dưới chuẩn ≥ 1 môn ({periodMeta.shortLabel})</span>
            <button
              type="button"
              onClick={() =>
                onOpenDrilldown({
                  subjectKey: "ALL",
                  mode: "BELOW_PERIOD",
                  title: `Tất cả HS dưới chuẩn (3 môn cốt lõi) — ${periodMeta.label}`,
                })
              }
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#5EEAD4] hover:text-white transition-colors cursor-pointer"
            >
              Xem tất cả
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-white">
              {systemNode.distinctBelow.belowAnyCount.toLocaleString("vi-VN")} HS
            </span>
            <span className="text-sm font-semibold text-[#5EEAD4]">
              {systemNode.distinctBelow.belowAnyRate !== null
                ? `${systemNode.distinctBelow.belowAnyRate.toFixed(1)}%`
                : "—"}
            </span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <div className="text-[10px] text-teal-100/80">1 môn</div>
              <div className="text-xs font-bold text-white">
                {systemNode.distinctBelow.below1SubjectCount}
              </div>
            </div>
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <div className="text-[10px] text-teal-100/80">2 môn</div>
              <div className="text-xs font-bold text-amber-300">
                {systemNode.distinctBelow.below2SubjectsCount}
              </div>
            </div>
            <div className="rounded-lg bg-white/10 px-2 py-1.5">
              <div className="text-[10px] text-teal-100/80">Cả 3 môn</div>
              <div className="text-xs font-bold text-rose-300">
                {systemNode.distinctBelow.below3SubjectsCount}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-3.5">
          <div className="flex items-center justify-between text-xs text-teal-100/80">
            <span>KPI tiến bộ chung ({waveMeta.shortLabel})</span>
            <button
              type="button"
              onClick={() =>
                onOpenDrilldown({
                  subjectKey: "ALL",
                  mode: "WAVE_IMPROVED",
                  title: `HS đã vượt chuẩn (3 môn cốt lõi) — ${waveMeta.label}`,
                })
              }
              className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#5EEAD4] hover:text-white transition-colors cursor-pointer"
            >
              DS tiến bộ
              <ArrowUpRight className="w-3 h-3" />
            </button>
          </div>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold text-[#5EEAD4]">
              {systemNode.overallProgress.progressRate !== null
                ? `${systemNode.overallProgress.progressRate.toFixed(1)}%`
                : "—"}
            </span>
            <span className="text-xs text-teal-100">
              {systemNode.overallProgress.improvedEntriesCount} /{" "}
              {systemNode.overallProgress.cohortEntriesCount} lượt vượt chuẩn
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
