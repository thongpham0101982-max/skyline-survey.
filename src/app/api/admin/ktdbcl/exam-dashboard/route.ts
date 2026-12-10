import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { getAdminSession, AdminSession } from "@/lib/session"
import {
  aggregateExamDashboard,
  buildExamDashboardCsv,
  buildExamDetailData,
  DashboardAchievementInput,
  DashboardExamInput,
  DashboardSupplementalRequestInput,
  SCOPE_LABELS,
  ScopeKey,
} from "@/lib/ktdbcl/exam-dashboard-engine"

async function verifyDashboardAccess(): Promise<{
  session: AdminSession
  canViewStudentList: boolean
} | null> {
  const session = await getAdminSession()
  if (!session.userId) return null

  const canViewStudentList = Boolean(
    session.isFullAccess ||
      session.isSuperAdmin ||
      session.isHeadOfAcademic ||
      session.isGDCS ||
      session.isTBP ||
      session.isTTCM
  )

  if (canViewStudentList) {
    return { session, canViewStudentList }
  }

  try {
    const pAny = prisma as any
    if (pAny?.permission) {
      const perms = await pAny.permission.findMany({
        where: {
          roleCode: session.role,
          module: {
            in: [
              "KTDBCL_EXAM_DASHBOARD",
              "KTDBCL_EXAM_LIST",
              "KTDBCL_EXAMS",
              "KTDBCL_EXAM_RESULTS",
              "KTDBCL_EXAM_STUDENTS",
              "KTDBCL",
              "ADMIN",
            ],
          },
        },
      })
      const hasRead = perms.some((p: any) => p.canRead || p.canUpdate || p.canCreate)
      if (hasRead) {
        const canSeeStudents = perms.some(
          (p: any) =>
            p.module === "KTDBCL_EXAM_STUDENTS" ||
            p.module === "KTDBCL_EXAM_RESULTS" ||
            p.module === "KTDBCL" ||
            p.module === "ADMIN"
        )
        return { session, canViewStudentList: canSeeStudents }
      }
    }
  } catch (e) {
    console.error("Error checking dashboard permissions:", e)
  }

  return null
}

