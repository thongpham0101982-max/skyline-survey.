import React, { Suspense } from "react"
import { TeacherAchievementsWorkspace } from "@/components/teacher-achievements/TeacherAchievementsWorkspace"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Kết quả & Thành tích của tôi | SSM Sky-Line",
  description:
    "Khai báo, gửi xác nhận và theo dõi kết quả, thành tích giáo viên trên Sky-Line SSM.",
}

export default async function TeacherAchievementsPage(props: {
  searchParams: Promise<{ detailId?: string }>
}) {
  const sp = await props.searchParams
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Đang tải...</div>}>
      <TeacherAchievementsWorkspace
        profileBasePath="/teacher/ho-so-giao-vien"
        initialDetailId={sp?.detailId || null}
      />
    </Suspense>
  )
}
