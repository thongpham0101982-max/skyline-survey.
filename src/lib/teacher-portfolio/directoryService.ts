import { prisma } from "@/lib/db"
import { resolveEducationLevel } from "@/lib/ktdbcl/thkqPeriodicReportEngine"
import { ensureWorkHubSchema, safeJsonParse } from "@/lib/workhub/schemaInit"
import {
  computePortfolioTasksSummary,
  evaluateKpiStatusByDirection,
  normalizeViSearch,
  type RawPortfolioTaskInput,
} from "./calculations"
import type {
  PortfolioRoleFilter,
  PortfolioSemesterFilter,
  TeacherDirectoryItem,
  TeacherDirectoryResponse,
  TeacherPortfolioAccessScope,
} from "./types"

export interface TeacherDirectoryQueryInput {
  academicYearId?: string | null
  campusId?: string | null
  level?: string | null
  departmentId?: string | null
  semester?: string | null
  role?: string | null
  subjectId?: string | null
  search?: string | null
}

const LEVEL_OPTIONS = [
  { code: "MAM_NON", label: "Mầm non" },
  { code: "TIEU_HOC", label: "Tiểu học" },
  { code: "THCS", label: "THCS" },
  { code: "THPT", label: "THPT" },
]

function normalizeLevelCode(raw?: string | null): string | null {
  const s = normalizeViSearch(raw || "")
  if (!s) return null
  if (s.includes("mam non") || s === "mn") return "MAM_NON"
  if (s.includes("tieu hoc") || s === "th") return "TIEU_HOC"
  if (s.includes("thcs") || s.includes("trung hoc co so")) return "THCS"
  if (s.includes("thpt") || s.includes("trung hoc pho thong")) return "THPT"
  const resolved = resolveEducationLevel(raw || "")
  if (resolved && ["TIEU_HOC", "THCS", "THPT"].includes(resolved)) return resolved
  return null
}

function parsePositionsList(position?: string | null, positionsJson?: string | null): string[] {
  const set = new Set<string>()
  if (position && position.trim()) set.add(position.trim())
  if (positionsJson) {
    try {
      const parsed = JSON.parse(positionsJson)
      if (Array.isArray(parsed)) {
        parsed.forEach((p) => {
          if (typeof p === "string" && p.trim()) set.add(p.trim())
        })
      }
    } catch {
      positionsJson
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((p) => set.add(p))
    }
  }
  return Array.from(set)
}

function getSemesterNumberFilter(semester: PortfolioSemesterFilter): number[] {
  if (semester === "HK1") return [1]
  if (semester === "HK2") return [2]
  return [1, 2]
}