async function loadScopedData(academicYearId: string) {
  const [
    examsRaw,
    achievementsRaw,
    approvedRequestsRaw,
    achievementLevelsRaw,
    campusesRaw,
    categoriesRaw,
    academicYearsRaw,
  ] = await Promise.all([
    prisma.exam.findMany({
      where: academicYearId ? { academicYearId } : undefined,
      include: {
        category: { select: { id: true, name: true } },
        round: { select: { id: true, code: true, name: true } },
        students: {
          select: {
            student: { select: { campusId: true } },
          },
        },
        _count: { select: { students: true, achievements: true } },
      },
      orderBy: [{ isPriority: "desc" }, { createdAt: "desc" }],
    }),
    prisma.achievement.findMany({
      where: academicYearId ? { academicYearId } : undefined,
      include: {
        teacher: { select: { teacherName: true } },
        students: {
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                studentName: true,
                campusId: true,
                campus: { select: { campusName: true } },
                class: { select: { className: true, grade: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.studentAchievementRequest.findMany({
      where: {
        status: "APPROVED",
        ...(academicYearId ? { academicYearId } : {}),
      },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            studentName: true,
            campusId: true,
            campus: { select: { campusName: true } },
            class: { select: { className: true, grade: true } },
          },
        },
        achievement: { select: { id: true, examId: true } },
      },
    }),
    prisma.achievementLevel.findMany({
      select: { code: true, name: true },
    }),
    prisma.campus.findMany({
      where: { status: "ACTIVE" },
      select: { id: true, campusCode: true, campusName: true },
      orderBy: { campusName: "asc" },
    }),
    prisma.examCategory.findMany({
      where: academicYearId
        ? { OR: [{ academicYearId }, { academicYearId: null }] }
        : undefined,
      select: { id: true, name: true, code: true },
      orderBy: { name: "asc" },
    }),
    prisma.academicYear.findMany({
      select: { id: true, name: true, status: true },
      orderBy: { startDate: "desc" },
    }),
  ])

  const levelLabelMap: Record<string, string> = {}
  for (const lv of achievementLevelsRaw) {
    if (!levelLabelMap[lv.code]) {
      levelLabelMap[lv.code] = lv.name
    }
    const upper = lv.code.toUpperCase()
    if (!levelLabelMap[upper]) {
      levelLabelMap[upper] = lv.name
    }
  }

  const exams: DashboardExamInput[] = examsRaw.map((ex) => {
    const regCampusIds = Array.from(
      new Set(
        ex.students
          .map((s) => s.student?.campusId)
          .filter((cid): cid is string => Boolean(cid))
      )
    )
    return {
      id: ex.id,
      code: ex.code,
      name: ex.name,
      categoryId: ex.categoryId,
      categoryName: ex.category?.name || "—",
      academicYearId: ex.academicYearId,
      plan: ex.plan,
      grade: ex.grade,
      startDate: ex.startDate,
      endDate: ex.endDate,
      isCompleted: ex.isCompleted,
      completedAt: ex.completedAt,
      isPriority: ex.isPriority,
      round: ex.round
        ? { id: ex.round.id, code: ex.round.code, name: ex.round.name }
        : null,
      registeredCampusIds: regCampusIds,
      registeredCount: ex._count?.students || 0,
    }
  })

  const achievements: DashboardAchievementInput[] = achievementsRaw.map((ach) => ({
    id: ach.id,
    name: ach.name,
    type: ach.type,
    category: ach.category,
    level: ach.level,
    academicYearId: ach.academicYearId,
    examId: ach.examId,
    teacherName: ach.teacherName || ach.teacher?.teacherName || null,
    status: "OFFICIAL",
    sourceType: "DIRECT",
    students: ach.students
      .filter((sa) => Boolean(sa.student))
      .map((sa) => ({
        studentId: sa.student.id,
        studentCode: sa.student.studentCode,
        studentName: sa.student.studentName,
        className: sa.student.class?.className || "—",
        grade: sa.student.class?.grade || null,
        campusId: sa.student.campusId || null,
        campusName: sa.student.campus?.campusName || "Chưa rõ cơ sở",
      })),
  }))

  const supplementalRequests: DashboardSupplementalRequestInput[] =
    approvedRequestsRaw.map((req) => ({
      id: req.id,
      examId: req.achievement?.examId || null,
      examName: req.examName,
      achievementId: req.achievementId,
      achievementName: req.achievementName,
      type: req.type,
      category: req.category,
      level: req.level,
      academicYearId: req.academicYearId,
      status: req.status,
      student: req.student
        ? {
            studentId: req.student.id,
            studentCode: req.student.studentCode,
            studentName: req.student.studentName,
            className: req.student.class?.className || "—",
            grade: req.student.class?.grade || null,
            campusId: req.student.campusId || null,
            campusName: req.student.campus?.campusName || "Chưa rõ cơ sở",
          }
        : null,
    }))

  return {
    exams,
    achievements,
    supplementalRequests,
    levelLabelMap,
    campuses: campusesRaw,
    categories: categoriesRaw,
    academicYears: academicYearsRaw,
  }
}

export async function GET(request: NextRequest) {
  try {
    const access = await verifyDashboardAccess()
    if (!access) {
      return NextResponse.json(
        { error: "Bạn không có quyền truy cập Dashboard kỳ thi." },
        { status: 403 }
      )
    }

    const { session, canViewStudentList } = access
    const { searchParams } = new URL(request.url)
    const mode = (searchParams.get("mode") || "summary").trim()
    const requestedYearId = (searchParams.get("yearId") || "").trim()
    const requestedCampusId = (searchParams.get("campusId") || "ALL").trim()
    const requestedScope = (searchParams.get("scope") || "ALL").trim()
    const requestedCategoryId = (searchParams.get("categoryId") || "").trim()
    const search = (searchParams.get("search") || "").trim()
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1)
    const pageSize = Math.max(
      1,
      Math.min(100, parseInt(searchParams.get("pageSize") || "20", 10) || 20)
    )

    // Enforce campus scoping on backend (fail-closed if non-full-access user has 0 assigned campuses)
    const enforcedAllowedCampusIds = session.isFullAccess
      ? []
      : session.allowedCampusIds || []

    if (!session.isFullAccess && enforcedAllowedCampusIds.length === 0) {
      return NextResponse.json(
        { error: "Tài khoản chưa được phân quyền phạm vi cơ sở để xem Dashboard Kỳ thi." },
        { status: 403 }
      )
    }

    // Resolve default academic year if none provided
    let yearId = requestedYearId
    if (!yearId) {
      const activeYear = await prisma.academicYear.findFirst({
        where: { status: "ACTIVE" },
        select: { id: true },
      })
      if (activeYear) {
        yearId = activeYear.id
      } else {
        const latest = await prisma.academicYear.findFirst({
          orderBy: { startDate: "desc" },
          select: { id: true },
        })
        yearId = latest?.id || ""
      }
    }

    const data = await loadScopedData(yearId)

    // Filter visible campuses according to RBAC
    const visibleCampuses = !session.isFullAccess
      ? data.campuses.filter((c) => enforcedAllowedCampusIds.includes(c.id))
      : data.campuses

    let effectiveCampusParam = requestedCampusId
    if (!session.isFullAccess) {
      if (enforcedAllowedCampusIds.length === 1) {
        effectiveCampusParam = enforcedAllowedCampusIds[0]
      } else if (
        requestedCampusId &&
        requestedCampusId !== "ALL" &&
        !enforcedAllowedCampusIds.includes(requestedCampusId)
      ) {
        return NextResponse.json(
          { error: "Không có quyền truy cập dữ liệu kỳ thi của cơ sở này." },
          { status: 403 }
        )
      }
    }

    // Mode 1: Exam detail drill-down
    if (mode === "detail") {
      const examId = (searchParams.get("examId") || "").trim()
      if (!examId) {
        return NextResponse.json({ error: "Thiếu mã kỳ thi (examId)." }, { status: 400 })
      }
      const targetExam = data.exams.find((e) => e.id === examId)
      if (!targetExam) {
        return NextResponse.json({ error: "Không tìm thấy kỳ thi." }, { status: 404 })
      }
      const detail = buildExamDetailData({
        exam: targetExam,
        achievements: data.achievements,
        supplementalRequests: data.supplementalRequests,
        levelLabelMap: data.levelLabelMap,
        allowedCampusIds: enforcedAllowedCampusIds,
        campusId: effectiveCampusParam,
        scope: requestedScope,
        canViewStudentList,
      })
      return NextResponse.json(detail)
    }

    // Aggregate full dataset on backend before pagination
    const aggregated = aggregateExamDashboard({
      exams: data.exams,
      achievements: data.achievements,
      supplementalRequests: data.supplementalRequests,
      campuses: visibleCampuses,
      levelLabelMap: data.levelLabelMap,
      filters: {
        academicYearId: yearId || undefined,
        allowedCampusIds: enforcedAllowedCampusIds,
        campusId: effectiveCampusParam,
        scope: requestedScope,
        categoryId: requestedCategoryId || undefined,
        search,
        page,
        pageSize,
      },
    })

    const yearObj = data.academicYears.find((y) => y.id === yearId)
    const yearName = yearObj?.name || "Tất cả năm học"
    const campusScopeLabel =
      effectiveCampusParam && effectiveCampusParam !== "ALL"
        ? visibleCampuses.find((c) => c.id === effectiveCampusParam)?.campusName ||
          "Cơ sở được cấp quyền"
        : enforcedAllowedCampusIds.length > 0
        ? visibleCampuses.map((c) => c.campusName).join(", ") || "Phạm vi được cấp quyền"
        : "Toàn hệ thống"

    // Mode 2: CSV export (all matched rows across all pages)
    if (mode === "csv") {
      const scopeLabel =
        requestedScope && requestedScope !== "ALL"
          ? SCOPE_LABELS[requestedScope as ScopeKey] || requestedScope
          : "Tất cả cấp thi"
      const categoryLabel = requestedCategoryId
        ? data.categories.find((c) => c.id === requestedCategoryId)?.name || "Đã chọn"
        : "Tất cả danh mục"

      const csvContent = buildExamDashboardCsv({
        rows: aggregated.table.allMatchedRows,
        academicYearName: yearName,
        campusScopeLabel,
        scopeFilterLabel: scopeLabel,
        categoryFilterLabel: categoryLabel,
        searchQuery: search,
      })

      const safeYear = yearName.replace(/[^a-zA-Z0-9_-]/g, "_")
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dashboard-ky-thi-${safeYear}.csv"`,
          "Cache-Control": "no-store",
        },
      })
    }

    // Mode 3: Summary JSON
    return NextResponse.json({
      kpis: aggregated.kpis,
      scopeStats: aggregated.scopeStats,
      otherScopeStats: aggregated.otherScopeStats,
      unclassifiedScopeStat: aggregated.unclassifiedScopeStat,
      campusStats: aggregated.campusStats,
      awardStructure: aggregated.awardStructure,
      table: {
        rows: aggregated.table.rows,
        total: aggregated.table.total,
        page: aggregated.table.page,
        pageSize: aggregated.table.pageSize,
        totalPages: aggregated.table.totalPages,
      },
      dataQuality: aggregated.dataQuality,
      meta: {
        academicYearId: yearId,
        academicYearName: yearName,
        campusId: effectiveCampusParam,
        campusScopeLabel,
        isCampusRestricted: enforcedAllowedCampusIds.length > 0,
        canViewStudentList,
      },
      filterOptions: {
        academicYears: data.academicYears,
        campuses: visibleCampuses,
        categories: data.categories,
      },
    })
  } catch (error: any) {
    console.error("Exam Dashboard API error:", error)
    return NextResponse.json(
      { error: error?.message || "Không thể tải dữ liệu Dashboard kỳ thi." },
      { status: 500 }
    )
  }
}
