import React from "react"
import { BelowStandardKpiClient } from "@/components/below-standard-kpi/BelowStandardKpiClient"

export const metadata = {
  title: "Thống kê HS dưới chuẩn & KPI Tiến bộ | Phân tích tổng hợp · SSM Sky-Line",
  description:
    "Thống kê học sinh có môn học dưới chuẩn theo 5 kỳ và đo lường KPI tỷ lệ học sinh tiến bộ vượt chuẩn qua 4 đợt đối sánh cho 3 môn Toán, Tiếng Việt/Ngữ văn, Tiếng Anh.",
}

export default function BelowStandardProgressKpiPage() {
  return <BelowStandardKpiClient />
}
