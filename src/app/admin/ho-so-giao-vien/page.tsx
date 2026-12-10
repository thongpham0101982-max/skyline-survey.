import { Suspense } from "react"
import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { getDefaultAcademicYear } from "@/lib/academicYear"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { TeacherDirectoryView } from "@/components/teacher-portfolio/TeacherDirectoryView"

export const metadata = { title: "Hồ sơ năng lực Giáo viên | Sky-Line SSM" }
export const dynamic = "force-dynamic"

export default async function AdminTeacherPortfolioListPage() {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }

  const user = session.user as any
  const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
    email: user.email,
    name: user.name,
  })

  if (scope.roleTier === "UNAUTHORIZED") {
    return (
      <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-2xl max-w-xl mx-auto mt-16 text-center">
        <h2 className="font-bold text-base mb-1">Quyền truy cập hạn chế</h2>
        <p className="text-xs">Tài khoản của bạn không có quyền truy cập Hồ sơ giáo viên.</p>
      </div>
    )
  }

  // Pure teacher (non-manager) goes straight to their own portfolio
  if (scope.roleTier === "TEACHER_SELF" && scope.actorTeacherId) {
    redirect(`/teacher/ho-so-giao-vien`)
  }

  const activeYear = await getDefaultAcademicYear(prisma as any)

  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Đang tải danh sách hồ sơ giáo viên...</div>}>
      <TeacherDirectoryView initialYearId={activeYear?.id || ""} basePath="/admin/ho-so-giao-vien" />
    </Suspense>
  )
}
