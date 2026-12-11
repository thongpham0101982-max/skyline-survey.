"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/db"
import { ensureTimetableSchema } from "@/lib/timetable/schemaInit"
import { assertActiveTeachers } from "@/lib/active-teacher-guard"
import {
  assertCampusAllowed,
  requireTimetablePermission,
  TimetableAccessError,
  verifyClassesBelongToScope,
  verifyEditableVersion,
} from "@/lib/timetable/rbac"
import {
  auditLegacyUnversionedSlots,
  loadScopedWorkspaceContext,
  mapDbSlotToRecord,
  parseTimetableConfigRow,
} from "@/lib/timetable/dataLoader"
import {
  dateIsoToDayOfWeek,
  doDateRangesOverlap,
  doesClassBelongToScope,
  extractGradeNumber,
  formatCampusDisplayName,
  resolveClassStudyProgram,
  resolveWeekParity,
  SHORT_DAY_LABELS,
  timeStringToMinutes,
} from "@/lib/timetable/scopeResolver"
import {
  buildSubjectLookupMaps,
  detectHighSchoolTrack,
  hydrateSlotsFromAssignments,
  reconcileQuotasAndAssignments,
  type SpecialAssignmentRow,
} from "@/lib/timetable/quotaReconciler"
import {
  buildPrismaQuotaFieldsFromQd82Spec,
  mergeSubjectLevelCsv,
  QD82_2026_SUBJECT_STANDARDS,
} from "@/lib/timetable/curriculumStandardQd82"
import {
  parseTeacherSplitJson,
  resolveTeacherGroup,
  serializeTeacherSplitJson,
  type TeacherGroupCode,
} from "@/lib/timetable/teacherGroupHelper"
import { periodTimesForCampus, resolvePeriodWindow, validateTimetable, type ExternalActiveSlot } from "@/lib/timetable/validator"
import { runAutoScheduler } from "@/lib/timetable/autoScheduler"
import { analyzeSystemTeacherConflicts } from "@/lib/timetable/systemConflicts"
import {
  archiveCombinedGroup,
  getCombinedGroup,
  listCombinedGroups,
  upsertCombinedGroup,
} from "@/lib/timetable/combinedGroupsRepo"
import {
  buildTimetableImportTemplateBase64,
  exportLookupScheduleToExcelBase64,
  parseAndReconcileTimetableExcel,
} from "@/lib/timetable/excelService"
import {
  getEffectiveClassWeekSchedule,
  getEffectiveTeacherWeekSchedule,
} from "@/lib/timetable/effectiveScheduleService"
import type {
  BlockRule,
  DayOfWeekCode,
  FixedSlotRule,
  LimitsAndPriorities,
  ManageableScopeGroup,
  PeriodTimeDef,
  SlotDiffItem,
  SlotRecord,
  SubstitutionActionType,
  TimetableFilterParams,
} from "@/lib/timetable/types"

function formatActionError(err: unknown): { success: false; error: string; errorCode?: string } {
  if (err instanceof TimetableAccessError) {
    return { success: false, error: err.message, errorCode: err.code }
  }
  console.error("[TimetableActions] Unexpected error:", err)
  const message = err instanceof Error ? err.message : "Đã xảy ra lỗi xử lý thời khóa biểu."
  return { success: false, error: message }
}

/**
 * Inserts TimetableSlot rows in safe chunks (default 100 rows ≈ 3,800 SQL vars)
 * so SQLite / Turso libSQL never hits SQLITE_MAX_VARIABLE_NUMBER (32,766)
 * when saving full multi-campus scopes (up to 1,760+ slots).
 */
async function createManySlotsChunked(
  tx: { timetableSlot: { createMany: (args: { data: any[] }) => Promise<any> } },
  rows: any[],
  chunkSize = 100
) {
  if (!rows.length) return
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize)
    await tx.timetableSlot.createMany({ data: chunk })
  }
}

async function appendAuditLog(params: {
  versionId?: string | null
  campusId?: string | null
  actorId: string
  actorName: string
  actorRole: string
  action: string
  summary: string
  beforeJson?: unknown
  afterJson?: unknown
}) {
  try {
    await prisma.timetableAuditLog.create({
      data: {
        versionId: params.versionId || null,
        campusId: params.campusId || null,
        actorId: params.actorId,
        actorName: params.actorName,
        actorRole: params.actorRole,
        action: params.action,
        summary: params.summary,
        beforeJson: params.beforeJson ? JSON.stringify(params.beforeJson) : null,
        afterJson: params.afterJson ? JSON.stringify(params.afterJson) : null,
      },
    })
  } catch (e) {
    console.error("[TimetableAudit] Failed to record audit log:", e)
  }
}

function serializeFilterContext(ws: Awaited<ReturnType<typeof loadScopedWorkspaceContext>>) {
  const campusCodeMap = new Map(
    ws.allCampuses.map((c) => [c.id, c.campusCode || c.campusName || ""])
  )
  return {
    academicYears: ws.academicYears.map((y) => ({
      id: y.id,
      name: y.name,
      status: y.status,
    })),
    selectedYearId: ws.selectedYearId,
    semester: ws.semester,
    validScopes: ws.catalog.validScopes,
    selectedScopeGroup: ws.selectedScopeGroup,
    campusesForScope: (ws.catalog.campusesByScope[ws.selectedScopeGroup] || []).map((c) => ({
      id: c.id,
      campusCode: c.campusCode || c.campusName || "",
      displayName: formatCampusDisplayName(c),
    })),
    permittedCampuses: ws.catalog.permittedCampuses.map((c) => ({
      id: c.id,
      campusCode: c.campusCode || c.campusName || "",
      displayName: formatCampusDisplayName(c),
    })),
    selectedCampusId: ws.selectedCampusId,
    selectedCampusIds: ws.selectedCampusIds,
    selectedCampusFilter: ws.selectedCampusFilter,
    isAllCampusesSelected: ws.isAllCampusesSelected,
    levelOptions: ws.levelOptions,
    selectedLevelCode: ws.selectedLevelCode,
    availableStudyPrograms: ws.availableStudyPrograms,
    selectedStudyProgram: ws.selectedStudyProgram,
    availableGrades: ws.availableGrades,
    selectedGrade: ws.selectedGrade,
    classes: ws.inScopeClasses.map((c) => ({
      id: c.id,
      className: c.className,
      grade: c.grade,
      level: c.level,
      educationSystem: c.educationSystem || "",
      studyProgram: resolveClassStudyProgram(c),
      homeroomTeacherId: c.homeroomTeacherId || "",
      campusId: c.campusId,
      campusCode: campusCodeMap.get(c.campusId) || "",
    })),
    selectedClassId: ws.selectedClassId,
    versions: ws.versions.map((v) => ({
      id: v.id,
      code: v.code,
      name: v.name,
      scopeGroup: v.scopeGroup,
      campusId: v.campusId,
      levelCode: v.levelCode,
      versionNumber: v.versionNumber,
      status: v.status,
      effectiveFrom: v.effectiveFrom,
      effectiveTo: v.effectiveTo,
      revision: v.revision,
      reviewComment: v.reviewComment,
      publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
      updatedAt: v.updatedAt.toISOString(),
    })),
    selectedVersionId: ws.selectedVersion?.id || "",
  }
}

function revalidateTimetablePaths() {
  revalidatePath("/admin/thoi-khoa-bieu")
  revalidatePath("/admin/thoi-khoa-bieu/cau-hinh")
  revalidatePath("/admin/thoi-khoa-bieu/phan-cong")
  revalidatePath("/admin/thoi-khoa-bieu/xep-lich")
  revalidatePath("/admin/thoi-khoa-bieu/tra-cuu")
  revalidatePath("/admin/thoi-khoa-bieu/dieu-chinh")
  revalidatePath("/admin/thoi-khoa-bieu/ban-hanh")
  revalidatePath("/teacher/thoi-khoa-bieu")
  revalidatePath("/parent/thoi-khoa-bieu")
  revalidatePath("/hocsinh/portal/thoi-khoa-bieu")
}

async function fetchSpecialAssignmentsForScope(
  academicYearId: string,
  semester: number,
  classIds: string[]
): Promise<SpecialAssignmentRow[]> {
  if (!classIds.length) return []
  const specialRepo = (prisma as any).specialTeachingAssignment
  if (!specialRepo || typeof specialRepo.findMany !== "function") return []
  try {
    const rows = await specialRepo.findMany({
      where: {
        academicYearId,
        semester,
        classId: { in: classIds },
        status: "ACTIVE",
      },
      include: {
        subject: {
          select: { id: true, code: true, name: true, legacySubjectId: true },
        },
      },
    })
    return (rows || []).map((r: any) => ({
      classId: r.classId,
      teacherId: r.teacherId,
      academicYearId: r.academicYearId,
      semester: r.semester,
      legacySubjectId: r.subject?.legacySubjectId || null,
      specialSubjectCode: r.subject?.code || null,
      specialSubjectName: r.subject?.name || null,
    }))
  } catch {
    return []
  }
}

