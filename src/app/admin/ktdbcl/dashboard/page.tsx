import { cookies } from "next/headers"
import { prisma } from "@/lib/db"
import { ExamTabs } from "@/components/ExamTabs"
import { getAdminSession } from "@/lib/session"
import { ExamDashboardClient } from "./client"

export const metadata = {
  title: "Dashboard kỳ thi & Thành tích học sinh | Admin Portal",
  description:
    "Tổng quan số liệu kỳ thi, học sinh đạt giải, phân bổ theo cấp thi và cơ cấu giải thưởng theo năm học",
}

export default async function ExamDashboardPage() {
  const session = await getAdminSession()
  const cookieStore = await cookies()
  const selectedYearCookie = cookieStore.get("selectedAcademicYear")?.value

  const academicYears = await prisma.academicYear.findMany({
    orderBy: { startDate: "desc" },
    select: { id: true, name: true, status: true },
  })

  const activeYear = academicYears.find((y) => y.status === "ACTIVE")
  const initialYearId =
    selectedYearCookie && academicYears.some((y) => y.id === selectedYearCookie)
      ? selectedYearCookie
      : activeYear?.id || academicYears[0]?.id || ""

  const pendingRequestsCount = await prisma.studentAchievementRequest.count({
    where: {
      status: "PENDING",
      ...(initialYearId ? { academicYearId: initialYearId } : {}),
    },
  })

  const initialCampusId =
    !session.isFullAccess && session.allowedCampusIds?.length === 1
      ? session.allowedCampusIds[0]
      : "ALL"

  return (
    <div className="w-full max-w-[1600px] mx-auto">
      <ExamTabs
        activeTab="dashboard"
        pendingRequestsCount={pendingRequestsCount}
        academicYears={academicYears}
        initialYearId={initialYearId}
      />

      <ExamDashboardClient
        initialYearId={initialYearId}
        initialCampusId={initialCampusId}
        academicYears={academicYears}
      />
    </div>
  )
}
