import React, { Suspense } from "react"
import { TeacherAchievementsWorkspace } from "@/components/teacher-achievements/TeacherAchievementsWorkspace"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Quản lý kết quả, thành tích giáo viên | SSM Sky-Line",
  description:
    "Quản lý thành tích Sở, ngành, thành tích hệ thống Sky-Line và kết quả bồi dưỡng học sinh liên kết từ Kỳ thi & Thành tích học sinh.",
}

export default async function AdminTeacherAchievementsPage(props: {
  searchParams: Promise<{ detailId?: string }>
}) {
  const sp = await props.searchParams
  return (
    <Suspense fallback={<div className="p-8 text-xs text-slate-500">Đang tải...</div>}>
      <TeacherAchievementsWorkspace
        profileBasePath="/admin/ho-so-giao-vien"
        initialDetailId={sp?.detailId || null}
      />
    </Suspense>
  )
}
