import { NextRequest, NextResponse } from "next/server"
import * as XLSX from "xlsx"
import { auth } from "@/lib/auth"
import { resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { getTeacherDirectory } from "@/lib/teacher-portfolio/directoryService"

export const dynamic = "force-dynamic"

export async function GET(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const user = session.user as any
    const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
      email: user.email,
      name: user.name,
    })

    if (!scope.canExportExcel) {
      return NextResponse.json(
        { error: "Tài khoản không có quyền xuất báo cáo Excel tổng hợp giáo viên." },
        { status: 403 }
      )
    }

    const sp = request.nextUrl.searchParams
    const data = await getTeacherDirectory(
      {
        academicYearId: sp.get("yearId") || sp.get("academicYearId"),
        campusId: sp.get("campusId"),
        level: sp.get("level"),
        departmentId: sp.get("departmentId"),
        semester: sp.get("semester"),
        role: sp.get("role"),
        subjectId: sp.get("subjectId"),
        search: sp.get("search"),
      },
      scope
    )

    const exportDate = new Date().toLocaleString("vi-VN")
    const semLabel =
      data.appliedFilters.semester === "HK1"
        ? "Học kỳ I"
        : data.appliedFilters.semester === "HK2"
          ? "Học kỳ II"
          : "Cả năm học"

    const metaRows = [
      ["HỆ THỐNG GIÁO DỤC SKY-LINE — BÁO CÁO TỔNG HỢP HỒ SƠ NĂNG LỰC GIÁO VIÊN"],
      [`Năm học: ${data.appliedFilters.academicYearName}`, `Kỳ áp dụng: ${semLabel}`, `Ngày xuất: ${exportDate}`],
      [`Phạm vi quyền: ${data.scope.roleDisplayLabel}`, `Tổng số GV duy nhất: ${data.summary.totalUniqueTeachers}`],
      [],
      [
        "STT",
        "Mã GV",
        "Họ và tên",
        "Trạng thái",
        "Cơ sở",
        "Tổ chuyên môn",
        "Vai trò trong kỳ",
        "Lớp chủ nhiệm",
        "Môn & lớp giảng dạy",
        "Số tiết/tuần",
        "Công việc (HT/Tổng)",
        "Việc quá hạn",
        "Chỉ tiêu KPI (Đạt/Có KQ)",
        "Dự giờ đã duyệt / Kế hoạch",
      ],
    ]

    const dataRows = data.items.map((item, idx) => [
      idx + 1,
      item.teacherCode,
      item.teacherName,
      item.isInactiveOrTransferred ? "Nghỉ / Chuyển" : "Đang công tác",
      item.campusesInYear.map((c) => c.code || c.name).join(", ") || item.campusName,
      item.departments.map((d) => d.name).join(", ") || item.primaryDepartmentName,
      item.rolesInYear.join(", "),
      item.homeroomClasses.map((h) => h.className).join(", ") || "—",
      item.teachingSummaryText,
      item.weeklyPeriodsAssigned !== null ? item.weeklyPeriodsAssigned : "—",
      `${item.tasksCompleted}/${item.tasksTotal}`,
      item.tasksOverdue,
      item.kpisEvaluated > 0 ? `${item.kpisPassed}/${item.kpisEvaluated}` : item.kpisTotal > 0 ? `0/0 (${item.kpisUnmeasured} chưa có KQ)` : "Chưa giao",
      item.observationsPlanned !== null
        ? `${item.observationsApproved}/${item.observationsPlanned} (${item.observationsUnit || "năm"})`
        : `${item.observationsApproved}`,
    ])

    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet([...metaRows, ...dataRows])
    ws["!cols"] = [
      { wch: 6 },
      { wch: 12 },
      { wch: 24 },
      { wch: 14 },
      { wch: 14 },
      { wch: 24 },
      { wch: 18 },
      { wch: 16 },
      { wch: 28 },
      { wch: 12 },
      { wch: 16 },
      { wch: 12 },
      { wch: 20 },
      { wch: 20 },
    ]
    XLSX.utils.book_append_sheet(wb, ws, "HoSoGiaoVien")

    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" })
    const fileName = `HoSoGiaoVien_${data.appliedFilters.academicYearName.replace(/[^a-zA-Z0-9_-]/g, "_")}_${data.appliedFilters.semester}.xlsx`

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${fileName}"`,
      },
    })
  } catch (error: any) {
    console.error("[GET /api/teacher-portfolio/export-excel] Error:", error)
    return NextResponse.json(
      { error: error?.message || "Lỗi xuất file Excel." },
      { status: 500 }
    )
  }
}