// ============================================================================
// 1. TỔNG QUAN (/admin/thoi-khoa-bieu)
// ============================================================================
export async function getTimetableOverviewAction(filters: TimetableFilterParams = {}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_OVERVIEW",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
      allowLienCap: true,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      includeLienCapLookup: false,
      loadExternalActiveSlots: true,
    })

    const inScopeClassIds = ws.inScopeClasses.map((c) => c.id)

    const [
      allPermittedVersions,
      subjectQuotas,
      teachingAssignments,
      ctqtAssignments,
      versionSlotsRaw,
      legacyAudit,
      recentSubstitutions,
      overviewSpecialAssignments,
    ] = await Promise.all([
      prisma.timetableVersion.findMany({
        where: {
          academicYearId: ws.selectedYearId,
          semester: ws.semester,
          ...(authCtx.isFullAccess
            ? {}
            : { campusId: { in: authCtx.allowedCampusIds } }),
        },
        orderBy: [{ updatedAt: "desc" }],
      }),
      prisma.subjectQuota.findMany({
        where: { academicYearId: ws.selectedYearId },
      }),
      inScopeClassIds.length > 0
        ? prisma.teachingAssignment.findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              classId: { in: inScopeClassIds },
            },
          })
        : Promise.resolve([]),
      inScopeClassIds.length > 0
        ? prisma.ctqtTeachingAssignment
            .findMany({
              where: {
                academicYearId: ws.selectedYearId,
                semester: ws.semester,
                classId: { in: inScopeClassIds },
                status: "ACTIVE",
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      ws.selectedVersion
        ? prisma.timetableSlot.findMany({
            where: {
              versionId: ws.selectedVersion.id,
              ...(inScopeClassIds.length > 0 ? { classId: { in: inScopeClassIds } } : {}),
              status: "ACTIVE",
            },
          })
        : Promise.resolve([]),
      auditLegacyUnversionedSlots({
        allowedCampusIds: authCtx.allowedCampusIds,
        isFullAccess: authCtx.isFullAccess,
      }),
      ws.selectedCampusId
        ? prisma.timetableSubstitution.findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              campusId: ws.selectedCampusId,
              status: "ACTIVE",
            },
            orderBy: { targetDate: "desc" },
            take: 15,
          })
        : Promise.resolve([]),
      fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, inScopeClassIds),
    ])

    const rawMappedSlots = versionSlotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    const quotaItems = reconcileQuotasAndAssignments({
      classes: ws.inScopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments: overviewSpecialAssignments,
      scheduledSlots: rawMappedSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const mappedSlots = hydrateSlotsFromAssignments({
      slots: rawMappedSlots,
      quotaItems,
      subjects: ws.subjects,
      mode: "FILL_MISSING",
    }).slots

    const teachersById = new Map(ws.teachers.map((t) => [t.id, t]))
    const validationReport = validateTimetable({
      slots: mappedSlots,
      config: ws.config,
      campusId: ws.selectedCampusId,
      campusName: formatCampusDisplayName(ws.selectedCampusObj),
      classes: ws.inScopeClasses,
      teachersById,
      quotaItems,
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: ws.externalActiveSlots,
    })

    const requiredWeeklyTotal =
      Math.round(quotaItems.reduce((sum, q) => sum + q.weeklyQuota, 0) * 100) / 100
    const scheduledWeeklyTotal =
      Math.round(quotaItems.reduce((sum, q) => sum + q.scheduledWeeklyEquivalent, 0) * 100) / 100
    const missingWeeklyTotal =
      Math.round(quotaItems.reduce((sum, q) => sum + q.missingWeeklyPeriods, 0) * 100) / 100

    const missingTeacherList = quotaItems.filter((q) => q.status === "MISSING_TEACHER")
    const underScheduledList = quotaItems.filter((q) => q.missingWeeklyPeriods > 0)

    const campusNameMap = new Map(
      ws.allCampuses.map((c) => [c.id, formatCampusDisplayName(c)])
    )

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      metrics: {
        publishedCount: allPermittedVersions.filter((v) => v.status === "PUBLISHED").length,
        draftCount: allPermittedVersions.filter((v) => v.status === "DRAFT").length,
        pendingApprovalCount: allPermittedVersions.filter((v) => v.status === "PENDING_APPROVAL")
          .length,
        requiredWeeklyTotal,
        scheduledWeeklyTotal,
        missingWeeklyTotal,
        conflictCount: validationReport.allIssues.filter((i) => i.severity === "ERROR").length,
        missingAssignmentCount: missingTeacherList.length,
        legacyAnomalyCount: legacyAudit.anomalies.reduce((acc, a) => acc + a.count, 0),
      },
      versionSummaries: allPermittedVersions.map((v) => ({
        id: v.id,
        code: v.code,
        name: v.name,
        scopeGroup: v.scopeGroup,
        campusId: v.campusId,
        campusName: campusNameMap.get(v.campusId) || v.campusId,
        status: v.status,
        effectiveFrom: v.effectiveFrom,
        effectiveTo: v.effectiveTo,
        versionNumber: v.versionNumber,
        updatedAt: v.updatedAt.toISOString(),
      })),
      drilldowns: {
        missingAssignments: missingTeacherList,
        underScheduled: underScheduledList,
        conflicts: validationReport.allIssues,
        legacyAnomalies: legacyAudit.anomalies,
        totalLegacyUnversionedRows: legacyAudit.totalLegacyRows,
        recentSubstitutions: recentSubstitutions.map((s) => ({
          id: s.id,
          targetDate: s.targetDate,
          actionType: s.actionType,
          className: s.className,
          session: s.session,
          periodNumber: s.periodNumber,
          originalTeacherName: s.originalTeacherName,
          substituteTeacherName: s.substituteTeacherName,
          reason: s.reason,
        })),
      },
      validationReport,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// 2. CẤU HÌNH THỜI KHÓA BIỂU (/admin/thoi-khoa-bieu/cau-hinh)
// ============================================================================
export async function getTimetableConfigPageAction(filters: TimetableFilterParams = {}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      includeLienCapLookup: false,
    })

    // Độ sẵn sàng dữ liệu xếp lịch liên cơ sở: khung giờ riêng từng cơ sở + ma trận di chuyển.
    const scopeConfigRows = ws.selectedYearId
      ? await prisma.timetableConfig.findMany({
          where: { academicYearId: ws.selectedYearId, semester: ws.semester, scopeGroup: ws.manageableScope },
          select: { campusId: true, periodTimesJson: true, updatedAt: true },
        })
      : []
    const campusesWithOwnTimes = new Set(
      scopeConfigRows.filter((r) => r.periodTimesJson && r.periodTimesJson !== "[]").map((r) => r.campusId)
    )
    const readinessCampuses = ws.catalog.permittedCampuses.map((c) => ({
      id: c.id,
      displayName: formatCampusDisplayName(c),
      hasOwnPeriodTimes: campusesWithOwnTimes.has(c.id),
    }))
    const pairKey = (a: string, b: string) => [a, b].sort().join("::")
    const configuredPairs = new Set(ws.rawTravelRules.map((tr) => pairKey(tr.fromCampusId, tr.toCampusId)))
    let travelPairsTotal = 0
    let travelPairsConfigured = 0
    for (let i = 0; i < readinessCampuses.length; i++) {
      for (let j = i + 1; j < readinessCampuses.length; j++) {
        travelPairsTotal++
        if (configuredPairs.has(pairKey(readinessCampuses[i].id, readinessCampuses[j].id))) travelPairsConfigured++
      }
    }
    const combinedGroups = await listCombinedGroups({
      academicYearId: ws.selectedYearId,
      semester: ws.semester,
      scopeGroup: ws.manageableScope,
      campusIds: ws.selectedCampusIds.length > 0 ? ws.selectedCampusIds : undefined,
    }).catch(() => [])

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      config: ws.config,
      readiness: {
        campuses: readinessCampuses,
        selectedCampusHasOwnTimes: campusesWithOwnTimes.has(ws.selectedCampusId),
        travelPairsTotal,
        travelPairsConfigured,
      },
      classes: ws.campusAllScopeClasses.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        campusId: c.campusId || "",
      })),
      combinedGroups: combinedGroups.map((g) => ({
        id: g.id,
        name: g.name,
        campusId: g.campusId,
        subjectId: g.subjectId,
        teacherId: g.teacherId,
        classIds: g.classIds,
        weeklyPeriods: g.weeklyPeriods,
        notes: g.notes,
      })),
      subjects: ws.subjects.map((s) => ({
        id: s.id,
        subjectCode: s.subjectCode || "",
        subjectName: s.subjectName,
      })),
      departments: ws.departments,
      teachers: ws.teachers.map((t) => ({
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusId: t.campusId || "",
        departmentId: t.departmentId || "",
        departmentName: t.departmentName || "",
        departmentIds: t.departmentIds || [],
        allDepartmentNames: t.allDepartmentNames || "",
        mainSubjectId: t.mainSubjectId || "",
      })),
      rooms: ws.rawRooms.map((r) => ({
        id: r.id,
        campusId: r.campusId,
        roomCode: r.roomCode,
        roomName: r.roomName,
        roomType: r.roomType,
        capacity: r.capacity,
        allowedSubjectIds: (() => {
          try {
            return JSON.parse(r.allowedSubjectIdsJson || "[]") as string[]
          } catch {
            return []
          }
        })(),
        effectiveFrom: r.effectiveFrom,
        effectiveTo: r.effectiveTo,
        notes: r.notes,
      })),
      busySlots: ws.rawBusySlots
        .filter((b) => !b.campusId || b.campusId === ws.selectedCampusId)
        .map((b) => ({
          id: b.id,
          targetType: b.targetType,
          targetId: b.targetId,
          campusId: b.campusId,
          dayOfWeek: b.dayOfWeek,
          session: b.session,
          periodNumber: b.periodNumber,
          weekType: b.weekType,
          reason: b.reason,
          effectiveFrom: b.effectiveFrom,
          effectiveTo: b.effectiveTo,
        })),
      travelRules: ws.rawTravelRules.map((tr) => ({
        id: tr.id,
        fromCampusId: tr.fromCampusId,
        toCampusId: tr.toCampusId,
        minTravelMinutes: tr.minTravelMinutes,
        allowSameSession: tr.allowSameSession,
        allowSameDay: tr.allowSameDay,
        effectiveFrom: tr.effectiveFrom,
        effectiveTo: tr.effectiveTo,
        notes: tr.notes,
      })),
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function saveTimetableConfigAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  workingDays: DayOfWeekCode[]
  morningPeriods: number
  afternoonPeriods: number
  periodTimes: PeriodTimeDef[]
  cycleWeeks: number
  cycleAnchorDate?: string | null
  fixedSlots: FixedSlotRule[]
  blockRules: BlockRule[]
  limitsAndPriorities: LimitsAndPriorities
  effectiveFrom?: string | null
  effectiveTo?: string | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })

    await ensureTimetableSchema()

    const morningPeriods = Math.max(1, Math.min(6, Number(payload.morningPeriods || 4)))
    const afternoonPeriods = Math.max(0, Math.min(6, Number(payload.afternoonPeriods ?? 4)))

    for (const pt of payload.periodTimes || []) {
      const sm = timeStringToMinutes(pt.startTime)
      const em = timeStringToMinutes(pt.endTime)
      if (sm === null || em === null || em <= sm) {
        return {
          success: false as const,
          error: `Khung giờ không hợp lệ tại ${pt.label} (${pt.startTime} - ${pt.endTime}): giờ kết thúc phải sau giờ bắt đầu.`,
        }
      }
    }

    const saved = await prisma.timetableConfig.upsert({
      where: {
        academicYearId_semester_campusId_scopeGroup_levelCode: {
          academicYearId: payload.academicYearId,
          semester: payload.semester,
          campusId: payload.campusId,
          scopeGroup: payload.scopeGroup,
          levelCode: "ALL",
        },
      },
      update: {
        workingDaysJson: JSON.stringify(payload.workingDays),
        morningPeriods,
        afternoonPeriods,
        periodTimesJson: JSON.stringify(payload.periodTimes),
        cycleWeeks: payload.cycleWeeks || 2,
        cycleAnchorDate: payload.cycleAnchorDate || null,
        fixedSlotsJson: JSON.stringify(payload.fixedSlots || []),
        blockRulesJson: JSON.stringify(payload.blockRules || []),
        limitsAndPrioritiesJson: JSON.stringify(payload.limitsAndPriorities || {}),
        effectiveFrom: payload.effectiveFrom || null,
        effectiveTo: payload.effectiveTo || null,
        updatedById: authCtx.actorId,
        updatedByName: authCtx.actorName,
      },
      create: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
        levelCode: "ALL",
        workingDaysJson: JSON.stringify(payload.workingDays),
        morningPeriods,
        afternoonPeriods,
        periodTimesJson: JSON.stringify(payload.periodTimes),
        cycleWeeks: payload.cycleWeeks || 2,
        cycleAnchorDate: payload.cycleAnchorDate || null,
        fixedSlotsJson: JSON.stringify(payload.fixedSlots || []),
        blockRulesJson: JSON.stringify(payload.blockRules || []),
        limitsAndPrioritiesJson: JSON.stringify(payload.limitsAndPriorities || {}),
        effectiveFrom: payload.effectiveFrom || null,
        effectiveTo: payload.effectiveTo || null,
        updatedById: authCtx.actorId,
        updatedByName: authCtx.actorName,
      },
    })

    await appendAuditLog({
      campusId: payload.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "SAVE_CONFIG",
      summary: `Cập nhật cấu hình TKB (${payload.scopeGroup}: ${morningPeriods} tiết sáng, ${afternoonPeriods} tiết chiều, chu kỳ ${payload.cycleWeeks} tuần)`,
      afterJson: saved,
    })

    revalidateTimetablePaths()
    return { success: true as const, configId: saved.id }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function saveTimetableRoomAction(payload: {
  id?: string
  campusId: string
  roomCode: string
  roomName: string
  roomType: string
  capacity: number
  allowedSubjectIds: string[]
  effectiveFrom?: string | null
  effectiveTo?: string | null
  notes?: string | null
}) {
  try {
    await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: [payload.campusId],
    })
    await ensureTimetableSchema()

    const code = payload.roomCode.trim().toUpperCase()
    if (!code || !payload.roomName.trim()) {
      return { success: false as const, error: "Mã phòng và tên phòng không được để trống." }
    }

    const room = payload.id
      ? await prisma.timetableRoom.update({
          where: { id: payload.id },
          data: {
            roomCode: code,
            roomName: payload.roomName.trim(),
            roomType: payload.roomType || "CLASSROOM",
            capacity: Number(payload.capacity || 35),
            allowedSubjectIdsJson: JSON.stringify(payload.allowedSubjectIds || []),
            effectiveFrom: payload.effectiveFrom || null,
            effectiveTo: payload.effectiveTo || null,
            notes: payload.notes || null,
          },
        })
      : await prisma.timetableRoom.upsert({
          where: {
            campusId_roomCode: {
              campusId: payload.campusId,
              roomCode: code,
            },
          },
          update: {
            roomName: payload.roomName.trim(),
            roomType: payload.roomType || "CLASSROOM",
            capacity: Number(payload.capacity || 35),
            allowedSubjectIdsJson: JSON.stringify(payload.allowedSubjectIds || []),
            effectiveFrom: payload.effectiveFrom || null,
            effectiveTo: payload.effectiveTo || null,
            notes: payload.notes || null,
            status: "ACTIVE",
          },
          create: {
            campusId: payload.campusId,
            roomCode: code,
            roomName: payload.roomName.trim(),
            roomType: payload.roomType || "CLASSROOM",
            capacity: Number(payload.capacity || 35),
            allowedSubjectIdsJson: JSON.stringify(payload.allowedSubjectIds || []),
            effectiveFrom: payload.effectiveFrom || null,
            effectiveTo: payload.effectiveTo || null,
            notes: payload.notes || null,
            status: "ACTIVE",
          },
        })

    revalidateTimetablePaths()
    return { success: true as const, room }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function deleteTimetableRoomAction(roomId: string) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_CONFIG",
    })
    await ensureTimetableSchema()
    const room = await prisma.timetableRoom.findUnique({ where: { id: roomId } })
    if (!room) return { success: false as const, error: "Không tìm thấy phòng học." }
    assertCampusAllowed(authCtx, room.campusId)

    await prisma.timetableRoom.update({
      where: { id: roomId },
      data: { status: "INACTIVE" },
    })
    revalidateTimetablePaths()
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function saveTimetableBusySlotAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  targetType: "TEACHER" | "ROOM" | "CLASS"
  targetId: string
  dayOfWeek: DayOfWeekCode
  session: "MORNING" | "AFTERNOON"
  periodNumber: number
  weekType?: "ALL" | "EVEN" | "ODD"
  reason?: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: [payload.campusId],
    })
    await ensureTimetableSchema()

    const created = await prisma.timetableBusySlot.create({
      data: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        targetType: payload.targetType,
        targetId: payload.targetId,
        dayOfWeek: payload.dayOfWeek,
        session: payload.session,
        periodNumber: Number(payload.periodNumber),
        weekType: payload.weekType || "ALL",
        reason: payload.reason || null,
        effectiveFrom: payload.effectiveFrom || null,
        effectiveTo: payload.effectiveTo || null,
        createdById: authCtx.actorId,
      },
    })
    revalidateTimetablePaths()
    return { success: true as const, busySlot: created }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function deleteTimetableBusySlotAction(busySlotId: string) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_CONFIG",
    })
    await ensureTimetableSchema()
    const row = await prisma.timetableBusySlot.findUnique({ where: { id: busySlotId } })
    if (!row) return { success: false as const, error: "Không tìm thấy lịch bận." }
    if (row.campusId) assertCampusAllowed(authCtx, row.campusId)

    await prisma.timetableBusySlot.delete({ where: { id: busySlotId } })
    revalidateTimetablePaths()
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function saveTimetableTravelRuleAction(payload: {
  academicYearId: string
  fromCampusId: string
  toCampusId: string
  minTravelMinutes: number
  allowSameSession: boolean
  allowSameDay: boolean
  notes?: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: [payload.fromCampusId],
    })
    await ensureTimetableSchema()

    if (payload.fromCampusId === payload.toCampusId) {
      return { success: false as const, error: "Cơ sở đi và cơ sở đến phải khác nhau." }
    }

    const rule = await prisma.timetableTravelRule.upsert({
      where: {
        academicYearId_fromCampusId_toCampusId: {
          academicYearId: payload.academicYearId,
          fromCampusId: payload.fromCampusId,
          toCampusId: payload.toCampusId,
        },
      },
      update: {
        minTravelMinutes: Math.max(0, Number(payload.minTravelMinutes || 40)),
        allowSameSession: Boolean(payload.allowSameSession),
        allowSameDay: Boolean(payload.allowSameDay),
        notes: payload.notes || null,
        updatedById: authCtx.actorId,
      },
      create: {
        academicYearId: payload.academicYearId,
        fromCampusId: payload.fromCampusId,
        toCampusId: payload.toCampusId,
        minTravelMinutes: Math.max(0, Number(payload.minTravelMinutes || 40)),
        allowSameSession: Boolean(payload.allowSameSession),
        allowSameDay: Boolean(payload.allowSameDay),
        notes: payload.notes || null,
        updatedById: authCtx.actorId,
      },
    })

    revalidateTimetablePaths()
    return { success: true as const, rule }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function deleteTimetableTravelRuleAction(ruleId: string) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_CONFIG",
    })
    await ensureTimetableSchema()
    const row = await prisma.timetableTravelRule.findUnique({ where: { id: ruleId } })
    if (!row) return { success: false as const, error: "Không tìm thấy quy tắc di chuyển." }
    assertCampusAllowed(authCtx, row.fromCampusId)

    await prisma.timetableTravelRule.delete({ where: { id: ruleId } })
    revalidateTimetablePaths()
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Lưu ma trận thời gian di chuyển giữa các cơ sở. Mỗi cặp được lưu cả hai chiều
 * để tránh hai chiều lệch nhau.
 */
export async function saveTimetableTravelMatrixAction(payload: {
  academicYearId: string
  entries: Array<{
    campusA: string
    campusB: string
    minTravelMinutes: number
    allowSameSession: boolean
    /** false = bố trí theo ngày: GV không dạy hai cơ sở này trong cùng một ngày. */
    allowSameDay?: boolean
  }>
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
    })
    await ensureTimetableSchema()
    if (!payload.academicYearId) return { success: false as const, error: "Chưa chọn năm học." }

    let saved = 0
    for (const e of payload.entries || []) {
      if (!e.campusA || !e.campusB || e.campusA === e.campusB) continue
      const minutes = Math.round(Number(e.minTravelMinutes))
      if (!Number.isFinite(minutes) || minutes < 0 || minutes > 240) {
        return { success: false as const, error: "Thời gian di chuyển phải từ 0 đến 240 phút." }
      }
      assertCampusAllowed(authCtx, e.campusA)
      assertCampusAllowed(authCtx, e.campusB)
      for (const [from, to] of [
        [e.campusA, e.campusB],
        [e.campusB, e.campusA],
      ]) {
        const allowSameDay = e.allowSameDay !== false
        const data = {
          minTravelMinutes: minutes,
          allowSameSession: allowSameDay && Boolean(e.allowSameSession),
          allowSameDay,
          updatedById: authCtx.actorId,
        }
        await prisma.timetableTravelRule.upsert({
          where: {
            academicYearId_fromCampusId_toCampusId: {
              academicYearId: payload.academicYearId,
              fromCampusId: from,
              toCampusId: to,
            },
          },
          update: data,
          create: { academicYearId: payload.academicYearId, fromCampusId: from, toCampusId: to, ...data },
        })
      }
      saved++
    }

    revalidateTimetablePaths()
    return { success: true as const, saved }
  } catch (err) {
    return formatActionError(err)
  }
}

/** Thêm / sửa lớp ghép (một GV dạy một môn cho nhiều lớp cùng cơ sở trong cùng tiết). */
export async function saveTimetableCombinedGroupAction(payload: {
  id?: string | null
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  name: string
  subjectId: string
  teacherId: string
  classIds: string[]
  weeklyPeriods: number
  notes?: string | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_CONFIG",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    const name = String(payload.name || "").trim()
    const classIds = Array.from(new Set((payload.classIds || []).filter(Boolean)))
    const weeklyPeriods = Number(payload.weeklyPeriods)
    if (!name) return { success: false as const, error: "Vui lòng nhập tên lớp ghép." }
    if (!payload.subjectId) return { success: false as const, error: "Vui lòng chọn môn học." }
    if (!payload.teacherId) return { success: false as const, error: "Vui lòng chọn giáo viên dạy ghép." }
    if (classIds.length < 2) return { success: false as const, error: "Lớp ghép cần ít nhất 2 lớp." }
    if (!Number.isFinite(weeklyPeriods) || weeklyPeriods < 0 || weeklyPeriods > 20) {
      return { success: false as const, error: "Số tiết ghép/tuần phải từ 0 đến 20 (0 = ghép toàn bộ số tiết của GV)." }
    }

    if (payload.id) {
      const existing = await getCombinedGroup(payload.id)
      if (!existing) return { success: false as const, error: "Không tìm thấy lớp ghép." }
      assertCampusAllowed(authCtx, existing.campusId)
    }

    // Mọi lớp phải thuộc đúng cơ sở + nhóm cấp: học ghép là học chung một phòng, một nơi.
    await verifyClassesBelongToScope({
      classIds,
      academicYearId: payload.academicYearId,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
      authCtx,
    })

    const id = await upsertCombinedGroup({
      id: payload.id,
      academicYearId: payload.academicYearId,
      semester: Number(payload.semester) || 1,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
      name,
      subjectId: payload.subjectId,
      teacherId: payload.teacherId,
      classIds,
      weeklyPeriods,
      notes: payload.notes,
      actorId: authCtx.actorId,
    })

    revalidateTimetablePaths()
    return { success: true as const, id }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function deleteTimetableCombinedGroupAction(id: string) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_CONFIG",
    })
    const existing = await getCombinedGroup(id)
    if (!existing) return { success: false as const, error: "Không tìm thấy lớp ghép." }
    assertCampusAllowed(authCtx, existing.campusId)
    await archiveCombinedGroup(id)
    revalidateTimetablePaths()
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// 3. ĐỊNH MỨC & PHÂN CÔNG (/admin/thoi-khoa-bieu/phan-cong)
// ============================================================================
export async function getTimetableQuotaPageAction(filters: TimetableFilterParams = {}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      includeLienCapLookup: false,
    })

    const targetClasses =
      ws.selectedClassId !== "ALL"
        ? ws.inScopeClasses.filter((c) => c.id === ws.selectedClassId)
        : ws.inScopeClasses

    const classIds = targetClasses.map((c) => c.id)

    const [subjectQuotas, teachingAssignments, ctqtAssignments, versionSlots, specialAssignments] =
      await Promise.all([
        prisma.subjectQuota.findMany({
          where: { academicYearId: ws.selectedYearId },
        }),
        classIds.length > 0
          ? prisma.teachingAssignment.findMany({
              where: {
                academicYearId: ws.selectedYearId,
                semester: ws.semester,
                classId: { in: classIds },
              },
            })
          : Promise.resolve([]),
        classIds.length > 0
          ? prisma.ctqtTeachingAssignment
              .findMany({
                where: {
                  academicYearId: ws.selectedYearId,
                  semester: ws.semester,
                  classId: { in: classIds },
                  status: "ACTIVE",
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
        ws.selectedVersion && classIds.length > 0
          ? prisma.timetableSlot.findMany({
              where: {
                versionId: ws.selectedVersion.id,
                classId: { in: classIds },
                status: "ACTIVE",
              },
            })
          : Promise.resolve([]),
        fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, classIds),
      ])

    const mappedSlots = versionSlots.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    const items = reconcileQuotasAndAssignments({
      classes: targetClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: mappedSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      cycleWeeks: ws.config.cycleWeeks,
      items,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      slots: mappedSlots,
      scopedClasses: targetClasses.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        level: c.level,
        educationSystem: c.educationSystem || null,
      })),
      allScopeClasses: ws.campusAllScopeClasses.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        level: c.level,
        educationSystem: c.educationSystem || null,
      })),
      subjects: ws.subjects.map((s) => ({
        id: s.id,
        subjectCode: s.subjectCode || "",
        subjectName: s.subjectName,
      })),
      departments: ws.departments,
      teachers: ws.teachers.map((t) => ({
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusId: t.campusId || "",
        departmentId: t.departmentId || "",
        departmentName: t.departmentName || "",
        departmentIds: t.departmentIds || [],
        allDepartmentNames: t.allDepartmentNames || "",
        mainSubjectId: t.mainSubjectId || "",
        teacherGroup: t.teacherGroup || "GVVN",
      })),
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Saves grade-accurate weekly quota directly into SubjectQuota (`quotaG1`..`quotaG12`)
 * under the canonical 2-system studyProgram ("Hệ S", "Hệ I", or fallback "DEFAULT").
 */
