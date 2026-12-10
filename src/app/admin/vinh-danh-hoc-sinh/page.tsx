import { Suspense } from "react"
import { StudentHonorsClient } from "./client"

export const dynamic = "force-dynamic"

export default function StudentHonorsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-6 text-sm text-slate-500">
          Đang khởi tạo phân hệ Vinh danh học sinh...
        </div>
      }
    >
      <StudentHonorsClient />
    </Suspense>
  )
}
