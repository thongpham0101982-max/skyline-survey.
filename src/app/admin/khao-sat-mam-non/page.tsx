import { auth } from "@/lib/auth"
import { redirect } from "next/navigation"

export const dynamic = "force-dynamic"

export default async function KhaoSatMamNonPage(props: {
  searchParams?: Promise<{ studentId?: string }> | { studentId?: string }
}) {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }
  const params = props.searchParams ? await props.searchParams : {}
  const qs = new URLSearchParams({ tab: "preschool" })
  if (params?.studentId) {
    qs.set("studentId", params.studentId)
  }
  redirect(`/admin/student-info?${qs.toString()}`)
}