export async function getTeacherDirectory(
  input: TeacherDirectoryQueryInput,
  scope: TeacherPortfolioAccessScope
): Promise<TeacherDirectoryResponse> {
  await ensureWorkHubSchema().catch(() => {})

  const [academicYears, allCampuses, allDepartments, allSubjects] = await Promise.all([
    prisma.academicYear.findMany({
      orderBy: { startDate: "desc" },
      select: { id: true, name: true, status: true, startDate: true, endDate: true, isOff: true },
    }),
    prisma.campus.findMany({
      orderBy: { campusCode: "asc" },
      select: { id: true, campusCode: true, campusName: true, status: true },
    }),
    prisma.department.findMany({
      orderBy: { name: "asc" },
      select: { id: true, code: true, name: true, blockCM: true },
    }),
    prisma.subject.findMany({
      where: { status: "ACTIVE" },
      orderBy: { subjectName: "asc" },
      select: { id: true, subjectCode: true, subjectName: true },
    }),
  ])

  const selectedYear =
    (input.academicYearId && academicYears.find((y) => y.id === input.academicYearId)) ||
    academicYears.find((y) => y.status === "ACTIVE" && !y.isOff) ||
    academicYears.find((y) => !y.isOff) ||
    academicYears[0]

  const academicYearId = selectedYear?.id || ""
  const academicYearName = selectedYear?.name || "Chưa có năm học"
  const semester: PortfolioSemesterFilter =
    input.semester === "HK1" || input.semester === "HK2" ? input.semester : "ALL"
  const roleFilter: PortfolioRoleFilter =
    input.role === "GVCN" || input.role === "GVBM" || input.role === "TTCM" || input.role === "BOTH"
      ? input.role
      : "ALL"
  const search = String(input.search || "").trim()
  const semNums = getSemesterNumberFilter(semester)

  // Scoped filter options
  const scopedCampuses = scope.isCampusRestricted
    ? allCampuses.filter((c) => scope.allowedCampusIds.includes(c.id))
    : allCampuses.filter((c) => c.status === "ACTIVE")

  const scopedDepartments = scope.isDepartmentRestricted
    ? allDepartments.filter((d) => scope.allowedDepartmentIds.includes(d.id))
    : allDepartments

  // Validate requested filters against scope (auto-clear invalid child selections)
  let campusId = input.campusId && input.campusId !== "ALL" ? input.campusId : "ALL"
  if (campusId !== "ALL" && !scopedCampuses.some((c) => c.id === campusId)) {
    campusId = "ALL"
  }

  let level = input.level && input.level !== "ALL" ? input.level : "ALL"
  if (level !== "ALL" && !LEVEL_OPTIONS.some((l) => l.code === level)) {
    level = "ALL"
  }

  let departmentId = input.departmentId && input.departmentId !== "ALL" ? input.departmentId : "ALL"
  if (departmentId !== "ALL" && !scopedDepartments.some((d) => d.id === departmentId)) {
    departmentId = "ALL"
  }

  let subjectId = input.subjectId && input.subjectId !== "ALL" ? input.subjectId : "ALL"
  if (subjectId !== "ALL" && !allSubjects.some((s) => s.id === subjectId)) {
    subjectId = "ALL"
  }

  // Load teachers & year-scoped assignments in parallel
  const teacherWhere: any = {}
  if (scope.roleTier === "TEACHER_SELF" && scope.actorTeacherId) {
    teacherWhere.id = scope.actorTeacherId
  }

  const [
    teachers,
    classesInYear,
    teachingAssignments,
    timetableSlots,
    observationTargets,
    observationSlots,
    workTasks,
    reminderRows,
    workhubMetaRows,
    workhubKpiDefs,
    workhubKpiEvals,
    avatarRows,
  ] = await Promise.all([
    prisma.teacher.findMany({
      where: teacherWhere,
      include: {
        campus: { select: { id: true, campusCode: true, campusName: true } },
        departmentRel: { select: { id: true, code: true, name: true, blockCM: true } },
        departmentAssignments: {
          include: { department: { select: { id: true, code: true, name: true, blockCM: true } } },
        },
        mainSubjectRel: { select: { id: true, subjectCode: true, subjectName: true } },
      },
      orderBy: { teacherName: "asc" },
    }),
    academicYearId
      ? prisma.class.findMany({
          where: { academicYearId },
          include: {
            campus: { select: { id: true, campusCode: true, campusName: true } },
            teachers: { select: { teacherId: true, roleInClass: true, status: true } },
          },
        })
      : Promise.resolve([]),
    academicYearId
      ? prisma.teachingAssignment.findMany({
          where: { academicYearId, semester: { in: semNums } },
          include: {
            class: {
              select: {
                id: true,
                className: true,
                grade: true,
                level: true,
                campusId: true,
                campus: { select: { id: true, campusCode: true, campusName: true } },
              },
            },
            subject: { select: { id: true, subjectCode: true, subjectName: true } },
          },
        })
      : Promise.resolve([]),
    academicYearId
      ? prisma.timetableSlot
          .findMany({
            where: {
              academicYearId,
              semester: { in: semNums },
              teacherId: { not: null },
            },
            select: { teacherId: true, weekType: true, versionId: true },
          })
          .catch(() => [])
      : Promise.resolve([]),
    academicYearId
      ? prisma.teacherAcademicYearTarget
          .findMany({
            where: { academicYearId },
            select: {
              teacherId: true,
              requiredTaught: true,
              taughtUnit: true,
              requiredObserved: true,
              observedUnit: true,
            },
          })
          .catch(() => [])
      : Promise.resolve([]),
    academicYearId
      ? prisma.observationSlot
          .findMany({
            where: { academicYearId, status: { notIn: ["CANCELLED", "REJECTED"] } },
            select: {
              id: true,
              teacherId: true,
              isDoublePeriod: true,
              registrations: {
                select: { isApproved: true },
              },
            },
          })
          .catch(() => [])
      : Promise.resolve([]),
    academicYearId
      ? prisma.workTask
          .findMany({
            where: {
              OR: [
                { academicYearId },
                selectedYear
                  ? {
                      academicYearId: null,
                      endDate: { gte: selectedYear.startDate, lte: selectedYear.endDate },
                    }
                  : { academicYearId },
              ],
            },
            select: {
              id: true,
              title: true,
              category: true,
              assignedToUserId: true,
              collaborators: true,
              startDate: true,
              endDate: true,
              progress: true,
              acceptanceStatus: true,
              completedAt: true,
              acceptedAt: true,
              updatedAt: true,
              assignedBy: { select: { fullName: true } },
            },
          })
          .catch(() => [])
      : Promise.resolve([]),
    (prisma as any)
      .$queryRawUnsafe(`SELECT dueSoonHours FROM "workhub_reminder_settings" LIMIT 1`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT taskId, taskCode, workStatus, collaboratorIdsJson, progressPercent FROM "workhub_task_meta"`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT id, kpiCode, name, direction, targetValue, passThreshold, warningThreshold, isActive FROM "workhub_kpi_definitions" WHERE isActive = 1`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT kpiId, targetEntityId, actualValue, outcomeBand, status, periodKey FROM "workhub_kpi_evaluations"`)
      .catch(() => []),
    (prisma as any)
      .$queryRawUnsafe(`SELECT userId, avatarUrl FROM "slc_community_profiles" WHERE avatarUrl IS NOT NULL`)
      .catch(() => []),
  ])

  const avatarByUserId = new Map<string, string>()
  for (const row of avatarRows || []) {
    if (row?.userId && row?.avatarUrl) avatarByUserId.set(String(row.userId), String(row.avatarUrl))
  }

  const dueSoonHours = Number(reminderRows?.[0]?.dueSoonHours) || 48
  const taskMetaById = new Map<string, any>()
  for (const m of workhubMetaRows || []) {
    if (m?.taskId) taskMetaById.set(String(m.taskId), m)
  }

  // Index homeroom classes by teacherId
  const homeroomByTeacher = new Map<string, Array<{ classId: string; className: string; campusId: string; campusCode: string; campusName: string; grade: string; level: string; role: string }>>()
  for (const cls of classesInYear) {
    const pushHr = (tid: string, role: string) => {
      const list = homeroomByTeacher.get(tid) || []
      if (!list.some((x) => x.classId === cls.id)) {
        list.push({
          classId: cls.id,
          className: cls.className,
          campusId: cls.campusId,
          campusCode: cls.campus?.campusCode || "",
          campusName: cls.campus?.campusName || "",
          grade: cls.grade || "",
          level: cls.level || "",
          role,
        })
      }
      homeroomByTeacher.set(tid, list)
    }

    if (cls.homeroomTeacherId) {
      cls.homeroomTeacherId
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean)
        .forEach((tid, idx) => pushHr(tid, idx === 0 ? "GVCN chính" : "Đồng GVCN"))
    }
    for (const tc of cls.teachers || []) {
      const r = String(tc.roleInClass || "").toUpperCase()
      if (r === "GVCN" || r === "HOMEROOM" || r.includes("CHU_NHIEM")) {
        pushHr(tc.teacherId, "GVCN")
      }
    }
  }

  // Index teaching assignments by teacherId
  const teachingByTeacher = new Map<string, typeof teachingAssignments>()
  for (const ta of teachingAssignments) {
    const arr = teachingByTeacher.get(ta.teacherId) || []
    arr.push(ta)
    teachingByTeacher.set(ta.teacherId, arr)
  }

  // Index weekly timetable periods by teacherId
  const weeklyPeriodsByTeacher = new Map<string, number>()
  for (const slot of timetableSlots) {
    if (!slot.teacherId) continue
    const wt = String(slot.weekType || "ALL").toUpperCase()
    const weight = wt === "ODD" || wt === "EVEN" ? 0.5 : 1
    weeklyPeriodsByTeacher.set(slot.teacherId, (weeklyPeriodsByTeacher.get(slot.teacherId) || 0) + weight)
  }

  // Index observation targets and approved taught observations by teacherId
  const obsTargetByTeacher = new Map<string, (typeof observationTargets)[number]>()
  for (const t of observationTargets) {
    obsTargetByTeacher.set(t.teacherId, t)
  }
  const obsApprovedByTeacher = new Map<string, number>()
  for (const slot of observationSlots) {
    const hasApproved = (slot.registrations || []).some((r) => r.isApproved)
    if (hasApproved) {
      const w = slot.isDoublePeriod ? 2 : 1
      obsApprovedByTeacher.set(slot.teacherId, (obsApprovedByTeacher.get(slot.teacherId) || 0) + w)
    }
  }

  // Index tasks by userId (assignee + collaborators)
  const tasksByUserId = new Map<string, RawPortfolioTaskInput[]>()
  for (const wt of workTasks) {
    const meta = taskMetaById.get(wt.id)
    const collabFromMeta = safeJsonParse<string[]>(meta?.collaboratorIdsJson, [])
    const collabFromCol = wt.collaborators
      ? wt.collaborators
          .split(/[,;]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : []
    const allCollabIds = Array.from(new Set([...collabFromMeta, ...collabFromCol]))

    const rawInput: RawPortfolioTaskInput = {
      id: wt.id,
      taskCode: meta?.taskCode || null,
      title: wt.title,
      category: wt.category,
      assignedToUserId: wt.assignedToUserId,
      collaboratorIds: allCollabIds,
      assignedByName: wt.assignedBy?.fullName || "Quản lý",
      startDate: wt.startDate,
      endDate: wt.endDate,
      progress: wt.progress,
      workStatus: meta?.workStatus || null,
      acceptanceStatus: wt.acceptanceStatus,
      progressPercent: meta?.progressPercent ?? null,
      updatedAt: wt.updatedAt,
      completedAt: wt.completedAt,
      acceptedAt: wt.acceptedAt,
    }

    const involvedUsers = new Set<string>()
    if (wt.assignedToUserId) involvedUsers.add(wt.assignedToUserId)
    allCollabIds.forEach((cid) => involvedUsers.add(cid))

    for (const uid of involvedUsers) {
      const arr = tasksByUserId.get(uid) || []
      arr.push(rawInput)
      tasksByUserId.set(uid, arr)
    }
  }

  // Index KPI definitions & evaluations by targetEntityId (userId or teacherId)
  const kpiDefById = new Map<string, any>()
  for (const d of workhubKpiDefs || []) {
    if (d?.id) kpiDefById.set(String(d.id), d)
  }
  const kpiEvalsByEntity = new Map<string, any[]>()
  for (const ev of workhubKpiEvals || []) {
    const eid = String(ev?.targetEntityId || "")
    if (!eid) continue
    const arr = kpiEvalsByEntity.get(eid) || []
    arr.push(ev)
    kpiEvalsByEntity.set(eid, arr)
  }

  const normalizedSearch = normalizeViSearch(search)
  const items: TeacherDirectoryItem[] = []
  const now = new Date()

  for (const t of teachers) {
    const hrClasses = homeroomByTeacher.get(t.id) || []
    const tAssigns = teachingByTeacher.get(t.id) || []

    // Build all campuses & departments associated with this teacher (base + year assignments)
    const campusMap = new Map<string, { id: string; code: string; name: string }>()
    if (t.campus) {
      campusMap.set(t.campus.id, {
        id: t.campus.id,
        code: t.campus.campusCode,
        name: t.campus.campusName,
      })
    }
    hrClasses.forEach((h) => {
      if (h.campusId) campusMap.set(h.campusId, { id: h.campusId, code: h.campusCode, name: h.campusName })
    })
    tAssigns.forEach((ta) => {
      if (ta.class?.campus) {
        campusMap.set(ta.class.campus.id, {
          id: ta.class.campus.id,
          code: ta.class.campus.campusCode,
          name: ta.class.campus.campusName,
        })
      }
    })
    const campusesInYear = Array.from(campusMap.values())

    const deptMap = new Map<string, { id: string; code: string; name: string; position: string; isPrimary: boolean; blockCM?: string | null }>()
    if (t.departmentRel) {
      deptMap.set(t.departmentRel.id, {
        id: t.departmentRel.id,
        code: t.departmentRel.code,
        name: t.departmentRel.name,
        position: t.position || "GV",
        isPrimary: true,
        blockCM: t.departmentRel.blockCM,
      })
    }
    for (const da of t.departmentAssignments || []) {
      if (da.department) {
        deptMap.set(da.department.id, {
          id: da.department.id,
          code: da.department.code,
          name: da.department.name,
          position: da.position || t.position || "GV",
          isPrimary: da.isPrimary || da.departmentId === t.departmentId,
          blockCM: da.department.blockCM,
        })
      }
    }
    const departments = Array.from(deptMap.values())
    const primaryDept = departments.find((d) => d.isPrimary) || departments[0] || null

    // Server-side RBAC check per teacher
    if (scope.roleTier === "TEACHER_SELF" && scope.actorTeacherId !== t.id) continue
    if (scope.isCampusRestricted && scope.allowedCampusIds.length > 0) {
      if (!campusesInYear.some((c) => scope.allowedCampusIds.includes(c.id))) continue
    }
    if (scope.isDepartmentRestricted) {
      if (!departments.some((d) => scope.allowedDepartmentIds.includes(d.id))) continue
    }

    // Derive levels
    const levelSet = new Set<string>()
    hrClasses.forEach((h) => {
      const lv = normalizeLevelCode(h.level)
      if (lv) levelSet.add(lv)
    })
    tAssigns.forEach((ta) => {
      const lv = normalizeLevelCode(ta.class?.level)
      if (lv) levelSet.add(lv)
    })
    if (levelSet.size === 0) {
      departments.forEach((d) => {
        const lv = normalizeLevelCode(d.blockCM || d.name)
        if (lv) levelSet.add(lv)
      })
    }
    const levels = Array.from(levelSet)

    // Derive roles in year
    const positions = parsePositionsList(t.position, t.positions)
    const isTTCM =
      positions.some((p) => {
        const l = p.toLowerCase()
        return l.includes("tổ trưởng") || l.includes("tổ phó") || l.includes("ttcm") || l.includes("tpcm")
      }) ||
      departments.some((d) => {
        const l = d.position.toLowerCase()
        return l.includes("tổ trưởng") || l.includes("tổ phó") || l.includes("ttcm") || l.includes("tpcm")
      })
    const isGVCN = hrClasses.length > 0
    const isGVBM = tAssigns.length > 0
    const rolesInYear: string[] = []
    if (isTTCM) rolesInYear.push("TTCM/TPCM")
    if (isGVCN) rolesInYear.push("GVCN")
    if (isGVBM) rolesInYear.push("GVBM")
    if (rolesInYear.length === 0) rolesInYear.push(t.position || "GV")

    // Apply user filters
    if (campusId !== "ALL" && !campusesInYear.some((c) => c.id === campusId)) continue
    if (level !== "ALL" && !levels.includes(level)) continue
    if (departmentId !== "ALL" && !departments.some((d) => d.id === departmentId)) continue
    if (subjectId !== "ALL") {
      const teachesSubject =
        tAssigns.some((ta) => ta.subjectId === subjectId) || t.mainSubjectId === subjectId
      if (!teachesSubject) continue
    }
    if (roleFilter === "GVCN" && !isGVCN) continue
    if (roleFilter === "GVBM" && !isGVBM) continue
    if (roleFilter === "TTCM" && !isTTCM) continue
    if (roleFilter === "BOTH" && !(isGVCN && isGVBM)) continue

    if (normalizedSearch) {
      const hay = normalizeViSearch(`${t.teacherName} ${t.teacherCode} ${t.email || ""}`)
      if (!hay.includes(normalizedSearch)) continue
    }

    // Compute tasks summary
    const rawTasks = tasksByUserId.get(t.userId) || []
    const taskSummary = computePortfolioTasksSummary({
      tasks: rawTasks,
      teacherUserId: t.userId,
      dueSoonHours,
      now,
    })

    // Compute KPI summary
    const entityEvals = [
      ...(kpiEvalsByEntity.get(t.userId) || []),
      ...(kpiEvalsByEntity.get(t.id) || []),
    ]
    const seenKpiIds = new Set<string>()
    let kpisPassed = 0
    let kpisEvaluated = 0
    let kpisTotal = 0
    for (const ev of entityEvals) {
      const key = `${ev.kpiId}:${ev.periodKey}`
      if (seenKpiIds.has(key)) continue
      seenKpiIds.add(key)
      const def = kpiDefById.get(String(ev.kpiId))
      kpisTotal++
      if (ev.actualValue !== null && ev.actualValue !== undefined) {
        kpisEvaluated++
        const dir =
          def?.direction === "LOWER_IS_BETTER"
            ? "LOWER_IS_BETTER"
            : def?.direction === "WITHIN_RANGE"
              ? "WITHIN_RANGE"
              : "HIGHER_IS_BETTER"
        const st = evaluateKpiStatusByDirection({
          actualValue: Number(ev.actualValue),
          targetValue: def?.targetValue !== undefined ? Number(def.targetValue) : null,
          passThreshold: def?.passThreshold !== undefined ? Number(def.passThreshold) : null,
          warningThreshold: def?.warningThreshold !== undefined ? Number(def.warningThreshold) : null,
          direction: dir,
          isLocked: ev.status === "CONFIRMED" || ev.status === "LOCKED",
        })
        if (st.status === "PASS") kpisPassed++
      }
    }

    // Observation summary
    const obsTarget = obsTargetByTeacher.get(t.id)
    const observationsApproved = obsApprovedByTeacher.get(t.id) || 0
    const observationsPlanned = obsTarget && obsTarget.requiredTaught > 0 ? obsTarget.requiredTaught : null

    // Subject & class summary text
    const uniqueSubjects = Array.from(new Set(tAssigns.map((ta) => ta.subject?.subjectName).filter(Boolean))) as string[]
    const uniqueClasses = Array.from(new Set(tAssigns.map((ta) => ta.class?.className).filter(Boolean))) as string[]
    const teachingSummaryText =
      uniqueSubjects.length > 0
        ? `${uniqueSubjects.slice(0, 2).join(", ")}${uniqueSubjects.length > 2 ? ` (+${uniqueSubjects.length - 2})` : ""} • ${uniqueClasses.length} lớp`
        : t.mainSubjectRel?.subjectName
          ? `${t.mainSubjectRel.subjectName} (chưa có phân công lớp)`
          : "Chưa phân công giảng dạy"

    items.push({
      teacherId: t.id,
      teacherCode: t.teacherCode,
      teacherName: t.teacherName,
      avatarUrl: avatarByUserId.get(t.userId) || null,
      status: t.status,
      position: t.position,
      positions,
      campusId: t.campusId,
      campusCode: t.campus?.campusCode || "",
      campusName: t.campus?.campusName || "Chưa gán cơ sở",
      campusesInYear,
      primaryDepartmentId: primaryDept?.id || null,
      primaryDepartmentName: primaryDept?.name || "Chưa gán tổ CM",
      departments: departments.map(({ id, code, name, position, isPrimary }) => ({
        id,
        code,
        name,
        position,
        isPrimary,
      })),
      levels,
      rolesInYear,
      homeroomClasses: hrClasses.map((h) => ({
        classId: h.classId,
        className: h.className,
        campusCode: h.campusCode,
        grade: h.grade,
        role: h.role,
      })),
      teachingSubjects: uniqueSubjects,
      teachingClassCount: uniqueClasses.length,
      teachingSummaryText,
      weeklyPeriodsAssigned: weeklyPeriodsByTeacher.has(t.id)
        ? Number((weeklyPeriodsByTeacher.get(t.id) || 0).toFixed(1))
        : null,
      tasksCompleted: taskSummary.completedCount,
      tasksTotal: taskSummary.totalValid,
      tasksOverdue: taskSummary.overdueCount,
      tasksCompletionRate: taskSummary.completionRate,
      kpisPassed,
      kpisEvaluated,
      kpisTotal,
      kpisUnmeasured: kpisTotal - kpisEvaluated,
      observationsApproved,
      observationsPlanned,
      observationsUnit: obsTarget?.taughtUnit || null,
      hasMultiOrg: campusesInYear.length > 1 || departments.length > 1,
      isInactiveOrTransferred: t.status !== "ACTIVE",
    })
  }

  // Unique-teacher system summary (each teacher counted once!)
  const summary = {
    totalUniqueTeachers: items.length,
    activeTeachers: items.filter((i) => !i.isInactiveOrTransferred).length,
    gvcnCount: items.filter((i) => i.homeroomClasses.length > 0).length,
    gvbmCount: items.filter((i) => i.teachingClassCount > 0).length,
    totalOverdueTasks: items.reduce((acc, i) => acc + i.tasksOverdue, 0),
    totalApprovedObservations: items.reduce((acc, i) => acc + i.observationsApproved, 0),
    teachersWithKpiData: items.filter((i) => i.kpisTotal > 0).length,
  }

  return {
    appliedFilters: {
      academicYearId,
      academicYearName,
      campusId,
      level,
      departmentId,
      semester,
      role: roleFilter,
      subjectId,
      search,
    },
    filterOptions: {
      academicYears: academicYears.map((y) => ({
        id: y.id,
        name: y.name,
        status: y.status,
        startDate: y.startDate.toISOString(),
        endDate: y.endDate.toISOString(),
      })),
      campuses: scopedCampuses.map((c) => ({
        id: c.id,
        campusCode: c.campusCode,
        campusName: c.campusName,
      })),
      levels: LEVEL_OPTIONS,
      departments: scopedDepartments.map((d) => ({
        id: d.id,
        code: d.code,
        name: d.name,
        blockCM: d.blockCM,
      })),
      subjects: allSubjects.map((s) => ({
        id: s.id,
        subjectCode: s.subjectCode,
        subjectName: s.subjectName,
      })),
      semesters: [
        { code: "ALL", label: "Cả năm học" },
        { code: "HK1", label: "Học kỳ I" },
        { code: "HK2", label: "Học kỳ II" },
      ],
      roles: [
        { code: "ALL", label: "Tất cả vai trò" },
        { code: "GVCN", label: "Giáo viên chủ nhiệm (GVCN)" },
        { code: "GVBM", label: "Giáo viên bộ môn (GVBM)" },
        { code: "BOTH", label: "Kiêm nhiệm GVCN & GVBM" },
        { code: "TTCM", label: "Tổ trưởng / Tổ phó CM" },
      ],
    },
    summary,
    items,
    scope: {
      roleTier: scope.roleTier,
      roleDisplayLabel: scope.roleDisplayLabel,
      canExportExcel: scope.canExportExcel,
      canViewList: scope.canViewList,
      actorTeacherId: scope.actorTeacherId,
    },
    sourceNotes: [
      "Mỗi giáo viên được đếm duy nhất 1 lần dù tham gia nhiều tổ hoặc giảng dạy liên cơ sở.",
      "Số tiết tuần đồng bộ từ Thời khóa biểu đã ban hành; chỉ tiêu KPI đồng bộ từ phân hệ WorkHub & Chỉ tiêu dự giờ năm học.",
    ],
  }
}
