import { redirect } from "next/navigation"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { getTeacherPortfolioDetail, PortfolioAccessError } from "@/lib/teacher-portfolio/detailService"
import { TeacherPortfolioPrintView } from "@/components/teacher-portfolio/TeacherPortfolioPrintView"

export const metadata = { title: "In / Xuất PDF Hồ sơ năng lực Giáo viên | Sky-Line SSM" }
export const dynamic = "force-dynamic"

export default async function AdminTeacherPortfolioPrintPage(props: {
  params: Promise<{ teacherId: string }>
  searchParams: Promise<{ yearId?: string; semester?: string }>
}) {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }
  const { teacherId } = await props.params
  const sp = await props.searchParams
  const user = session.user as any

  const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
    email: user.email,
    name: user.name,
  })

  if (!scope.canExportPdf) {
    return (
      <div className="p-8 text-center text-sm text-rose-700">
        Tài khoản không có quyền xuất PDF Hồ sơ giáo viên.
      </div>
    )
  }

  try {
    const data = await getTeacherPortfolioDetail({
      teacherId,
      academicYearId: sp.yearId,
      semester: sp.semester,
      scope,
    })
    return <TeacherPortfolioPrintView data={data} />
  } catch (err: any) {
    const msg = err instanceof PortfolioAccessError ? err.message : "Không thể xuất hồ sơ giáo viên."
    return <div className="p-8 text-center text-sm text-rose-700">{msg}</div>
  }
}