export async function updateSubjectGradeQuotaAction(payload: {
  academicYearId: string
  campusId: string
  subjectId: string
  studyProgram: string
  grade: string
  weeklyQuota: number
}) {
  try {
    await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: [payload.campusId],
    })

    const gradeNum = extractGradeNumber(payload.grade)
    if (!gradeNum || gradeNum < 1 || gradeNum > 12) {
      return { success: false as const, error: `Mã khối "${payload.grade}" không hợp lệ (K1–K12).` }
    }

    const qVal = Math.round(Math.max(0, Number(payload.weeklyQuota || 0)) * 100) / 100
    const gradeField = `quotaG${gradeNum}`
    const studyProgram = payload.studyProgram || "DEFAULT"

    const existingQuota = await prisma.subjectQuota.findUnique({
      where: {
        subjectId_academicYearId_studyProgram: {
          subjectId: payload.subjectId,
          academicYearId: payload.academicYearId,
          studyProgram,
        },
      },
    })

    const extraUpdateFields: Record<string, number | null> = {}
    if (gradeNum === 10 || gradeNum === 11 || gradeNum === 12) {
      const tnField = `quotaG${gradeNum}TN` as const
      const xhField = `quotaG${gradeNum}XH` as const
      const prevTn = (existingQuota as Record<string, unknown> | null)?.[tnField]
      const prevXh = (existingQuota as Record<string, unknown> | null)?.[xhField]
      const tnNum = prevTn !== null && prevTn !== undefined ? Number(prevTn) || 0 : null
      const xhNum = prevXh !== null && prevXh !== undefined ? Number(prevXh) || 0 : null

      if (tnNum !== null && xhNum !== null && ((tnNum === 0 && xhNum > 0) || (xhNum === 0 && tnNum > 0))) {
        // Preserve TN vs XH elective polarity while updating the active track's quota
        extraUpdateFields[tnField] = tnNum > 0 ? qVal : 0
        extraUpdateFields[xhField] = xhNum > 0 ? qVal : 0
      } else {
        extraUpdateFields[tnField] = qVal
        extraUpdateFields[xhField] = qVal
      }
    }

    const saved = await prisma.subjectQuota.upsert({
      where: {
        subjectId_academicYearId_studyProgram: {
          subjectId: payload.subjectId,
          academicYearId: payload.academicYearId,
          studyProgram,
        },
      },
      update: {
        [gradeField]: qVal,
        ...extraUpdateFields,
      },
      create: {
        subjectId: payload.subjectId,
        academicYearId: payload.academicYearId,
        studyProgram,
        [gradeField]: qVal,
        ...extraUpdateFields,
      },
    })

    const r2 = (n: number) => Math.round(n * 100) / 100
    const quotaPrimary = r2(
      (Number(saved.quotaG1) || 0) +
        (Number(saved.quotaG2) || 0) +
        (Number(saved.quotaG3) || 0) +
        (Number(saved.quotaG4) || 0) +
        (Number(saved.quotaG5) || 0)
    )
    const quotaMiddle = r2(
      (Number(saved.quotaG6) || 0) +
        (Number(saved.quotaG7) || 0) +
        (Number(saved.quotaG8) || 0) +
        (Number(saved.quotaG9) || 0)
    )
    const g10tn = saved.quotaG10TN ?? saved.quotaG10 ?? 0
    const g10xh = saved.quotaG10XH ?? saved.quotaG10 ?? 0
    const g11tn = saved.quotaG11TN ?? saved.quotaG11 ?? 0
    const g11xh = saved.quotaG11XH ?? saved.quotaG11 ?? 0
    const g12tn = saved.quotaG12TN ?? saved.quotaG12 ?? 0
    const g12xh = saved.quotaG12XH ?? saved.quotaG12 ?? 0
    const quotaHigh = r2(
      (Number(g10tn) || 0) +
        (Number(g10xh) || 0) +
        (Number(g11tn) || 0) +
        (Number(g11xh) || 0) +
        (Number(g12tn) || 0) +
        (Number(g12xh) || 0)
    )
    await prisma.subjectQuota.update({
      where: { id: saved.id },
      data: { quotaPrimary, quotaMiddle, quotaHigh },
    })

    revalidateTimetablePaths()
    revalidatePath("/admin/subjects")
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Applies the official Sky-Line curriculum quota framework for Academic Year 2026–2027
 * (Decision No. 82/2026/QĐ-SKL dated 12/06/2026 — 40 periods/week across all grades K1–K12 for Hệ S & Hệ I).
 * Invoked only upon explicit user confirmation via the UI button.
 */
export async function applyQd82CurriculumStandardAction(payload: {
  academicYearId: string
  campusId?: string
}) {
  try {
    await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: payload.campusId ? [payload.campusId] : undefined,
    })

    const allSubjects = await prisma.subject.findMany({
      select: { id: true, subjectCode: true, subjectName: true, level: true },
    })
    const byCode = new Map<string, (typeof allSubjects)[number]>()
    for (const s of allSubjects) {
      byCode.set(String(s.subjectCode || "").trim().toUpperCase(), s)
    }

    const standardCodes = new Set(
      QD82_2026_SUBJECT_STANDARDS.map((e) => e.subjectCode.trim().toUpperCase())
    )
    let updatedSubjects = 0
    let upsertedQuotas = 0
    const missingCodes: string[] = []

    await prisma.$transaction(async (tx) => {
      for (const entry of QD82_2026_SUBJECT_STANDARDS) {
        const sub = byCode.get(entry.subjectCode.trim().toUpperCase())
        if (!sub) {
          missingCodes.push(entry.subjectCode)
          continue
        }

        const mergedLevel = mergeSubjectLevelCsv(sub.level, entry.requiredLevels)
        if (mergedLevel !== String(sub.level || "").trim()) {
          await tx.subject.update({
            where: { id: sub.id },
            data: { level: mergedLevel },
          })
        }

        for (const [program, spec] of [
          ["Hệ S", entry.heS],
          ["Hệ I", entry.heI],
        ] as const) {
          const dataFields = buildPrismaQuotaFieldsFromQd82Spec(spec)
          await tx.subjectQuota.upsert({
            where: {
              subjectId_academicYearId_studyProgram: {
                subjectId: sub.id,
                academicYearId: payload.academicYearId,
                studyProgram: program,
              },
            },
            update: dataFields,
            create: {
              subjectId: sub.id,
              academicYearId: payload.academicYearId,
              studyProgram: program,
              ...dataFields,
            },
          })
          upsertedQuotas++
        }
        updatedSubjects++
      }

      // Zero out any residual non-QĐ82 subject quotas in this academic year so no stray subject inflates 40 periods/week
      const otherSubjects = allSubjects.filter(
        (s) => !standardCodes.has(String(s.subjectCode || "").trim().toUpperCase())
      )
      if (otherSubjects.length > 0) {
        const zeroFields = buildPrismaQuotaFieldsFromQd82Spec({ grades1To9: {} })
        await tx.subjectQuota.updateMany({
          where: {
            academicYearId: payload.academicYearId,
            subjectId: { in: otherSubjects.map((s) => s.id) },
          },
          data: zeroFields,
        })
      }
    })

    revalidateTimetablePaths()
    revalidatePath("/admin/subjects")
    return {
      success: true as const,
      updatedSubjects,
      upsertedQuotas,
      missingCodes,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Saves grade-level GVVN / GVNN curriculum period split (`SubjectQuota.teacherSplitJson`)
 * and synchronizes total grade quota (`quotaG{n}` / `quotaG{n}TN` / `quotaG{n}XH`).
 */
export async function updateSubjectGradeTeacherSplitAction(payload: {
  academicYearId: string
  campusId: string
  subjectId: string
  studyProgram: string
  grade: string
  className?: string | null
  gvvnPeriods: number
  gvnnPeriods: number
}) {
  try {
    await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: [payload.campusId],
    })
    await ensureTimetableSchema()

    const gradeNum = extractGradeNumber(payload.grade)
    if (!gradeNum || gradeNum < 1 || gradeNum > 12) {
      return { success: false as const, error: `Mã khối "${payload.grade}" không hợp lệ (K1–K12).` }
    }

    const gvvn = Math.max(0, Math.round(Number(payload.gvvnPeriods || 0) * 100) / 100)
    const gvnn = Math.max(0, Math.round(Number(payload.gvnnPeriods || 0) * 100) / 100)
    const total = Math.round((gvvn + gvnn) * 100) / 100
    const studyProgram = payload.studyProgram || "DEFAULT"
    const track =
      gradeNum >= 10 && gradeNum <= 12 ? detectHighSchoolTrack(payload.className) : null
    const slotKey = track ? `quotaG${gradeNum}${track}` : `quotaG${gradeNum}`
    const baseGradeField = `quotaG${gradeNum}`

    const upserted = await prisma.subjectQuota.upsert({
      where: {
        subjectId_academicYearId_studyProgram: {
          subjectId: payload.subjectId,
          academicYearId: payload.academicYearId,
          studyProgram,
        },
      },
      update: {
        ...(track ? { [slotKey]: total } : { [baseGradeField]: total }),
      },
      create: {
        subjectId: payload.subjectId,
        academicYearId: payload.academicYearId,
        studyProgram,
        [baseGradeField]: total,
        ...(track ? { [slotKey]: total } : {}),
      },
    })

    if (typeof (prisma as any).$queryRawUnsafe === "function") {
      const existingSplitRows = (await (prisma as any)
        .$queryRawUnsafe(
          `SELECT "teacherSplitJson" FROM "SubjectQuota" WHERE "id" = ? LIMIT 1`,
          upserted.id
        )
        .catch(() => [])) as Array<{ teacherSplitJson?: string | null }>

      const currentMap = parseTeacherSplitJson(existingSplitRows[0]?.teacherSplitJson)
      if (gvvn > 0 || gvnn > 0) {
        currentMap[slotKey] = { gvvn, gvnn }
        if (track && !currentMap[baseGradeField]) {
          currentMap[baseGradeField] = { gvvn, gvnn }
        }
      } else {
        delete currentMap[slotKey]
      }
      const nextSplitJson = serializeTeacherSplitJson(currentMap)
      await (prisma as any).$executeRawUnsafe(
        `UPDATE "SubjectQuota" SET "teacherSplitJson" = ? WHERE "id" = ?`,
        nextSplitJson,
        upserted.id
      )
    }

    revalidateTimetablePaths()
    revalidatePath("/admin/subjects")
    return { success: true as const, totalWeeklyQuota: total }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Saves dual GVVN + GVNN assignments and per-teacher weekly period allocations (`weeklyPeriods`, `teacherRole`)
 * for a single `(classId, subjectId, academicYearId, semester)` without overwriting opposite-group teachers.
 */
export async function saveClassSubjectDualAssignmentAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  classId: string
  subjectId: string
  gvvnTeacherId: string
  gvvnPeriods: number | null
  gvnnTeacherId: string
  gvnnPeriods: number | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    await verifyClassesBelongToScope({
      classIds: [payload.classId],
      academicYearId: payload.academicYearId,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
      allowAnyScopeCampus: true,
      authCtx,
    })

    const semester = payload.semester === 2 ? 2 : 1
    const gvvnId = (payload.gvvnTeacherId || "").trim()
    const gvnnId = (payload.gvnnTeacherId || "").trim()

    if (gvvnId && gvnnId && gvvnId === gvnnId) {
      return {
        success: false as const,
        error: "Giáo viên Việt Nam (GVVN) và Giáo viên Nước ngoài (GVNN) không được trùng cùng một nhân sự.",
      }
    }

    const activeCheck = await assertActiveTeachers([gvvnId, gvnnId])
    if (!activeCheck.ok) {
      return { success: false as const, error: activeCheck.error }
    }

    const normPeriods = (v: number | null | undefined): number | null => {
      if (v === null || v === undefined || Number.isNaN(Number(v))) return null
      const num = Math.max(0, Math.round(Number(v) * 100) / 100)
      return num
    }
    const gvvnPeriods = normPeriods(payload.gvvnPeriods)
    const gvnnPeriods = normPeriods(payload.gvnnPeriods)

    // Load existing rows + their roles + teacher groups
    const existingRows =
      typeof (prisma as any).$queryRawUnsafe === "function"
        ? ((await (prisma as any)
            .$queryRawUnsafe(
              `SELECT ta."id", ta."teacherId", ta."weeklyPeriods", ta."teacherRole",
                      t."teacherName", t."teacherGroup"
               FROM "TeachingAssignment" ta
               LEFT JOIN "Teacher" t ON t."id" = ta."teacherId"
               WHERE ta."classId" = ? AND ta."subjectId" = ? AND ta."academicYearId" = ? AND ta."semester" = ?
               ORDER BY ta."id" ASC`,
              payload.classId,
              payload.subjectId,
              payload.academicYearId,
              semester
            )
            .catch(() => [])) as Array<{
            id: string
            teacherId: string
            weeklyPeriods?: number | null
            teacherRole?: string | null
            teacherName?: string | null
            teacherGroup?: string | null
          }>)
        : (
            await prisma.teachingAssignment.findMany({
              where: {
                classId: payload.classId,
                subjectId: payload.subjectId,
                academicYearId: payload.academicYearId,
                semester,
              },
              orderBy: { id: "asc" },
            })
          ).map((r) => ({ ...r, teacherName: null, teacherGroup: null, teacherRole: null }))

    const classifyRow = (r: {
      teacherRole?: string | null
      teacherGroup?: string | null
      teacherName?: string | null
    }): TeacherGroupCode => {
      const roleUpper = String(r.teacherRole || "").trim().toUpperCase()
      if (roleUpper === "GVNN") return "GVNN"
      if (roleUpper === "GVVN") return "GVVN"
      return resolveTeacherGroup({ teacherGroup: r.teacherGroup, teacherName: r.teacherName })
    }

    const existingGvvn = existingRows.filter((r) => classifyRow(r) === "GVVN")
    const existingGvnn = existingRows.filter((r) => classifyRow(r) === "GVNN")

    await prisma.$transaction(async (tx) => {
      const upsertSide = async (
        sideRole: TeacherGroupCode,
        targetTeacherId: string,
        targetPeriods: number | null,
        sideRows: typeof existingRows
      ) => {
        if (!targetTeacherId) {
          if (sideRows.length > 0) {
            await tx.teachingAssignment.deleteMany({
              where: { id: { in: sideRows.map((r) => r.id) } },
            })
          }
          return
        }

        let keptId: string
        if (sideRows.length > 0) {
          keptId = sideRows[0].id
          await tx.teachingAssignment.update({
            where: { id: keptId },
            data: { teacherId: targetTeacherId },
          })
          if (sideRows.length > 1) {
            await tx.teachingAssignment.deleteMany({
              where: { id: { in: sideRows.slice(1).map((r) => r.id) } },
            })
          }
        } else {
          const created = await tx.teachingAssignment.create({
            data: {
              classId: payload.classId,
              subjectId: payload.subjectId,
              teacherId: targetTeacherId,
              academicYearId: payload.academicYearId,
              semester,
            },
          })
          keptId = created.id
        }

        if (typeof (tx as any).$executeRawUnsafe === "function") {
          await (tx as any).$executeRawUnsafe(
            `UPDATE "TeachingAssignment" SET "weeklyPeriods" = ?, "teacherRole" = ? WHERE "id" = ?`,
            targetPeriods,
            sideRole,
            keptId
          )
        }
      }

      await upsertSide("GVVN", gvvnId, gvvnPeriods, existingGvvn)
      await upsertSide("GVNN", gvnnId, gvnnPeriods, existingGvnn)
    })

    revalidateTimetablePaths()
    revalidatePath("/admin/teaching-assignments")
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Updates or creates a TeachingAssignment directly in the single canonical `TeachingAssignment` table,
 * strictly scoped to `(academicYearId, semester)` and verified against class scope.
 */
export async function assignTeacherToClassSubjectAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  classId: string
  subjectId: string
  teacherId: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })

    await verifyClassesBelongToScope({
      classIds: [payload.classId],
      academicYearId: payload.academicYearId,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
      allowAnyScopeCampus: true,
      authCtx,
    })

    const semester = payload.semester === 2 ? 2 : 1

    if (payload.teacherId) {
      const activeCheck = await assertActiveTeachers([payload.teacherId])
      if (!activeCheck.ok) {
        return { success: false as const, error: activeCheck.error }
      }
    }

    await prisma.$transaction(async (tx) => {
      const existing = await tx.teachingAssignment.findMany({
        where: {
          classId: payload.classId,
          subjectId: payload.subjectId,
          academicYearId: payload.academicYearId,
          semester,
        },
        orderBy: { id: "asc" },
      })

      if (!payload.teacherId) {
        if (existing.length > 0) {
          await tx.teachingAssignment.delete({ where: { id: existing[0].id } })
        }
        return
      }

      if (existing.length > 0) {
        await tx.teachingAssignment.update({
          where: { id: existing[0].id },
          data: { teacherId: payload.teacherId },
        })
      } else {
        await tx.teachingAssignment.create({
          data: {
            classId: payload.classId,
            subjectId: payload.subjectId,
            teacherId: payload.teacherId,
            academicYearId: payload.academicYearId,
            semester,
          },
        })
      }

      // Synchronize unassigned primary AND alternating (luân phiên) slots on DRAFT versions of this class
      if (
        typeof tx.teacher?.findUnique === "function" &&
        typeof tx.timetableVersion?.findMany === "function" &&
        typeof tx.timetableSlot?.updateMany === "function"
      ) {
        const [teacherRow, subRow, draftVersions] = await Promise.all([
          tx.teacher.findUnique({
            where: { id: payload.teacherId },
            select: { id: true, teacherCode: true, teacherName: true },
          }),
          typeof tx.subject?.findUnique === "function"
            ? tx.subject.findUnique({
                where: { id: payload.subjectId },
                select: { id: true, subjectCode: true, subjectName: true },
              })
            : Promise.resolve(null),
          tx.timetableVersion.findMany({
            where: {
              academicYearId: payload.academicYearId,
              semester,
              campusId: payload.campusId,
              status: "DRAFT",
            },
            select: { id: true },
          }),
        ])

        const draftVersionIds = draftVersions.map((v) => v.id)
        if (teacherRow && draftVersionIds.length > 0) {
          await tx.timetableSlot.updateMany({
            where: {
              versionId: { in: draftVersionIds },
              classId: payload.classId,
              subjectId: payload.subjectId,
              teacherId: null,
              status: "ACTIVE",
            },
            data: {
              teacherId: teacherRow.id,
              teacherName: teacherRow.teacherName,
            },
          })

          const altOrConditions: Array<Record<string, unknown>> = [
            { altSubjectId: payload.subjectId },
          ]
          if (subRow?.subjectName) {
            altOrConditions.push({ altSubjectName: subRow.subjectName })
          }
          if (subRow?.subjectCode) {
            altOrConditions.push({ altSubjectName: subRow.subjectCode })
          }

          await tx.timetableSlot.updateMany({
            where: {
              versionId: { in: draftVersionIds },
              classId: payload.classId,
              altTeacherId: null,
              status: "ACTIVE",
              OR: altOrConditions as any,
            },
            data: {
              altSubjectId: payload.subjectId,
              altTeacherId: teacherRow.id,
              altTeacherCode: teacherRow.teacherCode || null,
              altTeacherName: teacherRow.teacherName,
            },
          })
        }
      }
    })

    revalidateTimetablePaths()
    revalidatePath("/admin/teaching-assignments")
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// 4. XẾP THỜI KHÓA BIỂU (/admin/thoi-khoa-bieu/xep-lich)
// ============================================================================
export async function getTimetableSchedulerPageAction(filters: TimetableFilterParams = {}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      includeLienCapLookup: false,
      loadExternalActiveSlots: true,
    })

    // Load across ALL permitted campuses of the active Bộ thời khóa biểu
    // so multi-campus / select-all / single-campus filtering never drops other campuses' slots!
    const scopeClasses = ws.fullScopeAllCampusesClasses
    const classIds = scopeClasses.map((c) => c.id)

    const [
      subjectQuotas,
      teachingAssignments,
      ctqtAssignments,
      versionSlotsRaw,
      specialAssignments,
      allYearTeacherCampusRows,
    ] = await Promise.all([
      prisma.subjectQuota.findMany({ where: { academicYearId: ws.selectedYearId } }),
      classIds.length > 0
        ? prisma.teachingAssignment.findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              classId: { in: classIds },
            },
          })
        : Promise.resolve([]),
      classIds.length > 0
        ? prisma.ctqtTeachingAssignment
            .findMany({
              where: {
                academicYearId: ws.selectedYearId,
                semester: ws.semester,
                classId: { in: classIds },
                status: "ACTIVE",
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      ws.selectedVersion && classIds.length > 0
        ? prisma.timetableSlot.findMany({
            where: {
              versionId: ws.selectedVersion.id,
              classId: { in: classIds },
              status: "ACTIVE",
            },
          })
        : Promise.resolve([]),
      fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, classIds),
      prisma.teachingAssignment
        .findMany({
          where: {
            academicYearId: ws.selectedYearId,
            semester: ws.semester,
          },
          select: {
            teacherId: true,
            class: { select: { campus: { select: { campusCode: true } } } },
          },
        })
        .catch(() => []),
    ])

    const teacherCampusCodes: Record<string, string[]> = {}
    const teacherCampusSetMap = new Map<string, Set<string>>()
    for (const row of allYearTeacherCampusRows) {
      const code = String(row.class?.campus?.campusCode || "").trim()
      if (!row.teacherId || !code) continue
      if (!teacherCampusSetMap.has(row.teacherId)) {
        teacherCampusSetMap.set(row.teacherId, new Set())
      }
      teacherCampusSetMap.get(row.teacherId)!.add(code)
    }
    const campusCodeById = new Map(
      (ws.allCampuses || []).map((cp) => [
        cp.id,
        String(cp.campusCode || cp.campusName || "").trim(),
      ])
    )
    for (const ext of ws.externalActiveSlots || []) {
      const tid = ext.slot.teacherId
      const code = campusCodeById.get(ext.campusId) || ""
      if (tid && code) {
        if (!teacherCampusSetMap.has(tid)) teacherCampusSetMap.set(tid, new Set())
        teacherCampusSetMap.get(tid)!.add(code)
      }
    }
    for (const [tid, cset] of teacherCampusSetMap.entries()) {
      teacherCampusCodes[tid] = Array.from(cset).sort()
    }

    const rawSlots = versionSlotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    const quotaItems = reconcileQuotasAndAssignments({
      classes: scopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: rawSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const hydrated = hydrateSlotsFromAssignments({
      slots: rawSlots,
      quotaItems,
      subjects: ws.subjects,
      mode: "FILL_MISSING",
    })
    const slots = hydrated.slots

    const teachersById = new Map(ws.teachers.map((t) => [t.id, t]))
    const campusName = formatCampusDisplayName(ws.selectedCampusObj)
    const validationReport = validateTimetable({
      slots,
      config: ws.config,
      campusId: ws.selectedCampusId,
      campusName,
      classes: scopeClasses,
      teachersById,
      quotaItems,
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: ws.externalActiveSlots,
    })

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      campusName,
      campusFilteredScopeClasses: ws.campusAllScopeClasses.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        level: c.level,
        educationSystem: c.educationSystem || "",
        homeroomTeacherId: c.homeroomTeacherId || "",
        campusId: c.campusId || "",
      })),
      allScopeClasses: scopeClasses.map((c) => ({
        id: c.id,
        className: c.className,
        grade: c.grade,
        level: c.level,
        educationSystem: c.educationSystem || "",
        homeroomTeacherId: c.homeroomTeacherId || "",
        campusId: c.campusId || "",
      })),
      config: ws.config,
      selectedVersion: ws.selectedVersion
        ? {
            id: ws.selectedVersion.id,
            code: ws.selectedVersion.code,
            name: ws.selectedVersion.name,
            status: ws.selectedVersion.status,
            revision: ws.selectedVersion.revision,
            baseVersionId: ws.selectedVersion.baseVersionId,
            effectiveFrom: ws.selectedVersion.effectiveFrom,
            effectiveTo: ws.selectedVersion.effectiveTo,
            reviewComment: ws.selectedVersion.reviewComment,
          }
        : null,
      slots,
      autoHydratedCount: hydrated.updatedCount,
      autoHydratedAltCount: hydrated.filledAltCount,
      quotaItems,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      validationReport,
      subjects: ws.subjects.map((s) => ({
        id: s.id,
        subjectCode: s.subjectCode || "",
        subjectName: s.subjectName,
      })),
      departments: ws.departments,
      teachers: ws.teachers.map((t) => ({
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusId: t.campusId || "",
        departmentId: t.departmentId || "",
        departmentName: t.departmentName || "",
        departmentIds: t.departmentIds || [],
        allDepartmentNames: t.allDepartmentNames || "",
        mainSubjectId: t.mainSubjectId || "",
      })),
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: ws.externalActiveSlots,
      teacherCampusCodes,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function createTimetableVersionAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  name: string
  effectiveFrom?: string | null
  effectiveTo?: string | null
  cloneFromVersionId?: string | null
  applyRememberedSetup?: boolean
  notes?: string | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canCreate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    if (!payload.name.trim()) {
      return { success: false as const, error: "Tên phiên bản / phương án không được để trống." }
    }

    const existingVersions = await prisma.timetableVersion.findMany({
      where: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
      },
      orderBy: { versionNumber: "desc" },
    })

    const nextVerNum = (existingVersions[0]?.versionNumber || 0) + 1
    const campus = await prisma.campus.findUnique({ where: { id: payload.campusId } })
    const campusTag = (campus?.campusCode || campus?.campusName || "CS").replace(/\s+/g, "")
    const code = `TKB-${campusTag}-${payload.scopeGroup}-HK${payload.semester}-V${nextVerNum}-${Date.now()
      .toString(36)
      .slice(-4)
      .toUpperCase()}`

    // Pre-fetch scope config & classes when initializing from remembered Bộ TKB setup
    const shouldApplyRemembered =
      !payload.cloneFromVersionId && payload.applyRememberedSetup !== false
    const [configRow, campusClassesRaw, allTeachersRaw, scopeAssignments] = shouldApplyRemembered
      ? await Promise.all([
          prisma.timetableConfig.findFirst({
            where: {
              academicYearId: payload.academicYearId,
              semester: payload.semester,
              campusId: payload.campusId,
              scopeGroup: payload.scopeGroup,
            },
          }),
          prisma.class.findMany({
            where: {
              academicYearId: payload.academicYearId,
              campusId: payload.campusId,
              status: "ACTIVE",
            },
          }),
          prisma.teacher.findMany({
            where: { status: "ACTIVE" },
            select: { id: true, teacherName: true },
          }),
          prisma.teachingAssignment.findMany({
            where: {
              academicYearId: payload.academicYearId,
              semester: payload.semester,
            },
          }),
        ])
      : [null, [], [], []]

    const created = await prisma.$transaction(async (tx) => {
      const ver = await tx.timetableVersion.create({
        data: {
          code,
          name: payload.name.trim(),
          academicYearId: payload.academicYearId,
          semester: payload.semester,
          scopeGroup: payload.scopeGroup,
          campusId: payload.campusId,
          levelCode: "ALL",
          versionNumber: nextVerNum,
          status: "DRAFT",
          effectiveFrom: payload.effectiveFrom || null,
          effectiveTo: payload.effectiveTo || null,
          baseVersionId: payload.cloneFromVersionId || null,
          notes: payload.notes || null,
          createdById: authCtx.actorId,
          createdByName: authCtx.actorName,
        },
      })

      if (payload.cloneFromVersionId) {
        const sourceVer = await tx.timetableVersion.findUnique({
          where: { id: payload.cloneFromVersionId },
        })
        if (sourceVer && sourceVer.campusId === payload.campusId) {
          const sourceSlots = await tx.timetableSlot.findMany({
            where: { versionId: sourceVer.id, status: "ACTIVE" },
          })
          if (sourceSlots.length > 0) {
            await createManySlotsChunked(
              tx,
              sourceSlots.map((s) => ({
                versionId: ver.id,
                academicYearId: ver.academicYearId,
                semester: ver.semester,
                campusId: ver.campusId,
                level: s.level,
                grade: s.grade,
                classId: s.classId,
                className: s.className,
                dayOfWeek: s.dayOfWeek,
                session: s.session,
                periodNumber: s.periodNumber,
                subjectId: s.subjectId,
                subjectName: s.subjectName,
                teacherId: s.teacherId,
                teacherName: s.teacherName,
                roomId: s.roomId,
                roomCode: s.roomCode,
                roomName: s.roomName,
                coTeacherId: s.coTeacherId,
                coTeacherCode: s.coTeacherCode,
                coTeacherName: s.coTeacherName,
                assistantTeacherId: s.assistantTeacherId,
                assistantTeacherCode: s.assistantTeacherCode,
                assistantTeacherName: s.assistantTeacherName,
                weekType: s.weekType,
                altSubjectId: s.altSubjectId,
                altSubjectName: s.altSubjectName,
                altTeacherId: s.altTeacherId,
                altTeacherCode: s.altTeacherCode,
                altTeacherName: s.altTeacherName,
                altRoomId: s.altRoomId,
                altRoomName: s.altRoomName,
                isLocked: s.isLocked,
                blockGroupId: s.blockGroupId,
                colorCode: s.colorCode,
                notes: s.notes,
                updatedById: authCtx.actorId,
              }))
            )
          }
        }
      } else if (shouldApplyRemembered && campus) {
        const parsedCfg = parseTimetableConfigRow(configRow, {
          academicYearId: payload.academicYearId,
          semester: payload.semester,
          campusId: payload.campusId,
          scopeGroup: payload.scopeGroup,
        })
        const scopeClasses = campusClassesRaw.filter((c) =>
          doesClassBelongToScope(c, campus, payload.scopeGroup, "ALL")
        )
        if (parsedCfg.fixedSlots.length > 0 && scopeClasses.length > 0) {
          const teacherNameById = new Map(allTeachersRaw.map((t) => [t.id, t.teacherName]))
          const assignMap = new Map<string, string>()
          for (const a of scopeAssignments) {
            if (a.classId && a.subjectId && a.teacherId) {
              assignMap.set(`${a.classId}::${a.subjectId}`, a.teacherId)
            }
          }

          const seedRows: Array<any> = []
          const seenCell = new Set<string>()
          for (const fr of parsedCfg.fixedSlots) {
            for (const cls of scopeClasses) {
              if (
                fr.appliesToGrades &&
                fr.appliesToGrades.length > 0 &&
                !fr.appliesToGrades.includes(cls.grade)
              ) {
                continue
              }
              const cellKey = `${cls.id}::${fr.dayOfWeek}::${fr.session}::${fr.periodNumber}`
              if (seenCell.has(cellKey)) continue
              seenCell.add(cellKey)

              let tId: string | null = null
              if (fr.assignHomeroomTeacher) {
                tId =
                  String(cls.homeroomTeacherId || "")
                    .split(",")[0]
                    ?.trim() || null
              } else if (fr.subjectId) {
                tId = assignMap.get(`${cls.id}::${fr.subjectId}`) || null
              }

              seedRows.push({
                versionId: ver.id,
                academicYearId: ver.academicYearId,
                semester: ver.semester,
                campusId: ver.campusId,
                level: cls.level,
                grade: cls.grade,
                classId: cls.id,
                className: cls.className,
                dayOfWeek: fr.dayOfWeek,
                session: fr.session,
                periodNumber: Number(fr.periodNumber),
                subjectId: fr.subjectId || null,
                subjectName: fr.subjectName,
                teacherId: tId,
                teacherName: tId ? teacherNameById.get(tId) || null : null,
                weekType: fr.weekType || "ALL",
                isLocked: true,
                colorCode: "#F0FDFA",
                updatedById: authCtx.actorId,
              })
            }
          }

          if (seedRows.length > 0) {
            await createManySlotsChunked(tx, seedRows)
          }
        }
      }

      return ver
    })

    await appendAuditLog({
      versionId: created.id,
      campusId: payload.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "CREATE_DRAFT",
      summary: `Tạo bản nháp "${created.name}" (${created.code})${payload.cloneFromVersionId ? " sao chép từ phiên bản nền" : ""}`,
    })

    revalidateTimetablePaths()
    return { success: true as const, version: created }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Saves or updates a remembered FixedSlotRule in `TimetableConfig` of the active Bộ thời khóa biểu
 * directly from the drag-and-drop / bulk-apply scheduler workspace.
 */
export async function saveScopeFixedSlotRuleAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  rule: {
    subjectId: string
    subjectCode?: string
    subjectName: string
    dayOfWeek: DayOfWeekCode
    session: "MORNING" | "AFTERNOON"
    periodNumber: number
    appliesToGrades?: string[]
    assignHomeroomTeacher: boolean
    weekType?: "ALL" | "EVEN" | "ODD"
  }
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    const existingRow = await prisma.timetableConfig.findFirst({
      where: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
      },
    })

    const parsed = parseTimetableConfigRow(existingRow, {
      academicYearId: payload.academicYearId,
      semester: payload.semester,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
    })

    const gradesSorted = (payload.rule.appliesToGrades || []).slice().sort()
    const gradesKey = gradesSorted.join(",")

    const filteredFixed = parsed.fixedSlots.filter((f) => {
      const fGradesKey = (f.appliesToGrades || []).slice().sort().join(",")
      const sameSlotAndTarget =
        f.dayOfWeek === payload.rule.dayOfWeek &&
        f.session === payload.rule.session &&
        Number(f.periodNumber) === Number(payload.rule.periodNumber) &&
        (fGradesKey === gradesKey || fGradesKey === "" || gradesKey === "")
      return !sameSlotAndTarget
    })

    const nextRule: FixedSlotRule = {
      id: `FX_${Date.now().toString(36).toUpperCase()}`,
      label: `${payload.rule.subjectName} (${SHORT_DAY_LABELS[payload.rule.dayOfWeek]} ${
        payload.rule.session === "MORNING" ? "Sáng" : "Chiều"
      } T${payload.rule.periodNumber})`,
      subjectId: payload.rule.subjectId,
      subjectCode: payload.rule.subjectCode,
      subjectName: payload.rule.subjectName,
      dayOfWeek: payload.rule.dayOfWeek,
      session: payload.rule.session,
      periodNumber: Number(payload.rule.periodNumber),
      appliesToGrades: gradesSorted.length > 0 ? gradesSorted : undefined,
      assignHomeroomTeacher: payload.rule.assignHomeroomTeacher,
      weekType: payload.rule.weekType || "ALL",
    }

    const nextFixedSlots = [...filteredFixed, nextRule]

    await prisma.timetableConfig.upsert({
      where: {
        academicYearId_semester_campusId_scopeGroup_levelCode: {
          academicYearId: payload.academicYearId,
          semester: payload.semester,
          campusId: payload.campusId,
          scopeGroup: payload.scopeGroup,
          levelCode: "ALL",
        },
      },
      update: {
        fixedSlotsJson: JSON.stringify(nextFixedSlots),
        updatedById: authCtx.actorId,
        updatedByName: authCtx.actorName,
      },
      create: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
        levelCode: "ALL",
        workingDaysJson: JSON.stringify(parsed.workingDays),
        morningPeriods: parsed.morningPeriods,
        afternoonPeriods: parsed.afternoonPeriods,
        periodTimesJson: JSON.stringify(parsed.periodTimes),
        cycleWeeks: parsed.cycleWeeks,
        cycleAnchorDate: parsed.cycleAnchorDate,
        fixedSlotsJson: JSON.stringify(nextFixedSlots),
        blockRulesJson: JSON.stringify(parsed.blockRules),
        limitsAndPrioritiesJson: JSON.stringify(parsed.limitsAndPriorities),
        updatedById: authCtx.actorId,
        updatedByName: authCtx.actorName,
      },
    })

    await appendAuditLog({
      campusId: payload.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "REMEMBER_SCOPE_FIXED_SLOT",
      summary: `Ghi nhớ quy tắc cố định "${nextRule.label}" cho Bộ TKB ${payload.scopeGroup}`,
      afterJson: nextRule,
    })

    revalidateTimetablePaths()
    return { success: true as const, fixedSlots: nextFixedSlots }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function removeScopeFixedSlotRuleAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  ruleId: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    const existingRow = await prisma.timetableConfig.findFirst({
      where: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
      },
    })
    if (!existingRow) {
      return { success: true as const, fixedSlots: [] as FixedSlotRule[] }
    }

    const parsed = parseTimetableConfigRow(existingRow, {
      academicYearId: payload.academicYearId,
      semester: payload.semester,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
    })
    const nextFixedSlots = parsed.fixedSlots.filter((f) => f.id !== payload.ruleId)

    await prisma.timetableConfig.update({
      where: { id: existingRow.id },
      data: {
        fixedSlotsJson: JSON.stringify(nextFixedSlots),
        updatedById: authCtx.actorId,
        updatedByName: authCtx.actorName,
      },
    })

    revalidateTimetablePaths()
    return { success: true as const, fixedSlots: nextFixedSlots }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Atomic batch save of slots for a DRAFT version with:
 * - Server-side class scope verification (blocks cross-campus/cross-scope writes)
 * - Optimistic concurrency check on `expectedRevision` (prevents 2 users overwriting each other)
 * - Prefetch ID/code normalization + batch insert inside `prisma.$transaction`
 */
