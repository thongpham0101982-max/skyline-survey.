"use client"

import { Suspense, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  ExternalLink,
  Settings,
  UserCheck,
  Users2,
} from "lucide-react"
import { resolveReadableEntranceSteps } from "@/lib/entrance-progress/permissions"

export type EntranceWorkflowStepKey =
  | "list"
  | "handover"
  | "assign"
  | "results"
  | "approval"
  | "reports"
  | "config"

const WORKFLOW_STEPS: Array<{
  key: "list" | "handover" | "assign" | "approval" | "reports"
  stepNum: string
  label: string
  hint: string
  baseHref: string
  levelParamKey?: "tab" | "level"
  k12Value?: string
  preschoolValue?: string
  icon: any
}> = [
  {
    key: "list",
    stepNum: "B1",
    label: "Đợt & Danh sách HS",
    hint: "Tạo kỳ/đợt, tiếp nhận hồ sơ & bàn giao nhanh",
    baseHref: "/admin/student-info",
    levelParamKey: "tab",
    k12Value: "general",
    preschoolValue: "preschool",
    icon: Users2,
  },
  {
    key: "handover",
    stepNum: "B2",
    label: "Điều hành & Tiến độ",
    hint: "Giám sát tiến độ 7 công đoạn, hồ sơ tồn đọng & lịch sử xác nhận",
    baseHref: "/admin/dieu-hanh-khao-sat",
    icon: Activity,
  },
  {
    key: "assign",
    stepNum: "B3",
    label: "Phân công GV",
    hint: "Gán giáo viên theo môn, khối, nhóm tuổi & Tâm lý",
    baseHref: "/admin/phan-cong-khao-sat",
    levelParamKey: "tab",
    k12Value: "k12",
    preschoolValue: "preschool",
    icon: UserCheck,
  },
  {
    key: "approval",
    stepNum: "B4",
    label: "Xét duyệt & Kết quả",
    hint: "Thẩm định kết quả, gửi Email, khảo sát lại & nhập học",
    baseHref: "/admin/xet-duyet-ket-qua",
    levelParamKey: "tab",
    k12Value: "k12",
    preschoolValue: "preschool",
    icon: CheckCircle2,
  },
  {
    key: "reports",
    stepNum: "B5",
    label: "Báo cáo & Văn bản",
    hint: "Xuất thư chúc mừng, thống kê đợt & báo cáo tháng GĐCS",
    baseHref: "/admin/input-assessments/reports",
    levelParamKey: "level",
    k12Value: "high",
    preschoolValue: "preschool",
    icon: BarChart3,
  },
]

