import { Suspense } from "react"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { TeacherPortfolioView } from "@/components/teacher-portfolio/TeacherPortfolioView"

export const metadata = { title: "Chi tiết Hồ sơ năng lực Giáo viên | Sky-Line SSM" }
export const dynamic = "force-dynamic"

export default async function AdminTeacherPortfolioDetailPage(props: {
  params: Promise<{ teacherId: string }>
}) {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }
  const { teacherId } = await props.params

  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Đang tải hồ sơ năng lực giáo viên...</div>}>
      <TeacherPortfolioView
        teacherId={teacherId}
        backHref="/admin/ho-so-giao-vien"
        printBasePath="/admin/ho-so-giao-vien"
      />
    </Suspense>
  )
}