export async function saveDraftSlotsBatchAction(payload: {
  versionId: string
  expectedRevision: number
  scopedClassIds: string[]
  slots: SlotRecord[]
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
    })
    await ensureTimetableSchema()

    const version = await verifyEditableVersion(authCtx, payload.versionId, payload.expectedRevision)
    const scopeGroup = version.scopeGroup as ManageableScopeGroup

    const allTargetClassIds = Array.from(
      new Set([...payload.scopedClassIds, ...payload.slots.map((s) => s.classId)].filter(Boolean))
    )

    const verifiedClassesMap = await verifyClassesBelongToScope({
      classIds: allTargetClassIds,
      academicYearId: version.academicYearId,
      campusId: version.campusId,
      scopeGroup,
      allowAnyScopeCampus: true,
      authCtx,
    })

    const verifiedClassesList = Array.from(verifiedClassesMap.values())
    const targetCampusIds = Array.from(
      new Set([version.campusId, ...verifiedClassesList.map((c) => c.campusId)].filter(Boolean))
    )

    const activeSlotsTeacherCheck = await assertActiveTeachers(
      (payload.slots || []).map((s) => s.teacherId)
    )
    if (!activeSlotsTeacherCheck.ok) {
      return { success: false as const, error: activeSlotsTeacherCheck.error }
    }

    // Prefetch subjects, teachers, rooms, and assignments once (0 N+1 queries)
    const [subjects, teachers, rooms, subjectQuotas, teachingAssignments, ctqtAssignments, specialAssignments] =
      await Promise.all([
        prisma.subject.findMany({ select: { id: true, subjectCode: true, subjectName: true } }),
        prisma.teacher.findMany({ where: { status: "ACTIVE" }, select: { id: true, teacherCode: true, teacherName: true } }),
        prisma.timetableRoom.findMany({
          where: { campusId: { in: targetCampusIds }, status: "ACTIVE" },
          select: { id: true, roomCode: true, roomName: true },
        }),
        typeof prisma.subjectQuota?.findMany === "function"
          ? prisma.subjectQuota
              .findMany({ where: { academicYearId: version.academicYearId } })
              .catch(() => [])
          : Promise.resolve([]),
        allTargetClassIds.length > 0 && typeof prisma.teachingAssignment?.findMany === "function"
          ? prisma.teachingAssignment
              .findMany({
                where: {
                  academicYearId: version.academicYearId,
                  semester: version.semester,
                  classId: { in: allTargetClassIds },
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
        allTargetClassIds.length > 0 && typeof prisma.ctqtTeachingAssignment?.findMany === "function"
          ? prisma.ctqtTeachingAssignment
              .findMany({
                where: {
                  academicYearId: version.academicYearId,
                  semester: version.semester,
                  classId: { in: allTargetClassIds },
                  status: "ACTIVE",
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
        fetchSpecialAssignmentsForScope(version.academicYearId, version.semester, allTargetClassIds),
      ])

    const quotaItemsForSave =
      verifiedClassesList.length > 0
        ? reconcileQuotasAndAssignments({
            classes: verifiedClassesList,
            subjects,
            teachers,
            subjectQuotas,
            teachingAssignments,
            ctqtAssignments,
            specialAssignments,
            scheduledSlots: payload.slots,
          })
        : []

    const hydratedInput =
      quotaItemsForSave.length > 0
        ? hydrateSlotsFromAssignments({
            slots: payload.slots,
            quotaItems: quotaItemsForSave,
            subjects,
            mode: "FILL_MISSING",
          }).slots
        : payload.slots

    const { subjectById, subjectByCodeOrName } = buildSubjectLookupMaps(subjects)
    const teacherById = new Map(teachers.map((t) => [t.id, t]))
    const roomById = new Map(rooms.map((r) => [r.id, r]))

    const normalizedRows = hydratedInput
      .filter((s) => s.classId && (s.subjectId || s.subjectName || s.teacherId))
      .map((s) => {
        const cls = verifiedClassesMap.get(s.classId)!
        const sub =
          (s.subjectId ? subjectById.get(s.subjectId) : undefined) ||
          (s.subjectName ? subjectByCodeOrName.get(s.subjectName.trim().toUpperCase()) : undefined)
        const altSub =
          (s.altSubjectId ? subjectById.get(s.altSubjectId) : undefined) ||
          (s.altSubjectName
            ? subjectByCodeOrName.get(s.altSubjectName.trim().toUpperCase())
            : undefined)
        const tPrimary = s.teacherId ? teacherById.get(s.teacherId) : undefined
        const tCo = s.coTeacherId ? teacherById.get(s.coTeacherId) : undefined
        const tAss = s.assistantTeacherId ? teacherById.get(s.assistantTeacherId) : undefined
        const tAlt = s.altTeacherId ? teacherById.get(s.altTeacherId) : undefined
        const rm = s.roomId ? roomById.get(s.roomId) : undefined

        return {
          versionId: version.id,
          academicYearId: version.academicYearId,
          semester: version.semester,
          campusId: cls.campusId || version.campusId,
          level: cls.level,
          grade: cls.grade,
          classId: cls.id,
          className: cls.className,
          dayOfWeek: s.dayOfWeek,
          session: s.session || "MORNING",
          periodNumber: Number(s.periodNumber || 1),
          subjectId: sub?.id || s.subjectId || null,
          subjectName: sub?.subjectName || s.subjectName || null,
          teacherId: tPrimary?.id || s.teacherId || null,
          teacherName: tPrimary?.teacherName || s.teacherName || null,
          roomId: rm?.id || s.roomId || null,
          roomCode: rm?.roomCode || s.roomCode || null,
          roomName: rm?.roomName || s.roomName || null,
          coTeacherId: tCo?.id || s.coTeacherId || null,
          coTeacherCode: tCo?.teacherCode || s.coTeacherCode || null,
          coTeacherName: tCo?.teacherName || s.coTeacherName || null,
          assistantTeacherId: tAss?.id || s.assistantTeacherId || null,
          assistantTeacherCode: tAss?.teacherCode || s.assistantTeacherCode || null,
          assistantTeacherName: tAss?.teacherName || s.assistantTeacherName || null,
          weekType: s.weekType || "ALL",
          altSubjectId: altSub?.id || s.altSubjectId || null,
          altSubjectName: altSub?.subjectName || s.altSubjectName || null,
          altTeacherId: tAlt?.id || s.altTeacherId || null,
          altTeacherCode: tAlt?.teacherCode || s.altTeacherCode || null,
          altTeacherName: tAlt?.teacherName || s.altTeacherName || null,
          altRoomId: s.altRoomId || null,
          altRoomName: s.altRoomName || null,
          isLocked: Boolean(s.isLocked),
          blockGroupId: s.blockGroupId || null,
          colorCode: s.colorCode || "#F0FDFA",
          notes: s.notes || null,
          updatedById: authCtx.actorId,
        }
      })

    const txResult = await prisma.$transaction(async (tx) => {
      const bumped = await tx.timetableVersion.updateMany({
        where: {
          id: version.id,
          status: "DRAFT",
          revision: payload.expectedRevision,
        },
        data: {
          revision: { increment: 1 },
          updatedAt: new Date(),
        },
      })

      if (bumped.count === 0) {
        throw new TimetableAccessError(
          "Dữ liệu bản nháp vừa được cập nhật bởi người dùng khác. Vui lòng tải lại để tránh ghi đè.",
          "CONFLICT"
        )
      }

      if (allTargetClassIds.length > 0) {
        await tx.timetableSlot.deleteMany({
          where: {
            versionId: version.id,
            classId: { in: allTargetClassIds },
          },
        })
      }

      if (normalizedRows.length > 0) {
        await createManySlotsChunked(tx, normalizedRows)
      }

      const updatedVer = await tx.timetableVersion.findUnique({ where: { id: version.id } })
      return { newRevision: updatedVer?.revision || payload.expectedRevision + 1 }
    })

    await appendAuditLog({
      versionId: version.id,
      campusId: version.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "BATCH_SAVE_SLOTS",
      summary: `Lưu ${normalizedRows.length} tiết trên ${allTargetClassIds.length} lớp (revision -> ${txResult.newRevision})`,
    })

    revalidateTimetablePaths()
    return {
      success: true as const,
      savedCount: normalizedRows.length,
      newRevision: txResult.newRevision,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Explicitly synchronizes primary (`teacherId`) and alternating (`altTeacherId` on `Luân phiên`)
 * teachers across all slots of a DRAFT version from `Phân công giảng dạy` (`TeachingAssignment` / `CTQT` / `Môn đặc thù`).
 */
export async function syncDraftTeachersFromAssignmentsAction(payload: {
  versionId: string
  expectedRevision: number
  mode?: "FILL_MISSING" | "SYNC_ALL_ASSIGNED"
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
    })
    await ensureTimetableSchema()

    const version = await verifyEditableVersion(authCtx, payload.versionId, payload.expectedRevision)
    const ws = await loadScopedWorkspaceContext(
      {
        academicYearId: version.academicYearId,
        semester: version.semester,
        scopeGroup: version.scopeGroup as ManageableScopeGroup,
        campusId: "ALL",
        versionId: version.id,
      },
      authCtx
    )

    const scopeClasses = ws.fullScopeAllCampusesClasses
    const classIds = scopeClasses.map((c) => c.id)

    const [subjectQuotas, teachingAssignments, ctqtAssignments, currentSlotsRaw, specialAssignments] =
      await Promise.all([
        prisma.subjectQuota.findMany({ where: { academicYearId: version.academicYearId } }),
        classIds.length > 0
          ? prisma.teachingAssignment.findMany({
              where: {
                academicYearId: version.academicYearId,
                semester: version.semester,
                classId: { in: classIds },
              },
            })
          : Promise.resolve([]),
        classIds.length > 0
          ? prisma.ctqtTeachingAssignment
              .findMany({
                where: {
                  academicYearId: version.academicYearId,
                  semester: version.semester,
                  classId: { in: classIds },
                  status: "ACTIVE",
                },
              })
              .catch(() => [])
          : Promise.resolve([]),
        classIds.length > 0
          ? prisma.timetableSlot.findMany({
              where: {
                versionId: version.id,
                classId: { in: classIds },
                status: "ACTIVE",
              },
            })
          : Promise.resolve([]),
        fetchSpecialAssignmentsForScope(version.academicYearId, version.semester, classIds),
      ])

    const currentSlots = currentSlotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    const quotaItems = reconcileQuotasAndAssignments({
      classes: scopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: currentSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const syncMode = payload.mode || "FILL_MISSING"
    const hydrated = hydrateSlotsFromAssignments({
      slots: currentSlots,
      quotaItems,
      subjects: ws.subjects,
      mode: syncMode,
    })

    const saveRes = await saveDraftSlotsBatchAction({
      versionId: version.id,
      expectedRevision: payload.expectedRevision,
      scopedClassIds: classIds,
      slots: hydrated.slots,
    })

    if (!saveRes.success) return saveRes

    await appendAuditLog({
      versionId: version.id,
      campusId: version.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "SYNC_TEACHERS_FROM_ASSIGNMENTS",
      summary: `Đồng bộ GV từ Phân công giảng dạy (${hydrated.filledPrimaryCount} tiết chính, ${hydrated.filledAltCount} tiết luân phiên)`,
    })

    return {
      success: true as const,
      newRevision: saveRes.newRevision,
      updatedCount: hydrated.updatedCount,
      filledPrimaryCount: hydrated.filledPrimaryCount,
      filledAltCount: hydrated.filledAltCount,
      slots: hydrated.slots,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Synchronizes all DRAFT timetable versions in the selected scope `(academicYearId, semester, campusId, scopeGroup)`
 * from `Phân công giảng dạy` (`TeachingAssignment` + `CtqtTeachingAssignment` + `SpecialTeachingAssignment` + `GVCN`).
 */
export async function syncScopeDraftsFromAssignmentsAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_QUOTA",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    const ws = await loadScopedWorkspaceContext(
      {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        scopeGroup: payload.scopeGroup,
      },
      authCtx
    )

    const allowedScopeCampusIds = (
      ws.catalog.campusesByScope[ws.selectedScopeGroup] || []
    ).map((c) => c.id)

    const draftVersions = await prisma.timetableVersion.findMany({
      where: {
        academicYearId: ws.selectedYearId,
        semester: ws.semester,
        campusId: {
          in:
            allowedScopeCampusIds.length > 0
              ? allowedScopeCampusIds
              : ws.selectedCampusIds,
        },
        scopeGroup: ws.selectedScopeGroup,
        status: "DRAFT",
      },
      select: { id: true, code: true, revision: true },
    })

    const scopeClasses = ws.campusAllScopeClasses
    const classIds = scopeClasses.map((c) => c.id)

    if (draftVersions.length === 0 || classIds.length === 0) {
      revalidateTimetablePaths()
      return {
        success: true as const,
        versionCount: draftVersions.length,
        updatedCount: 0,
        filledPrimaryCount: 0,
        filledAltCount: 0,
      }
    }

    const [subjectQuotas, teachingAssignments, ctqtAssignments, specialAssignments] =
      await Promise.all([
        prisma.subjectQuota.findMany({ where: { academicYearId: ws.selectedYearId } }),
        prisma.teachingAssignment.findMany({
          where: {
            academicYearId: ws.selectedYearId,
            semester: ws.semester,
            classId: { in: classIds },
          },
        }),
        prisma.ctqtTeachingAssignment
          .findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              classId: { in: classIds },
              status: "ACTIVE",
            },
          })
          .catch(() => []),
        fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, classIds),
      ])

    let totalUpdated = 0
    let totalPrimary = 0
    let totalAlt = 0

    for (const ver of draftVersions) {
      const currentSlotsRaw = await prisma.timetableSlot.findMany({
        where: {
          versionId: ver.id,
          classId: { in: classIds },
          status: "ACTIVE",
        },
      })
      if (currentSlotsRaw.length === 0) continue

      const currentSlots = currentSlotsRaw.map((s) =>
        mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
      )
      const rawById = new Map(currentSlotsRaw.map((s) => [s.id, s]))

      const quotaItems = reconcileQuotasAndAssignments({
        classes: scopeClasses,
        subjects: ws.subjects,
        teachers: ws.teachers,
        subjectQuotas,
        teachingAssignments,
        ctqtAssignments,
        specialAssignments,
        scheduledSlots: currentSlots,
        cycleWeeks: ws.config.cycleWeeks,
      })

      const hydrated = hydrateSlotsFromAssignments({
        slots: currentSlots,
        quotaItems,
        subjects: ws.subjects,
        mode: "FILL_MISSING",
      })

      if (hydrated.updatedCount === 0) continue

      await prisma.$transaction(async (tx) => {
        for (const s of hydrated.slots) {
          if (!s.id) continue
          const orig = rawById.get(s.id)
          if (!orig) continue
          const diff =
            orig.subjectId !== (s.subjectId || null) ||
            orig.teacherId !== (s.teacherId || null) ||
            orig.teacherName !== (s.teacherName || null) ||
            orig.coTeacherId !== (s.coTeacherId || null) ||
            orig.altSubjectId !== (s.altSubjectId || null) ||
            orig.altTeacherId !== (s.altTeacherId || null) ||
            orig.altTeacherName !== (s.altTeacherName || null)
          if (!diff) continue

          await tx.timetableSlot.update({
            where: { id: s.id },
            data: {
              subjectId: s.subjectId || orig.subjectId,
              teacherId: s.teacherId || null,
              teacherName: s.teacherName || null,
              coTeacherId: s.coTeacherId || null,
              coTeacherCode: s.coTeacherCode || null,
              coTeacherName: s.coTeacherName || null,
              altSubjectId: s.altSubjectId || null,
              altSubjectName: s.altSubjectName || null,
              altTeacherId: s.altTeacherId || null,
              altTeacherCode: s.altTeacherCode || null,
              altTeacherName: s.altTeacherName || null,
              updatedById: authCtx.actorId,
            },
          })
        }

        await tx.timetableVersion.update({
          where: { id: ver.id },
          data: {
            revision: { increment: 1 },
            updatedAt: new Date(),
          },
        })
      })

      totalUpdated += hydrated.updatedCount
      totalPrimary += hydrated.filledPrimaryCount
      totalAlt += hydrated.filledAltCount
    }

    revalidateTimetablePaths()
    return {
      success: true as const,
      versionCount: draftVersions.length,
      updatedCount: totalUpdated,
      filledPrimaryCount: totalPrimary,
      filledAltCount: totalAlt,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Safe "Xóa dữ liệu bản nháp" — replaces destructive global Reset.
 * Strictly blocked on APPROVED / PUBLISHED / PENDING_APPROVAL versions.
 */
export async function clearDraftVersionSlotsAction(payload: {
  versionId: string
  expectedRevision: number
  keepLockedSlots: boolean
  scopedClassIds?: string[]
  confirmVersionCode: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_SCHEDULE",
    })
    await ensureTimetableSchema()

    const version = await verifyEditableVersion(authCtx, payload.versionId, payload.expectedRevision)

    if (payload.confirmVersionCode.trim() !== version.code) {
      return {
        success: false as const,
        error: `Mã xác nhận không khớp với mã bản nháp "${version.code}".`,
      }
    }

    if (payload.scopedClassIds && payload.scopedClassIds.length > 0) {
      await verifyClassesBelongToScope({
        classIds: payload.scopedClassIds,
        academicYearId: version.academicYearId,
        campusId: version.campusId,
        scopeGroup: version.scopeGroup as ManageableScopeGroup,
        allowAnyScopeCampus: true,
        authCtx,
      })
    }

    const res = await prisma.$transaction(async (tx) => {
      const bumped = await tx.timetableVersion.updateMany({
        where: {
          id: version.id,
          status: "DRAFT",
          revision: payload.expectedRevision,
        },
        data: { revision: { increment: 1 }, updatedAt: new Date() },
      })
      if (bumped.count === 0) {
        throw new TimetableAccessError(
          "Bản nháp đã thay đổi phiên bản sửa đổi. Vui lòng tải lại trang.",
          "CONFLICT"
        )
      }

      const del = await tx.timetableSlot.deleteMany({
        where: {
          versionId: version.id,
          ...(payload.keepLockedSlots ? { isLocked: false } : {}),
          ...(payload.scopedClassIds && payload.scopedClassIds.length > 0
            ? { classId: { in: payload.scopedClassIds } }
            : {}),
        },
      })
      const updated = await tx.timetableVersion.findUnique({ where: { id: version.id } })
      return { deletedCount: del.count, newRevision: updated?.revision || version.revision + 1 }
    })

    await appendAuditLog({
      versionId: version.id,
      campusId: version.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: "CLEAR_DRAFT_SLOTS",
      summary: `Xóa ${res.deletedCount} tiết dữ liệu bản nháp ${version.code} (giữ tiết khóa: ${payload.keepLockedSlots ? "Có" : "Không"})`,
    })

    revalidateTimetablePaths()
    return {
      success: true as const,
      deletedCount: res.deletedCount,
      newRevision: res.newRevision,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function runAutoScheduleDraftAction(payload: {
  versionId: string
  expectedRevision: number
  campusFilter?: string
  timeLimitMs?: number
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: payload.campusFilter ? [payload.campusFilter] : undefined,
    })
    await ensureTimetableSchema()

    const version = await verifyEditableVersion(authCtx, payload.versionId, payload.expectedRevision)

    const ws = await loadScopedWorkspaceContext(
      {
        academicYearId: version.academicYearId,
        semester: version.semester,
        scopeGroup: version.scopeGroup as ManageableScopeGroup,
        campusId: payload.campusFilter || "ALL",
        versionId: version.id,
      },
      authCtx,
      { loadExternalActiveSlots: true }
    )

    const classIds = ws.inScopeClasses.map((c) => c.id)
    const [subjectQuotas, teachingAssignments, ctqtAssignments, currentSlotsRaw, specialAssignments] =
      await Promise.all([
        prisma.subjectQuota.findMany({ where: { academicYearId: version.academicYearId } }),
        prisma.teachingAssignment.findMany({
          where: {
            academicYearId: version.academicYearId,
            semester: version.semester,
            classId: { in: classIds },
          },
        }),
        prisma.ctqtTeachingAssignment
          .findMany({
            where: {
              academicYearId: version.academicYearId,
              semester: version.semester,
              classId: { in: classIds },
              status: "ACTIVE",
            },
          })
          .catch(() => []),
        prisma.timetableSlot.findMany({
          where: { versionId: version.id, status: "ACTIVE" },
        }),
        fetchSpecialAssignmentsForScope(version.academicYearId, version.semester, classIds),
      ])

    const rawExistingSlots = currentSlotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )
    const inScopeClassSet = new Set(classIds)
    const inScopeRawSlots = rawExistingSlots.filter((s) => inScopeClassSet.has(s.classId))
    const outOfScopeSameVersionSlots = rawExistingSlots.filter(
      (s) => !inScopeClassSet.has(s.classId)
    )

    // Reconcile quotas without unlocked slots so auto-scheduler fills exact required quotas
    const rawLockedOnly = inScopeRawSlots.filter((s) => s.isLocked)
    const quotaItems = reconcileQuotasAndAssignments({
      classes: ws.inScopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: rawLockedOnly,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const existingSlots = hydrateSlotsFromAssignments({
      slots: inScopeRawSlots,
      quotaItems,
      subjects: ws.subjects,
      mode: "FILL_MISSING",
    }).slots

    const sameVersionOtherScopeExternalSlots: ExternalActiveSlot[] = outOfScopeSameVersionSlots.map(
      (s) => {
        const win = resolvePeriodWindow(
          periodTimesForCampus(ws.config, s.campusId || version.campusId),
          s.session,
          s.periodNumber
        )
        return {
          slot: s,
          versionCode: `${version.code} (cùng phiên bản)`,
          campusId: s.campusId || version.campusId,
          campusName: s.campusId || version.campusId,
          scopeGroup: version.scopeGroup,
          effectiveFrom: version.effectiveFrom,
          effectiveTo: version.effectiveTo,
          startMinutes: win.startMinutes,
          endMinutes: win.endMinutes,
        }
      }
    )
    const mergedExternalActiveSlots: ExternalActiveSlot[] = [
      ...ws.externalActiveSlots,
      ...sameVersionOtherScopeExternalSlots,
    ]

    // Load baseline schedule memory + system-wide teacher multi-campus footprint
    let baselineId = version.baseVersionId || null
    if (!baselineId) {
      const latestBaseline = await prisma.timetableVersion
        .findFirst({
          where: {
            academicYearId: version.academicYearId,
            semester: version.semester,
            scopeGroup: version.scopeGroup,
            status: { in: ["PUBLISHED", "APPROVED"] },
            id: { not: version.id },
          },
          orderBy: { versionNumber: "desc" },
        })
        .catch(() => null)
      baselineId = latestBaseline?.id || null
    }

    const [baselineRawSlots, allYearTaMeta] = await Promise.all([
      baselineId
        ? prisma.timetableSlot
            .findMany({ where: { versionId: baselineId, status: "ACTIVE" } })
            .catch(() => [])
        : Promise.resolve([]),
      prisma.teachingAssignment
        .findMany({
          where: {
            academicYearId: version.academicYearId,
            semester: version.semester,
          },
          select: {
            teacherId: true,
            class: { select: { campusId: true, level: true } },
          },
        })
        .catch(() => []),
    ])

    const baselineSlots = baselineRawSlots.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )
    const teacherAssignmentsMeta = allYearTaMeta
      .filter((r) => r.teacherId && r.class?.campusId)
      .map((r) => ({
        teacherId: r.teacherId,
        campusId: r.class.campusId,
        level: r.class.level,
      }))

    const result = runAutoScheduler({
      campusId: version.campusId,
      campusName: formatCampusDisplayName(ws.selectedCampusObj),
      academicYearId: version.academicYearId,
      semester: version.semester,
      versionId: version.id,
      config: ws.config,
      classes: ws.inScopeClasses,
      teachers: ws.teachers,
      quotaItems,
      existingSlots,
      baselineSlots,
      campuses: ws.allCampuses,
      teacherAssignmentsMeta,
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: mergedExternalActiveSlots,
      timeLimitMs: payload.timeLimitMs ?? 8000,
    })

    const saveRes = await saveDraftSlotsBatchAction({
      versionId: version.id,
      expectedRevision: payload.expectedRevision,
      scopedClassIds: classIds,
      slots: result.generatedSlots,
    })

    if (!saveRes.success) return saveRes

    return {
      success: true as const,
      newRevision: saveRes.newRevision,
      autoScheduleResult: result,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function downloadTimetableExcelTemplateAction(filters: TimetableFilterParams) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_SCHEDULE",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })
    const ws = await loadScopedWorkspaceContext(filters, authCtx)

    const base64 = buildTimetableImportTemplateBase64({
      config: ws.config,
      classes: ws.inScopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      rooms: ws.rooms,
    })

    return {
      success: true as const,
      base64,
      fileName: `Mau_Nhap_TKB_${ws.selectedScopeGroup}_${ws.activeYear?.name || "SSM"}.xlsx`,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function previewTimetableExcelImportAction(payload: {
  versionId: string
  base64Content: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_SCHEDULE",
    })
    const version = await verifyEditableVersion(authCtx, payload.versionId)

    const ws = await loadScopedWorkspaceContext(
      {
        academicYearId: version.academicYearId,
        semester: version.semester,
        scopeGroup: version.scopeGroup as ManageableScopeGroup,
        campusId: version.campusId,
        versionId: version.id,
      },
      authCtx,
      { loadExternalActiveSlots: true }
    )

    const classesByName = new Map(
      ws.inScopeClasses.map((c) => [c.className.trim().toUpperCase(), c])
    )
    const subjectsByCodeOrName = new Map<
      string,
      { id: string; subjectCode?: string | null; subjectName: string }
    >()
    for (const s of ws.subjects) {
      if (s.subjectCode) subjectsByCodeOrName.set(s.subjectCode.trim().toUpperCase(), s)
      subjectsByCodeOrName.set(s.subjectName.trim().toUpperCase(), s)
    }
    const teachersByCode = new Map(
      ws.teachers
        .filter((t) => t.teacherCode)
        .map((t) => [t.teacherCode.trim().toUpperCase(), t])
    )
    const roomsByCode = new Map(
      ws.rooms.map((r) => [r.roomCode.trim().toUpperCase(), r])
    )

    const parsedRaw = parseAndReconcileTimetableExcel({
      base64Content: payload.base64Content,
      campusId: version.campusId,
      academicYearId: version.academicYearId,
      semester: version.semester,
      versionId: version.id,
      refs: {
        classesByName,
        subjectsByCodeOrName,
        teachersByCode,
        roomsByCode,
      },
    })

    const excelClassIds = ws.inScopeClasses.map((c) => c.id)
    const [excelQuotas, excelTas, excelCtqts, excelSpecials] = await Promise.all([
      prisma.subjectQuota.findMany({ where: { academicYearId: version.academicYearId } }),
      excelClassIds.length > 0
        ? prisma.teachingAssignment.findMany({
            where: {
              academicYearId: version.academicYearId,
              semester: version.semester,
              classId: { in: excelClassIds },
            },
          })
        : Promise.resolve([]),
      excelClassIds.length > 0
        ? prisma.ctqtTeachingAssignment
            .findMany({
              where: {
                academicYearId: version.academicYearId,
                semester: version.semester,
                classId: { in: excelClassIds },
                status: "ACTIVE",
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      fetchSpecialAssignmentsForScope(version.academicYearId, version.semester, excelClassIds),
    ])

    const excelQuotaItems = reconcileQuotasAndAssignments({
      classes: ws.inScopeClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(excelQuotas),
      teachingAssignments: ws.enrichAssignments(excelTas),
      ctqtAssignments: excelCtqts,
      specialAssignments: excelSpecials,
      scheduledSlots: parsedRaw.matchedSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const hydratedExcelSlots = hydrateSlotsFromAssignments({
      slots: parsedRaw.matchedSlots,
      quotaItems: excelQuotaItems,
      subjects: ws.subjects,
      mode: "FILL_MISSING",
    }).slots

    const parsed = {
      ...parsedRaw,
      matchedSlots: hydratedExcelSlots,
    }

    const teachersById = new Map(ws.teachers.map((t) => [t.id, t]))
    const validationReport = validateTimetable({
      slots: parsed.matchedSlots,
      config: ws.config,
      campusId: version.campusId,
      campusName: formatCampusDisplayName(ws.selectedCampusObj),
      classes: ws.inScopeClasses,
      teachersById,
      quotaItems: excelQuotaItems,
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: ws.externalActiveSlots,
    })

    return {
      success: true as const,
      parsed,
      validationReport,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function compareVersionWithBaselineAction(payload: {
  versionId: string
  baselineVersionId?: string | null
}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_SCHEDULE",
    })
    await ensureTimetableSchema()

    const version = await prisma.timetableVersion.findUnique({ where: { id: payload.versionId } })
    if (!version) return { success: false as const, error: "Không tìm thấy phiên bản hiện tại." }
    assertCampusAllowed(authCtx, version.campusId)

    let baseId = payload.baselineVersionId || version.baseVersionId || null
    if (!baseId) {
      const latestPublished = await prisma.timetableVersion.findFirst({
        where: {
          academicYearId: version.academicYearId,
          semester: version.semester,
          campusId: version.campusId,
          scopeGroup: version.scopeGroup,
          status: "PUBLISHED",
          id: { not: version.id },
        },
        orderBy: { versionNumber: "desc" },
      })
      baseId = latestPublished?.id || null
    }

    if (!baseId) {
      return {
        success: true as const,
        baselineName: null,
        diffs: [] as SlotDiffItem[],
      }
    }

    const [baseVer, curSlots, baseSlots] = await Promise.all([
      prisma.timetableVersion.findUnique({ where: { id: baseId } }),
      prisma.timetableSlot.findMany({ where: { versionId: version.id, status: "ACTIVE" } }),
      prisma.timetableSlot.findMany({ where: { versionId: baseId, status: "ACTIVE" } }),
    ])

    const summarize = (s: any) =>
      `${s.subjectName || "—"} (${s.teacherName || "Chưa gán GV"}${s.roomName ? ` • ${s.roomName}` : ""}${s.weekType && s.weekType !== "ALL" ? ` • ${s.weekType}` : ""})`

    const curMap = new Map<string, any>()
    for (const s of curSlots) {
      curMap.set(`${s.classId}::${s.dayOfWeek}::${s.session}::${s.periodNumber}`, s)
    }
    const baseMap = new Map<string, any>()
    for (const s of baseSlots) {
      baseMap.set(`${s.classId}::${s.dayOfWeek}::${s.session}::${s.periodNumber}`, s)
    }

    const allKeys = new Set([...curMap.keys(), ...baseMap.keys()])
    const diffs: SlotDiffItem[] = []

    for (const key of allKeys) {
      const c = curMap.get(key)
      const b = baseMap.get(key)
      if (c && !b) {
        diffs.push({
          cellKey: key,
          classId: c.classId || "",
          className: c.className,
          dayOfWeek: c.dayOfWeek,
          session: c.session,
          periodNumber: c.periodNumber,
          changeType: "ADDED",
          beforeSummary: "Trống",
          afterSummary: summarize(c),
        })
      } else if (!c && b) {
        diffs.push({
          cellKey: key,
          classId: b.classId || "",
          className: b.className,
          dayOfWeek: b.dayOfWeek,
          session: b.session,
          periodNumber: b.periodNumber,
          changeType: "REMOVED",
          beforeSummary: summarize(b),
          afterSummary: "Trống",
        })
      } else if (c && b) {
        const changed =
          c.subjectId !== b.subjectId ||
          c.teacherId !== b.teacherId ||
          c.roomId !== b.roomId ||
          c.weekType !== b.weekType ||
          c.coTeacherId !== b.coTeacherId
        if (changed) {
          diffs.push({
            cellKey: key,
            classId: c.classId || "",
            className: c.className,
            dayOfWeek: c.dayOfWeek,
            session: c.session,
            periodNumber: c.periodNumber,
            changeType: "MODIFIED",
            beforeSummary: summarize(b),
            afterSummary: summarize(c),
          })
        }
      }
    }

    return {
      success: true as const,
      baselineName: baseVer ? `${baseVer.name} (${baseVer.code})` : baseId,
      diffs,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// 5. TRA CỨU THỜI KHÓA BIỂU (/admin/thoi-khoa-bieu/tra-cuu)
// ============================================================================
export async function getTimetableLookupAction(
  filters: TimetableFilterParams & {
    lookupTab?: "BY_CLASS" | "BY_TEACHER" | "BY_ROOM" | "MATRIX"
    teacherId?: string
    roomId?: string
  } = {}
) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_LOOKUP",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
      allowLienCap: true,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      includeLienCapLookup: true,
    })

    const refDate = (filters.viewedWeekDate || new Date().toISOString()).slice(0, 10)
    const parity = resolveWeekParity(refDate, ws.config.cycleAnchorDate, ws.config.cycleWeeks)

    const classIds = ws.inScopeClasses.map((c) => c.id)

    let targetVersionIds: string[] = []
    if (ws.selectedScopeGroup === "LIEN_CAP") {
      // Aggregate all PUBLISHED versions (or selected status) across scopes on this campus
      const campusPubVersions = ws.versions.filter((v) => v.status === "PUBLISHED")
      targetVersionIds =
        campusPubVersions.length > 0
          ? campusPubVersions.map((v) => v.id)
          : ws.versions.map((v) => v.id)
    } else if (ws.selectedVersion) {
      targetVersionIds = [ws.selectedVersion.id]
    }

    const [slotsRaw, lookupQuotas, lookupTas, lookupCtqts, lookupSpecials] =
      targetVersionIds.length > 0 && classIds.length > 0
        ? await Promise.all([
            prisma.timetableSlot.findMany({
              where: {
                versionId: { in: targetVersionIds },
                classId: { in: classIds },
                status: "ACTIVE",
                ...(filters.classId && filters.classId !== "ALL"
                  ? { classId: filters.classId }
                  : {}),
                ...(filters.roomId && filters.roomId !== "ALL"
                  ? { roomId: filters.roomId }
                  : {}),
              },
            }),
            prisma.subjectQuota.findMany({ where: { academicYearId: ws.selectedYearId } }),
            prisma.teachingAssignment.findMany({
              where: {
                academicYearId: ws.selectedYearId,
                semester: ws.semester,
                classId: { in: classIds },
              },
            }),
            prisma.ctqtTeachingAssignment
              .findMany({
                where: {
                  academicYearId: ws.selectedYearId,
                  semester: ws.semester,
                  classId: { in: classIds },
                  status: "ACTIVE",
                },
              })
              .catch(() => []),
            fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, classIds),
          ])
        : [[], [], [], [], []]

    const rawLookupSlots = slotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    const lookupQuotaItems =
      rawLookupSlots.length > 0
        ? reconcileQuotasAndAssignments({
            classes: ws.inScopeClasses,
            subjects: ws.subjects,
            teachers: ws.teachers,
            subjectQuotas: ws.enrichQuotas(lookupQuotas),
            teachingAssignments: ws.enrichAssignments(lookupTas),
            ctqtAssignments: lookupCtqts,
            specialAssignments: lookupSpecials,
            scheduledSlots: rawLookupSlots,
            cycleWeeks: ws.config.cycleWeeks,
          })
        : []

    const hydratedLookupSlots =
      lookupQuotaItems.length > 0
        ? hydrateSlotsFromAssignments({
            slots: rawLookupSlots,
            quotaItems: lookupQuotaItems,
            subjects: ws.subjects,
            mode: "FILL_MISSING",
          }).slots
        : rawLookupSlots

    const slots =
      filters.teacherId && filters.teacherId !== "ALL"
        ? hydratedLookupSlots.filter(
            (s) =>
              s.teacherId === filters.teacherId ||
              s.coTeacherId === filters.teacherId ||
              s.assistantTeacherId === filters.teacherId ||
              s.altTeacherId === filters.teacherId
          )
        : hydratedLookupSlots

    // If looking up a specific teacher, also fetch their cross-campus effective schedule
    let crossCampusTeacherSchedule: Awaited<ReturnType<typeof getEffectiveTeacherWeekSchedule>> | null =
      null
    if (filters.lookupTab === "BY_TEACHER" && filters.teacherId && filters.teacherId !== "ALL") {
      crossCampusTeacherSchedule = await getEffectiveTeacherWeekSchedule({
        teacherId: filters.teacherId,
        referenceDateIso: refDate,
        academicYearId: ws.selectedYearId,
        semester: ws.semester,
      })
    }

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      config: ws.config,
      viewedWeekDate: refDate,
      weekParity: parity,
      slots,
      crossCampusTeacherSchedule,
      departments: ws.departments,
      teachers: ws.teachers.map((t) => ({
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusId: t.campusId || "",
        departmentId: t.departmentId || "",
        departmentName: t.departmentName || "",
        departmentIds: t.departmentIds || [],
        allDepartmentNames: t.allDepartmentNames || "",
        mainSubjectId: t.mainSubjectId || "",
      })),
      rooms: ws.rooms,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function exportTimetableLookupExcelAction(
  filters: TimetableFilterParams & {
    lookupTab?: "BY_CLASS" | "BY_TEACHER" | "BY_ROOM" | "MATRIX"
    teacherId?: string
    roomId?: string
  }
) {
  const res = await getTimetableLookupAction(filters)
  if (!res.success) return res

  const rows = res.slots.map((s) => ({
    Lớp: s.className,
    Khối: s.grade,
    Thứ: SHORT_DAY_LABELS[s.dayOfWeek] || s.dayOfWeek,
    Buổi: s.session === "MORNING" ? "Sáng" : "Chiều",
    Tiết: s.periodNumber,
    "Môn học": s.subjectName || "",
    "Mã GV chính": s.teacherCode || "",
    "Giáo viên chính": s.teacherName || "",
    "Đồng giảng": s.coTeacherName || "",
    "Trợ giảng": s.assistantTeacherName || "",
    Phòng: s.roomName || s.roomCode || "",
    Tuần: s.weekType === "EVEN" ? "Tuần chẵn" : s.weekType === "ODD" ? "Tuần lẻ" : "Hàng tuần",
  }))

  const base64 = exportLookupScheduleToExcelBase64({
    title: "TraCuu_TKB",
    rows,
  })

  return {
    success: true as const,
    base64,
    fileName: `Tra_Cuu_TKB_${res.viewedWeekDate}.xlsx`,
  }
}

// ============================================================================
// 6. ĐIỀU CHỈNH & DẠY THAY (/admin/thoi-khoa-bieu/dieu-chinh)
// ============================================================================
export async function getTimetableAdjustmentsPageAction(
  filters: TimetableFilterParams & { targetDate?: string } = {}
) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_ADJUST",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx)
    const targetDate = (filters.targetDate || new Date().toISOString()).slice(0, 10)
    const dayCode = dateIsoToDayOfWeek(targetDate)

    const publishedVer =
      ws.versions.find((v) => v.status === "PUBLISHED") || ws.selectedVersion || null

    const classIds = ws.inScopeClasses.map((c) => c.id)

    const [dayBaseSlotsRaw, substitutions] = await Promise.all([
      publishedVer && dayCode && dayCode !== "SUNDAY" && classIds.length > 0
        ? prisma.timetableSlot.findMany({
            where: {
              versionId: publishedVer.id,
              classId: { in: classIds },
              dayOfWeek: dayCode,
              status: "ACTIVE",
            },
            orderBy: [{ className: "asc" }, { session: "asc" }, { periodNumber: "asc" }],
          })
        : Promise.resolve([]),
      ws.selectedCampusId
        ? prisma.timetableSubstitution.findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              campusId: ws.selectedCampusId,
              ...(classIds.length > 0 ? { classId: { in: classIds } } : {}),
            },
            orderBy: [{ targetDate: "desc" }, { createdAt: "desc" }],
            take: 100,
          })
        : Promise.resolve([]),
    ])

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      targetDate,
      dayOfWeek: dayCode,
      baseVersion: publishedVer
        ? { id: publishedVer.id, code: publishedVer.code, name: publishedVer.name, status: publishedVer.status }
        : null,
      dayBaseSlots: dayBaseSlotsRaw.map((s) =>
        mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
      ),
      substitutions: substitutions.map((sub) => ({
        id: sub.id,
        targetDate: sub.targetDate,
        actionType: sub.actionType,
        classId: sub.classId,
        className: sub.className,
        dayOfWeek: sub.dayOfWeek,
        session: sub.session,
        periodNumber: sub.periodNumber,
        originalSubjectName: sub.originalSubjectName,
        originalTeacherCode: sub.originalTeacherCode,
        originalTeacherName: sub.originalTeacherName,
        originalRoomName: sub.originalRoomName,
        newSubjectName: sub.newSubjectName,
        substituteTeacherCode: sub.substituteTeacherCode,
        substituteTeacherName: sub.substituteTeacherName,
        newRoomName: sub.newRoomName,
        beforeSnapshotJson: sub.beforeSnapshotJson,
        afterSnapshotJson: sub.afterSnapshotJson,
        reason: sub.reason,
        status: sub.status,
        createdByName: sub.createdByName,
        createdAt: sub.createdAt.toISOString(),
      })),
      departments: ws.departments,
      teachers: ws.teachers.map((t) => ({
        id: t.id,
        teacherCode: t.teacherCode,
        teacherName: t.teacherName,
        campusId: t.campusId || "",
        departmentId: t.departmentId || "",
        departmentName: t.departmentName || "",
        departmentIds: t.departmentIds || [],
        allDepartmentNames: t.allDepartmentNames || "",
        mainSubjectId: t.mainSubjectId || "",
      })),
      subjects: ws.subjects.map((s) => ({
        id: s.id,
        subjectCode: s.subjectCode || "",
        subjectName: s.subjectName,
      })),
      rooms: ws.rooms,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function createTimetableSubstitutionAction(payload: {
  academicYearId: string
  semester: number
  campusId: string
  scopeGroup: ManageableScopeGroup
  versionId?: string | null
  slotId?: string | null
  targetDate: string
  actionType: SubstitutionActionType
  classId: string
  session: "MORNING" | "AFTERNOON"
  periodNumber: number
  substituteTeacherId?: string | null
  newSubjectId?: string | null
  newRoomId?: string | null
  reason: string
}) {
  try {
    const authCtx = await requireTimetablePermission("canCreate", {
      subModuleCode: "TIMETABLE_ADJUST",
      campusIds: [payload.campusId],
      scopeGroup: payload.scopeGroup,
    })
    await ensureTimetableSchema()

    if (!payload.reason || !payload.reason.trim()) {
      return { success: false as const, error: "Vui lòng nhập lý do điều chỉnh / dạy thay." }
    }

    const verifiedClasses = await verifyClassesBelongToScope({
      classIds: [payload.classId],
      academicYearId: payload.academicYearId,
      campusId: payload.campusId,
      scopeGroup: payload.scopeGroup,
    })
    const cls = verifiedClasses.get(payload.classId)!

    const targetDate = payload.targetDate.slice(0, 10)
    const dayCode = dateIsoToDayOfWeek(targetDate)
    if (!dayCode || dayCode === "SUNDAY") {
      return { success: false as const, error: "Ngày áp dụng rơi vào Chủ Nhật hoặc không hợp lệ." }
    }

    const baseSlot = payload.slotId
      ? await prisma.timetableSlot.findUnique({ where: { id: payload.slotId } })
      : await prisma.timetableSlot.findFirst({
          where: {
            ...(payload.versionId ? { versionId: payload.versionId } : {}),
            classId: payload.classId,
            dayOfWeek: dayCode,
            session: payload.session,
            periodNumber: payload.periodNumber,
            status: "ACTIVE",
          },
        })

    const [origTeacher, subTeacher, newSubject, newRoom] = await Promise.all([
      baseSlot?.teacherId
        ? prisma.teacher.findUnique({ where: { id: baseSlot.teacherId } })
        : Promise.resolve(null),
      payload.substituteTeacherId
        ? prisma.teacher.findUnique({ where: { id: payload.substituteTeacherId } })
        : Promise.resolve(null),
      payload.newSubjectId
        ? prisma.subject.findUnique({ where: { id: payload.newSubjectId } })
        : Promise.resolve(null),
      payload.newRoomId
        ? prisma.timetableRoom.findUnique({ where: { id: payload.newRoomId } })
        : Promise.resolve(null),
    ])

    if (payload.substituteTeacherId) {
      const activeSubCheck = await assertActiveTeachers([payload.substituteTeacherId])
      if (!activeSubCheck.ok) {
        return { success: false as const, error: activeSubCheck.error }
      }
    }

    // Check substitute teacher schedule & inter-campus travel on exact targetDate!
    if (subTeacher && (payload.actionType === "SUBSTITUTE" || payload.actionType === "MAKEUP")) {
      const subEffective = await getEffectiveTeacherWeekSchedule({
        teacherId: subTeacher.id,
        referenceDateIso: targetDate,
        academicYearId: payload.academicYearId,
        semester: payload.semester,
      })

      const sameDayItems = subEffective.items.filter(
        (i) => i.date === targetDate && !i.isCancelledByLeave
      )

      const directHit = sameDayItems.find(
        (i) => i.session === payload.session && Number(i.periodNumber) === Number(payload.periodNumber)
      )
      if (directHit) {
        return {
          success: false as const,
          error: `GV thay thế ${subTeacher.teacherName} (${subTeacher.teacherCode}) đang có tiết dạy Lớp ${directHit.className} (${directHit.campusName}) tại ${payload.session === "MORNING" ? "Sáng" : "Chiều"} Tiết ${payload.periodNumber} ngày ${targetDate}.`,
        }
      }

      const crossCampusSameSession = sameDayItems.find(
        (i) => i.campusId !== payload.campusId && i.session === payload.session
      )
      if (crossCampusSameSession) {
        return {
          success: false as const,
          error: `GV thay thế ${subTeacher.teacherName} (${subTeacher.teacherCode}) đang dạy tại cơ sở khác (${crossCampusSameSession.campusName}) trong cùng buổi ${payload.session === "MORNING" ? "Sáng" : "Chiều"} ngày ${targetDate} — không đủ thời gian di chuyển.`,
        }
      }
    }

    const beforeSnapshot = {
      subjectName: baseSlot?.subjectName || null,
      teacherCode: origTeacher?.teacherCode || null,
      teacherName: baseSlot?.teacherName || origTeacher?.teacherName || null,
      roomName: baseSlot?.roomName || null,
    }

    const afterSnapshot = {
      actionType: payload.actionType,
      subjectName:
        payload.actionType === "LEAVE"
          ? "Nghỉ tiết"
          : newSubject?.subjectName || baseSlot?.subjectName || null,
      teacherCode: subTeacher?.teacherCode || origTeacher?.teacherCode || null,
      teacherName:
        payload.actionType === "LEAVE"
          ? null
          : subTeacher?.teacherName || baseSlot?.teacherName || null,
      roomName: newRoom?.roomName || baseSlot?.roomName || null,
    }

    const created = await prisma.timetableSubstitution.create({
      data: {
        academicYearId: payload.academicYearId,
        semester: payload.semester,
        campusId: payload.campusId,
        versionId: payload.versionId || baseSlot?.versionId || null,
        slotId: baseSlot?.id || null,
        targetDate,
        actionType: payload.actionType,
        classId: cls.id,
        className: cls.className,
        dayOfWeek: dayCode,
        session: payload.session,
        periodNumber: Number(payload.periodNumber),
        originalSubjectId: baseSlot?.subjectId || null,
        originalSubjectName: baseSlot?.subjectName || null,
        originalTeacherId: baseSlot?.teacherId || null,
        originalTeacherCode: origTeacher?.teacherCode || null,
        originalTeacherName: baseSlot?.teacherName || origTeacher?.teacherName || null,
        originalRoomId: baseSlot?.roomId || null,
        originalRoomName: baseSlot?.roomName || null,
        newSubjectId: newSubject?.id || null,
        newSubjectName: newSubject?.subjectName || null,
        substituteTeacherId: subTeacher?.id || null,
        substituteTeacherCode: subTeacher?.teacherCode || null,
        substituteTeacherName: subTeacher?.teacherName || null,
        newRoomId: newRoom?.id || null,
        newRoomName: newRoom?.roomName || null,
        beforeSnapshotJson: JSON.stringify(beforeSnapshot),
        afterSnapshotJson: JSON.stringify(afterSnapshot),
        reason: payload.reason.trim(),
        status: "ACTIVE",
        createdById: authCtx.actorId,
        createdByName: authCtx.actorName,
      },
    })

    await appendAuditLog({
      versionId: created.versionId,
      campusId: payload.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: `SUBSTITUTION_${payload.actionType}`,
      summary: `Ghi nhận ${payload.actionType} ngày ${targetDate} cho Lớp ${cls.className} (${payload.session} T${payload.periodNumber})`,
      beforeJson: beforeSnapshot,
      afterJson: afterSnapshot,
    })

    revalidateTimetablePaths()
    return { success: true as const, substitution: created }
  } catch (err) {
    return formatActionError(err)
  }
}

export async function cancelTimetableSubstitutionAction(substitutionId: string) {
  try {
    const authCtx = await requireTimetablePermission("canDelete", {
      subModuleCode: "TIMETABLE_ADJUST",
    })
    await ensureTimetableSchema()

    const row = await prisma.timetableSubstitution.findUnique({ where: { id: substitutionId } })
    if (!row) return { success: false as const, error: "Không tìm thấy bản ghi điều chỉnh." }
    assertCampusAllowed(authCtx, row.campusId)

    await prisma.timetableSubstitution.update({
      where: { id: substitutionId },
      data: {
        status: "CANCELLED",
        cancelledById: authCtx.actorId,
        cancelledAt: new Date(),
      },
    })

    revalidateTimetablePaths()
    return { success: true as const }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// 7. DUYỆT & BAN HÀNH (/admin/thoi-khoa-bieu/ban-hanh)
// ============================================================================
export async function getTimetablePublishPageAction(filters: TimetableFilterParams = {}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_PUBLISH",
      campusIds: filters.campusId ? [filters.campusId] : undefined,
      scopeGroup: filters.scopeGroup,
    })

    const ws = await loadScopedWorkspaceContext(filters, authCtx, {
      loadExternalActiveSlots: true,
    })

    const allScopeClassIds = ws.fullScopeAllCampusesClasses.map((c) => c.id)

    const [
      subjectQuotas,
      teachingAssignments,
      ctqtAssignments,
      versionSlotsRaw,
      specialAssignments,
      auditLogs,
    ] = await Promise.all([
      prisma.subjectQuota.findMany({ where: { academicYearId: ws.selectedYearId } }),
      allScopeClassIds.length > 0
        ? prisma.teachingAssignment.findMany({
            where: {
              academicYearId: ws.selectedYearId,
              semester: ws.semester,
              classId: { in: allScopeClassIds },
            },
          })
        : Promise.resolve([]),
      allScopeClassIds.length > 0
        ? prisma.ctqtTeachingAssignment
            .findMany({
              where: {
                academicYearId: ws.selectedYearId,
                semester: ws.semester,
                classId: { in: allScopeClassIds },
                status: "ACTIVE",
              },
            })
            .catch(() => [])
        : Promise.resolve([]),
      ws.selectedVersion
        ? prisma.timetableSlot.findMany({
            where: { versionId: ws.selectedVersion.id, status: "ACTIVE" },
          })
        : Promise.resolve([]),
      fetchSpecialAssignmentsForScope(ws.selectedYearId, ws.semester, allScopeClassIds),
      ws.selectedVersion
        ? prisma.timetableAuditLog.findMany({
            where: { versionId: ws.selectedVersion.id },
            orderBy: { createdAt: "desc" },
            take: 30,
          })
        : ws.selectedCampusId
        ? prisma.timetableAuditLog.findMany({
            where: { campusId: ws.selectedCampusId },
            orderBy: { createdAt: "desc" },
            take: 30,
          })
        : Promise.resolve([]),
    ])

    const rawSlots = versionSlotsRaw.map((s) =>
      mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
    )

    // Validate only campuses actually covered by this version (fallback to version's anchor campus)
    const coveredCampusIds = new Set<string>(
      rawSlots.map((s) => s.campusId).filter(Boolean) as string[]
    )
    if (coveredCampusIds.size === 0 && ws.selectedVersion?.campusId) {
      coveredCampusIds.add(ws.selectedVersion.campusId)
    }
    const versionClasses =
      coveredCampusIds.size > 0
        ? ws.fullScopeAllCampusesClasses.filter((c) => coveredCampusIds.has(c.campusId))
        : ws.inScopeClasses

    const baseQuotaItems = reconcileQuotasAndAssignments({
      classes: versionClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: rawSlots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const slots = hydrateSlotsFromAssignments({
      slots: rawSlots,
      quotaItems: baseQuotaItems,
      subjects: ws.subjects,
      mode: "FILL_MISSING",
    }).slots

    const quotaItems = reconcileQuotasAndAssignments({
      classes: versionClasses,
      subjects: ws.subjects,
      teachers: ws.teachers,
      subjectQuotas: ws.enrichQuotas(subjectQuotas),
      teachingAssignments: ws.enrichAssignments(teachingAssignments),
      ctqtAssignments,
      specialAssignments,
      scheduledSlots: slots,
      cycleWeeks: ws.config.cycleWeeks,
    })

    const teachersById = new Map(ws.teachers.map((t) => [t.id, t]))
    const validationReport = validateTimetable({
      slots,
      config: ws.config,
      campusId: ws.selectedVersion?.campusId || ws.selectedCampusId,
      campusName: formatCampusDisplayName(ws.selectedCampusObj),
      classes: versionClasses,
      teachersById,
      quotaItems,
      rooms: ws.rooms,
      busySlots: ws.busySlots,
      travelRules: ws.travelRules,
      externalActiveSlots: ws.externalActiveSlots,
    })

    return {
      success: true as const,
      filterContext: serializeFilterContext(ws),
      allVersionsInScope: ws.versions.map((v) => ({
        id: v.id,
        code: v.code,
        name: v.name,
        versionNumber: v.versionNumber,
        status: v.status,
        effectiveFrom: v.effectiveFrom,
        effectiveTo: v.effectiveTo,
        revision: v.revision,
        reviewComment: v.reviewComment,
        submittedByName: v.submittedByName,
        submittedAt: v.submittedAt ? v.submittedAt.toISOString() : null,
        approvedByName: v.approvedByName,
        approvedAt: v.approvedAt ? v.approvedAt.toISOString() : null,
        publishedByName: v.publishedByName,
        publishedAt: v.publishedAt ? v.publishedAt.toISOString() : null,
        returnedByName: v.returnedByName,
        returnedAt: v.returnedAt ? v.returnedAt.toISOString() : null,
      })),
      selectedVersion: ws.selectedVersion
        ? {
            id: ws.selectedVersion.id,
            code: ws.selectedVersion.code,
            name: ws.selectedVersion.name,
            status: ws.selectedVersion.status,
            revision: ws.selectedVersion.revision,
            effectiveFrom: ws.selectedVersion.effectiveFrom,
            effectiveTo: ws.selectedVersion.effectiveTo,
            reviewComment: ws.selectedVersion.reviewComment,
          }
        : null,
      validationReport,
      quotaSummary: {
        totalItems: quotaItems.length,
        missingTeacherCount: quotaItems.filter((q) => q.status === "MISSING_TEACHER").length,
        underScheduledCount: quotaItems.filter((q) => q.missingWeeklyPeriods > 0).length,
      },
      auditLogs: auditLogs.map((l) => ({
        id: l.id,
        actorName: l.actorName,
        actorRole: l.actorRole,
        action: l.action,
        summary: l.summary,
        createdAt: l.createdAt.toISOString(),
      })),
    }
  } catch (err) {
    return formatActionError(err)
  }
}

/**
 * Transitions a TimetableVersion across workflow states:
 * DRAFT -> PENDING_APPROVAL -> APPROVED -> PUBLISHED -> EXPIRED, or RETURN_DRAFT.
 * Re-validates against the freshest DB data before APPROVE / PUBLISH, prevents overlapping
 * effective date windows, and uses optimistic concurrency (`expectedRevision`) in a transaction.
 */
export async function transitionTimetableVersionStatusAction(payload: {
  versionId: string
  expectedRevision: number
  transition: "SUBMIT_APPROVAL" | "RETURN_DRAFT" | "APPROVE" | "PUBLISH" | "EXPIRE"
  effectiveFrom?: string | null
  effectiveTo?: string | null
  comment?: string | null
  allowOverride?: boolean
}) {
  try {
    const authCtx = await requireTimetablePermission("canUpdate", {
      subModuleCode: "TIMETABLE_PUBLISH",
    })
    await ensureTimetableSchema()

    const version = await prisma.timetableVersion.findUnique({
      where: { id: payload.versionId },
    })
    if (!version) {
      return { success: false as const, error: "Không tìm thấy phiên bản thời khóa biểu." }
    }
    assertCampusAllowed(authCtx, version.campusId)

    if (version.revision !== payload.expectedRevision) {
      throw new TimetableAccessError(
        "Trạng thái phiên bản vừa được người khác cập nhật. Vui lòng tải lại trước khi thao tác.",
        "CONFLICT"
      )
    }

    const effFrom =
      payload.effectiveFrom !== undefined ? payload.effectiveFrom : version.effectiveFrom
    const effTo = payload.effectiveTo !== undefined ? payload.effectiveTo : version.effectiveTo

    if (payload.transition === "RETURN_DRAFT") {
      if (!payload.comment || !payload.comment.trim()) {
        return {
          success: false as const,
          error: "Vui lòng nhập ý kiến phản hồi khi trả lại bản nháp.",
        }
      }
      if (version.status !== "PENDING_APPROVAL" && version.status !== "APPROVED") {
        return {
          success: false as const,
          error: `Không thể trả lại bản nháp từ trạng thái ${version.status}.`,
        }
      }
    }

    // Re-validate against latest live DB data before SUBMIT_APPROVAL, APPROVE, or PUBLISH
    if (
      payload.transition === "SUBMIT_APPROVAL" ||
      payload.transition === "APPROVE" ||
      payload.transition === "PUBLISH"
    ) {
      const ws = await loadScopedWorkspaceContext(
        {
          academicYearId: version.academicYearId,
          semester: version.semester,
          scopeGroup: version.scopeGroup as ManageableScopeGroup,
          campusId: "ALL",
          versionId: version.id,
        },
        authCtx,
        { loadExternalActiveSlots: true }
      )

      const allScopeClassIds = ws.fullScopeAllCampusesClasses.map((c) => c.id)
      const [subjectQuotas, teachingAssignments, ctqtAssignments, slotsRaw, specialAssignments] =
        await Promise.all([
          prisma.subjectQuota.findMany({ where: { academicYearId: version.academicYearId } }),
          allScopeClassIds.length > 0
            ? prisma.teachingAssignment.findMany({
                where: {
                  academicYearId: version.academicYearId,
                  semester: version.semester,
                  classId: { in: allScopeClassIds },
                },
              })
            : Promise.resolve([]),
          allScopeClassIds.length > 0
            ? prisma.ctqtTeachingAssignment
                .findMany({
                  where: {
                    academicYearId: version.academicYearId,
                    semester: version.semester,
                    classId: { in: allScopeClassIds },
                    status: "ACTIVE",
                  },
                })
                .catch(() => [])
            : Promise.resolve([]),
          prisma.timetableSlot.findMany({
            where: { versionId: version.id, status: "ACTIVE" },
          }),
          fetchSpecialAssignmentsForScope(
            version.academicYearId,
            version.semester,
            allScopeClassIds
          ),
        ])

      const rawSlots = slotsRaw.map((s) =>
        mapDbSlotToRecord(s, ws.teacherCodeById, ws.subjectCodeById)
      )

      const coveredCampusIds = new Set<string>(
        rawSlots.map((s) => s.campusId).filter(Boolean) as string[]
      )
      if (coveredCampusIds.size === 0 && version.campusId) {
        coveredCampusIds.add(version.campusId)
      }
      const versionClasses =
        coveredCampusIds.size > 0
          ? ws.fullScopeAllCampusesClasses.filter((c) => coveredCampusIds.has(c.campusId))
          : ws.inScopeClasses

      const baseQuotaItems = reconcileQuotasAndAssignments({
        classes: versionClasses,
        subjects: ws.subjects,
        teachers: ws.teachers,
        subjectQuotas: ws.enrichQuotas(subjectQuotas),
        teachingAssignments: ws.enrichAssignments(teachingAssignments),
        ctqtAssignments,
        specialAssignments,
        scheduledSlots: rawSlots,
        cycleWeeks: ws.config.cycleWeeks,
      })

      const slots = hydrateSlotsFromAssignments({
        slots: rawSlots,
        quotaItems: baseQuotaItems,
        subjects: ws.subjects,
        mode: "FILL_MISSING",
      }).slots

      const quotaItems = reconcileQuotasAndAssignments({
        classes: versionClasses,
        subjects: ws.subjects,
        teachers: ws.teachers,
        subjectQuotas: ws.enrichQuotas(subjectQuotas),
        teachingAssignments: ws.enrichAssignments(teachingAssignments),
        ctqtAssignments,
        specialAssignments,
        scheduledSlots: slots,
        cycleWeeks: ws.config.cycleWeeks,
      })

      const teachersById = new Map(ws.teachers.map((t) => [t.id, t]))
      const liveReport = validateTimetable({
        slots,
        config: ws.config,
        campusId: version.campusId,
        campusName: formatCampusDisplayName(ws.selectedCampusObj),
        classes: versionClasses,
        teachersById,
        quotaItems,
        rooms: ws.rooms,
        busySlots: ws.busySlots,
        travelRules: ws.travelRules,
        externalActiveSlots: ws.externalActiveSlots,
      })

      if (payload.transition === "APPROVE" || payload.transition === "PUBLISH") {
        if (slots.length === 0) {
          return {
            success: false as const,
            error: "Phiên bản này đang trống (0 tiết học) nên không thể phê duyệt hoặc ban hành.",
            validationReport: liveReport,
          }
        }
        if (liveReport.hasBlockingViolations) {
          return {
            success: false as const,
            error:
              "Không thể duyệt / ban hành: phiên bản còn trùng lịch giáo viên, trùng tiết của lớp hoặc trùng phòng. Các lỗi va chạm này không được duyệt ngoại lệ — hãy sửa trước.",
            validationReport: liveReport,
          }
        }
        if (!liveReport.canPublish && payload.allowOverride && !String(payload.comment || "").trim()) {
          return {
            success: false as const,
            error: "Duyệt ngoại lệ cần ghi rõ lý do trong ô ý kiến.",
            validationReport: liveReport,
          }
        }
        if (!liveReport.canPublish && !payload.allowOverride) {
          return {
            success: false as const,
            error:
              "Không thể duyệt / ban hành tự động khi phiên bản còn thiếu tiết định mức, thiếu phân công giáo viên hoặc còn vi phạm quy tắc bắt buộc. Hãy sửa lỗi hoặc bật xác nhận duyệt ngoại lệ.",
            validationReport: liveReport,
          }
        }
      }

      if (payload.transition === "PUBLISH" && !effFrom) {
        return {
          success: false as const,
          error: "Vui lòng chọn ngày bắt đầu hiệu lực (effectiveFrom) trước khi ban hành.",
        }
      }
      if (effFrom && effTo && effTo < effFrom) {
        return {
          success: false as const,
          error: "Ngày kết thúc hiệu lực phải sau hoặc bằng ngày bắt đầu hiệu lực.",
        }
      }
    }

    const updatedVersion = await prisma.$transaction(async (tx) => {
      if (payload.transition === "PUBLISH") {
        // Prevent overlapping PUBLISHED versions for the exact same scope
        const otherPublished = await tx.timetableVersion.findMany({
          where: {
            academicYearId: version.academicYearId,
            semester: version.semester,
            campusId: version.campusId,
            scopeGroup: version.scopeGroup,
            status: "PUBLISHED",
            id: { not: version.id },
          },
        })

        for (const op of otherPublished) {
          if (doDateRangesOverlap(effFrom, effTo, op.effectiveFrom, op.effectiveTo)) {
            throw new TimetableAccessError(
              `Trùng khoảng thời gian hiệu lực với phiên bản đang ban hành "${op.name}" (${op.effectiveFrom || "đầu kỳ"} → ${op.effectiveTo || "cuối kỳ"}). Vui lòng kết thúc hiệu lực phiên bản cũ hoặc chọn ngày áp dụng không chồng lấn.`,
              "CONFLICT"
            )
          }
        }
      }

      let nextStatus = version.status
      const extraData: Record<string, any> = {
        effectiveFrom: effFrom || null,
        effectiveTo: effTo || null,
        reviewComment: payload.comment ?? version.reviewComment,
      }

      if (payload.transition === "SUBMIT_APPROVAL") {
        if (version.status !== "DRAFT") {
          throw new TimetableAccessError("Chỉ bản Nháp (DRAFT) mới có thể gửi duyệt.", "CONFLICT")
        }
        nextStatus = "PENDING_APPROVAL"
        extraData.submittedById = authCtx.actorId
        extraData.submittedByName = authCtx.actorName
        extraData.submittedAt = new Date()
      } else if (payload.transition === "RETURN_DRAFT") {
        nextStatus = "DRAFT"
        extraData.returnedById = authCtx.actorId
        extraData.returnedByName = authCtx.actorName
        extraData.returnedAt = new Date()
      } else if (payload.transition === "APPROVE") {
        if (version.status !== "PENDING_APPROVAL" && version.status !== "DRAFT") {
          throw new TimetableAccessError("Trạng thái hiện tại không hợp lệ để phê duyệt.", "CONFLICT")
        }
        nextStatus = "APPROVED"
        extraData.approvedById = authCtx.actorId
        extraData.approvedByName = authCtx.actorName
        extraData.approvedAt = new Date()
      } else if (payload.transition === "PUBLISH") {
        if (version.status !== "APPROVED" && version.status !== "PENDING_APPROVAL") {
          throw new TimetableAccessError(
            "Phiên bản cần ở trạng thái Chờ duyệt hoặc Đã duyệt trước khi ban hành.",
            "CONFLICT"
          )
        }
        nextStatus = "PUBLISHED"
        extraData.publishedById = authCtx.actorId
        extraData.publishedByName = authCtx.actorName
        extraData.publishedAt = new Date()
        if (!version.approvedAt) {
          extraData.approvedById = authCtx.actorId
          extraData.approvedByName = authCtx.actorName
          extraData.approvedAt = new Date()
        }
      } else if (payload.transition === "EXPIRE") {
        if (version.status !== "PUBLISHED") {
          throw new TimetableAccessError("Chỉ lịch Đã ban hành mới có thể chuyển sang Hết hiệu lực.", "CONFLICT")
        }
        nextStatus = "EXPIRED"
        extraData.expiredAt = new Date()
        if (effTo) extraData.effectiveTo = effTo
      }

      const bumped = await tx.timetableVersion.updateMany({
        where: { id: version.id, revision: payload.expectedRevision },
        data: {
          status: nextStatus,
          revision: { increment: 1 },
          updatedAt: new Date(),
          ...extraData,
        },
      })

      if (bumped.count === 0) {
        throw new TimetableAccessError(
          "Phiên bản vừa được cập nhật đồng thời bởi người dùng khác. Vui lòng tải lại.",
          "CONFLICT"
        )
      }

      return tx.timetableVersion.findUnique({ where: { id: version.id } })
    })

    await appendAuditLog({
      versionId: version.id,
      campusId: version.campusId,
      actorId: authCtx.actorId,
      actorName: authCtx.actorName,
      actorRole: authCtx.actorRole,
      action: `WORKFLOW_${payload.transition}`,
      summary: `Chuyển trạng thái phiên bản ${version.code} sang ${updatedVersion?.status}${payload.allowOverride ? " [Xác nhận duyệt ngoại lệ]" : ""}${payload.comment ? ` — Ý kiến: ${payload.comment}` : ""}`,
    })

    revalidateTimetablePaths()
    return {
      success: true as const,
      version: updatedVersion,
    }
  } catch (err) {
    return formatActionError(err)
  }
}

// ============================================================================
// BACKWARD COMPATIBILITY EXPORT FOR LEGACY CALLERS
// ============================================================================
export async function getTimetableMatrixData(campusId?: string, level: string = "TIEU_HOC") {
  const scopeGroup =
    level === "TRUNG_HOC" ? "TRUNG_HOC" : level === "HILL" ? "HILL" : "TIEU_HOC"
  const res = await getTimetableSchedulerPageAction({
    campusId,
    scopeGroup,
  })
  if (!res.success) {
    return {
      success: false,
      error: res.error,
      campuses: [],
      selectedCampusId: "",
      classes: [],
      subjects: [],
      teachers: [],
      timetableSlots: [],
    }
  }
  return {
    success: true,
    campuses: res.filterContext.campusesForScope,
    selectedCampusId: res.filterContext.selectedCampusId,
    classes: res.filterContext.classes,
    subjects: res.subjects,
    teachers: res.teachers,
    timetableSlots: res.slots,
  }
}

export { getEffectiveClassWeekSchedule, getEffectiveTeacherWeekSchedule }

/**
 * Rà soát xung đột giáo viên trên toàn hệ thống (mọi cơ sở, mọi nhóm cấp) giữa các
 * phiên bản đang hiệu lực (Đã duyệt / Đã ban hành), theo giờ thực tế của từng cơ sở.
 */
export async function getSystemTeacherConflictsAction(payload: {
  academicYearId: string
  semester: number
}) {
  try {
    const authCtx = await requireTimetablePermission("canRead", {
      subModuleCode: "TIMETABLE_OVERVIEW",
      allowLienCap: true,
    })
    await ensureTimetableSchema()
    if (!payload.academicYearId) {
      return { success: false as const, error: "Chưa chọn năm học." }
    }
    const semester = Number(payload.semester) || 1

    const versions = await prisma.timetableVersion.findMany({
      where: {
        academicYearId: payload.academicYearId,
        semester,
        status: { in: ["PUBLISHED", "APPROVED"] },
      },
    })
    const versionById = new Map(versions.map((v) => [v.id, v]))

    const combinedGroupRows = await listCombinedGroups({
      academicYearId: payload.academicYearId,
      semester,
    }).catch(() => [])

    const [slots, configRows, travelRows, campuses, teachers] = await Promise.all([
      versions.length > 0
        ? prisma.timetableSlot.findMany({
            where: { versionId: { in: versions.map((v) => v.id) }, status: "ACTIVE" },
          })
        : Promise.resolve([]),
      prisma.timetableConfig.findMany({
        where: { academicYearId: payload.academicYearId, semester },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.timetableTravelRule.findMany({ where: { academicYearId: payload.academicYearId } }),
      prisma.campus.findMany({ select: { id: true, campusCode: true, campusName: true } }),
      prisma.teacher.findMany({ select: { id: true, teacherCode: true, teacherName: true } }),
    ])

    const timesCache = new Map<string, PeriodTimeDef[]>()
    const periodTimesFor = (campusId: string, scopeGroup: string): PeriodTimeDef[] => {
      const key = `${campusId}::${scopeGroup}`
      const cached = timesCache.get(key)
      if (cached) return cached
      const ownRow = configRows.find(
        (r) => r.campusId === campusId && r.scopeGroup === scopeGroup && r.periodTimesJson && r.periodTimesJson !== "[]"
      )
      const row = ownRow || configRows.find((r) => r.scopeGroup === scopeGroup) || null
      const times = parseTimetableConfigRow(row, {
        academicYearId: payload.academicYearId,
        semester,
        campusId,
        scopeGroup: (scopeGroup as ManageableScopeGroup) || "TRUNG_HOC",
      }).periodTimes
      timesCache.set(key, times)
      return times
    }

    const summary = analyzeSystemTeacherConflicts({
      slots: slots
        .filter((s) => s.versionId && versionById.has(s.versionId))
        .map((s) => {
          const v = versionById.get(s.versionId!)!
          return {
            id: s.id,
            versionId: v.id,
            versionCode: v.code,
            scopeGroup: v.scopeGroup,
            campusId: s.campusId || v.campusId,
            classId: s.classId || "",
            className: s.className,
            dayOfWeek: s.dayOfWeek,
            session: s.session,
            periodNumber: s.periodNumber,
            weekType: s.weekType,
            subjectId: s.subjectId,
            subjectName: s.subjectName,
            isLocked: s.isLocked,
            teacherId: s.teacherId,
            coTeacherId: s.coTeacherId,
            assistantTeacherId: s.assistantTeacherId,
            altTeacherId: s.altTeacherId,
            altSubjectName: s.altSubjectName,
          }
        }),
      periodTimesFor,
      travelRules: travelRows.map((tr) => ({
        fromCampusId: tr.fromCampusId,
        toCampusId: tr.toCampusId,
        minTravelMinutes: tr.minTravelMinutes,
        allowSameSession: tr.allowSameSession,
        allowSameDay: tr.allowSameDay,
      })),
      campusNameById: Object.fromEntries(campuses.map((c) => [c.id, formatCampusDisplayName(c)])),
      teacherNameById: Object.fromEntries(
        teachers.map((t) => [t.id, t.teacherCode ? `${t.teacherName} (${t.teacherCode})` : t.teacherName])
      ),
      combinedGroups: combinedGroupRows,
    })

    // Tài khoản giới hạn cơ sở chỉ thấy xung đột có liên quan tới cơ sở mình phụ trách.
    const rows = authCtx.isFullAccess
      ? summary.rows
      : summary.rows.filter(
          (r) => authCtx.allowedCampusIds.includes(r.a.campusId) || authCtx.allowedCampusIds.includes(r.b.campusId)
        )

    return {
      success: true as const,
      ...summary,
      rows,
      versionCount: versions.length,
      travelRuleCount: travelRows.length,
      configuredCampusCount: new Set(
        configRows.filter((r) => r.periodTimesJson && r.periodTimesJson !== "[]").map((r) => r.campusId)
      ).size,
      campusCount: campuses.length,
    }
  } catch (err) {
    return formatActionError(err)
  }
}
