import React from "react"
import { DepartmentQualityClient } from "@/components/department-quality/DepartmentQualityClient"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Chất lượng tổ bộ môn phụ trách · Thống kê chất lượng điểm kiểm tra theo GV | SSM Sky-Line",
  description:
    "Phân tích phổ điểm kiểm tra định kỳ toàn tổ chuyên môn, đối chiếu giáo viên với toàn tổ, theo dõi tỷ lệ học sinh tiến bộ so với KSĐN và độ lệch chuẩn.",
}

export default async function DepartmentQualityPage(props: {
  searchParams: Promise<{
    academicYearId?: string
    departmentId?: string
    campusId?: string
    level?: string
    subjectId?: string
    grade?: string
    evaluationPeriod?: string
    teacherId?: string
    classId?: string
  }>
}) {
  const sp = await props.searchParams
  return (
    <DepartmentQualityClient
      initialFilters={{
        academicYearId: sp?.academicYearId,
        departmentId: sp?.departmentId,
        campusId: sp?.campusId,
        level: sp?.level,
        subjectId: sp?.subjectId,
        grade: sp?.grade,
        evaluationPeriod: sp?.evaluationPeriod,
        teacherId: sp?.teacherId,
        classId: sp?.classId,
      }}
    />
  )
}
