import { Suspense } from "react"
import { redirect } from "next/navigation"
import Link from "next/link"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { TeacherPortfolioView } from "@/components/teacher-portfolio/TeacherPortfolioView"

export const metadata = { title: "Hồ sơ năng lực của tôi | Sky-Line SSM" }
export const dynamic = "force-dynamic"

export default async function TeacherSelfPortfolioPage() {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }

  const user = session.user as any
  const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
    email: user.email,
    name: user.name,
  })

  if (!scope.actorTeacherId) {
    return (
      <div className="bg-amber-50 border border-amber-200 text-amber-900 p-6 rounded-2xl max-w-xl mx-auto mt-16 text-center space-y-3">
        <h2 className="font-bold text-base">Chưa liên kết hồ sơ giáo viên</h2>
        <p className="text-xs">
          Tài khoản hiện tại chưa được gắn với bản ghi giáo viên. Nếu bạn là cán bộ quản lý, vui lòng tra cứu tại Danh sách Hồ sơ giáo viên.
        </p>
        {scope.canViewList && (
          <Link
            href="/admin/ho-so-giao-vien"
            className="inline-flex px-4 py-2 rounded-xl bg-[#003B3A] text-white text-xs font-semibold"
          >
            Mở danh sách Hồ sơ năng lực Giáo viên
          </Link>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {scope.canViewList && (
        <div className="max-w-[1440px] mx-auto flex justify-end">
          <Link
            href="/admin/ho-so-giao-vien"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] hover:bg-[#CCFBF1]/60 text-xs font-semibold transition-colors"
          >
            Xem danh sách Hồ sơ năng lực Giáo viên thuộc phạm vi quản lý →
          </Link>
        </div>
      )}
      <Suspense fallback={<div className="p-6 text-xs text-slate-500">Đang tải hồ sơ năng lực...</div>}>
        <TeacherPortfolioView
          teacherId={scope.actorTeacherId}
          backHref="/admin/ho-so-giao-vien"
          printBasePath="/teacher/ho-so-giao-vien"
          hideBackButton={!scope.canViewList}
        />
      </Suspense>
    </div>
  )
}