function EntranceWorkflowStepperInner({
  activeStep,
  className = "",
  currentLevel,
}: {
  activeStep: EntranceWorkflowStepKey
  className?: string
  currentLevel?: "k12" | "preschool"
}) {
  const searchParams = useSearchParams()
  const [permState, setPermState] = useState<{
    loaded: boolean
    list: boolean
    handover: boolean
    assign: boolean
    approval: boolean
    reports: boolean
    config: boolean
    canAccessK12: boolean
    canAccessPreschool: boolean
  }>({
    loaded: false,
    list: true,
    handover: true,
    assign: true,
    approval: true,
    reports: true,
    config: true,
    canAccessK12: true,
    canAccessPreschool: true,
  })

  useEffect(() => {
    try {
      const cachedRaw = sessionStorage.getItem("sqms_entrance_stepper_perms_v2")
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw)
        if (cached && Date.now() - Number(cached.ts || 0) < 120_000 && cached.data) {
          setPermState({ loaded: true, ...cached.data })
          return
        }
      }
    } catch {}

    fetch("/api/user-permissions")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return
        const resolved = resolveReadableEntranceSteps(data.role, data.readableModules || [])
        setPermState({ loaded: true, ...resolved })
        try {
          sessionStorage.setItem(
            "sqms_entrance_stepper_perms_v2",
            JSON.stringify({ ts: Date.now(), data: resolved })
          )
        } catch {}
      })
      .catch(() => {})
  }, [])

  const detectedLevel = useMemo<"k12" | "preschool">(() => {
    if (currentLevel) return currentLevel
    const tabParam = (searchParams?.get("tab") || "").toLowerCase()
    const levelParam = (searchParams?.get("level") || "").toLowerCase()
    if (
      tabParam === "preschool" ||
      tabParam === "mam-non" ||
      levelParam === "preschool" ||
      levelParam === "mam-non"
    ) {
      return "preschool"
    }
    if (!permState.canAccessK12 && permState.canAccessPreschool) {
      return "preschool"
    }
    return "k12"
  }, [currentLevel, searchParams, permState.canAccessK12, permState.canAccessPreschool])

  const normalizedActiveStep = activeStep === "results" ? "approval" : activeStep

  const visibleSteps = useMemo(() => {
    if (!permState.loaded) return WORKFLOW_STEPS
    return WORKFLOW_STEPS.filter((step) => permState[step.key])
  }, [permState])

  const activeIdx = visibleSteps.findIndex((s) => s.key === normalizedActiveStep)

  const buildStepHref = (step: (typeof WORKFLOW_STEPS)[number]) => {
    if (!step.levelParamKey) return step.baseHref
    const val = detectedLevel === "preschool" ? step.preschoolValue : step.k12Value
    return val ? `${step.baseHref}?${step.levelParamKey}=${val}` : step.baseHref
  }

  const configHref =
    detectedLevel === "preschool"
      ? "/admin/cau-hinh-khao-sat?tab=preschool"
      : "/admin/cau-hinh-khao-sat?tab=k12"

  const teacherHref =
    detectedLevel === "preschool"
      ? "/teacher/input-assessments?type=preschool"
      : "/teacher/input-assessments?type=general"

  return (
    <div
      className={`rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-2xs no-print ${className}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 border-l-4 border-[#003B3A] pl-2.5 pr-1 py-0.5 mr-1">
          <ClipboardList className="h-3.5 w-3.5 text-[#008B85]" />
          <span className="text-[11px] font-bold text-[#003B3A] whitespace-nowrap">
            Khảo sát định hướng
          </span>
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold whitespace-nowrap border ${
              detectedLevel === "preschool"
                ? "bg-[#D97706] text-white border-[#D97706]"
                : "bg-[#003B3A] text-white border-[#003B3A]"
            }`}
          >
            {detectedLevel === "preschool" ? "Mầm non" : "Phổ thông K-12"}
          </span>
        </div>

        <nav
          aria-label="Quy trình Khảo sát định hướng"
          className="flex flex-1 flex-wrap items-center gap-1.5"
        >
          {visibleSteps.map((step, idx) => {
            const Icon = step.icon
            const isActive = step.key === normalizedActiveStep
            const isPast = activeIdx >= 0 && idx < activeIdx
            return (
              <Link
                key={step.key}
                href={buildStepHref(step)}
                title={step.hint}
                className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? "bg-[#003B3A] text-white shadow-2xs"
                    : isPast
                      ? "bg-[#F0FDFA] text-[#00736E] border border-[#99F6E4]/80 hover:bg-[#CCFBF1]"
                      : "bg-[#F8FAFC] text-slate-600 border border-[#E2E8F0] hover:border-[#00A19A] hover:text-[#003B3A]"
                }`}
              >
                <span
                  className={`inline-flex h-4 min-w-5 items-center justify-center rounded-md px-1 text-[10px] font-bold tabular-nums ${
                    isActive
                      ? "bg-[#00A19A] text-white"
                      : isPast
                        ? "bg-[#CCFBF1] text-[#003B3A]"
                        : "bg-white text-slate-500 border border-slate-200"
                  }`}
                >
                  {step.stepNum}
                </span>
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? "text-[#5EEAD4]" : isPast ? "text-[#008B85]" : "text-slate-400"
                  }`}
                />
                <span>{step.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="flex items-center gap-1.5 ml-auto">
          <Link
            href={teacherHref}
            title="Mở Cổng Giáo viên để kiểm tra phân công và mẫu phiếu khảo sát"
            className="inline-flex items-center gap-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#00A19A] hover:bg-[#F0FDFA] hover:text-[#003B3A] transition-colors whitespace-nowrap"
          >
            <ExternalLink className="h-3 w-3 text-[#008B85]" />
            <span>Cổng GV</span>
          </Link>
          {(!permState.loaded || permState.config) && (
            <Link
              href={configHref}
              title="Cấu hình biểu mẫu, tiêu chí & file điểm KSĐV"
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                normalizedActiveStep === "config"
                  ? "bg-[#003B3A] text-white"
                  : "border border-[#E2E8F0] bg-[#F8FAFC] text-slate-600 hover:border-[#00A19A] hover:text-[#003B3A]"
              }`}
            >
              <Settings
                className={`h-3 w-3 ${
                  normalizedActiveStep === "config" ? "text-[#5EEAD4]" : "text-slate-400"
                }`}
              />
              <span>Cấu hình</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  )
}

export function EntranceWorkflowStepper(props: {
  activeStep: EntranceWorkflowStepKey
  className?: string
  currentLevel?: "k12" | "preschool"
}) {
  return (
    <Suspense
      fallback={
        <div className="h-11 rounded-2xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 shadow-2xs no-print" />
      }
    >
      <EntranceWorkflowStepperInner {...props} />
    </Suspense>
  )
}
