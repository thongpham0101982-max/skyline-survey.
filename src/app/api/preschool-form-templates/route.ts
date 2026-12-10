import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requireAdminOrLeadershipSession } from "@/lib/security-guard"
import { ensurePreschoolWorkflowSchema, generateId } from "@/lib/preschool-workflow-db"
import {
  DEFAULT_PRESCHOOL_LETTER_TEMPLATES,
  PRESCHOOL_FORM_REGISTRY,
  normalizePreschoolSystem,
} from "@/lib/preschool-workflow"

export const dynamic = "force-dynamic"

/**
 * GET /api/preschool-form-templates
 * Trả về danh sách đầy đủ mẫu phiếu Mầm non (Hệ S, Hệ Global, Tâm lý, Thư chúc mừng, Thư cảm ơn & Kết quả khảo sát)
 * đã hợp nhất giữa cấu hình chuẩn hệ thống và bản tùy biến lưu trong CSDL (PreschoolFormTemplate).
 *
 * Query params:
 * - code: mã biểu mẫu cụ thể (vd: BM.KTĐBCL.08, BM.KTĐBCL.09, BM.KTĐBCL.17, BM.KTĐBCL.04, KQ_KHAO_SAT)
 * - category: INPUT_S | INPUT_GLOBAL | PSYCHOLOGY | PROBATION | LETTER_CONGRATS | LETTER_THANK_YOU_RESULT | RESULT_SUMMARY
 * - surveySystem: ALL | HE_S | HE_GLOBAL
 * - campusCode: ALL | CS1..CS5
 * - includeCriteria: "1" -> đính kèm danh sách lĩnh vực & tiêu chí thực tế từ CSDL (fallback về defaultCriteria)
 */
export async function GET(req: NextRequest) {
  try {
    const authCtx = await requireAdminOrLeadershipSession()
    if (!authCtx.ok) {
      // Allow any authenticated staff (non-PARENT/non-STUDENT) to read templates
      const { auth } = await import("@/lib/auth")
      const session = await auth()
      const role = String((session?.user as any)?.role || "").toUpperCase()
      if (!session?.user || !role || role === "PARENT" || role === "STUDENT") {
        return NextResponse.json({ error: "Chưa đăng nhập hoặc không có quyền xem biểu mẫu" }, { status: 401 })
      }
    }
    await ensurePreschoolWorkflowSchema()
    const { searchParams } = new URL(req.url)
    const codeFilter = searchParams.get("code")?.trim() || ""
    const categoryFilter = searchParams.get("category")?.trim() || ""
    const systemFilter = searchParams.get("surveySystem")?.trim() || ""
    const campusFilter = searchParams.get("campusCode")?.trim() || ""
    const includeCriteria = searchParams.get("includeCriteria") === "1"

    const dbRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PreschoolFormTemplate" WHERE "isActive" = 1 ORDER BY "category" ASC, "code" ASC`
    )

    const dbMap = new Map<string, any>()
    for (const row of dbRows) {
      dbMap.set(`${row.code}__${row.surveySystem || "ALL"}__${row.campusCode || "ALL"}`, row)
    }

    // Build unified catalog from PRESCHOOL_FORM_REGISTRY + DEFAULT_PRESCHOOL_LETTER_TEMPLATES
    const items: any[] = []

    for (const def of Object.values(PRESCHOOL_FORM_REGISTRY)) {
      const category =
        def.category === "NHA_TRE"
          ? "INPUT_S"
          : def.category === "MAU_GIAO_S"
            ? "INPUT_S"
            : def.category === "MAU_GIAO_GLOBAL"
              ? "INPUT_GLOBAL"
              : def.category === "TAM_LY"
                ? "PSYCHOLOGY"
                : def.code === "BM.KTĐBCL.17"
                  ? "LETTER_CONGRATS"
                  : "LETTER_THANK_YOU_RESULT"

      const defaultLetter = DEFAULT_PRESCHOOL_LETTER_TEMPLATES[def.code]
      const sysKey = def.system || "ALL"
      const custom =
        dbMap.get(`${def.code}__${systemFilter || sysKey}__${campusFilter || "ALL"}`) ||
        dbMap.get(`${def.code}__${sysKey}__ALL`) ||
        dbMap.get(`${def.code}__ALL__ALL`) ||
        null

      items.push({
        id: custom?.id || null,
        code: def.code,
        category: custom?.category || category,
        surveySystem: custom?.surveySystem || sysKey,
        ageGroup: custom?.ageGroup || def.ageGroupLabel,
        campusCode: custom?.campusCode || "ALL",
        title: custom?.title || defaultLetter?.title || def.title,
        shortTitle: def.shortTitle,
        subtitle: custom?.subtitle || defaultLetter?.subtitle || def.confirmationNote,
        version: custom?.version || def.version,
        bodyTemplate: custom?.bodyTemplate ?? defaultLetter?.bodyTemplate ?? "",
        footerTemplate: custom?.footerTemplate ?? defaultLetter?.footerTemplate ?? def.confirmationNote,
        directorName: custom?.directorName || "",
        headerConfigJson: custom?.headerConfigJson || null,
        isCustomized: Boolean(custom),
        updatedAt: custom?.updatedAt || null,
        updatedBy: custom?.updatedBy || null,
        defaultCriteria: def.defaultCriteria || [],
      })
    }

    // Add KQ_KHAO_SAT (Phiếu tổng hợp kết quả khảo sát)
    const kqDef = DEFAULT_PRESCHOOL_LETTER_TEMPLATES["KQ_KHAO_SAT"]
    const kqCustom =
      dbMap.get(`KQ_KHAO_SAT__${systemFilter || "ALL"}__${campusFilter || "ALL"}`) ||
      dbMap.get(`KQ_KHAO_SAT__ALL__ALL`) ||
      null
    items.push({
      id: kqCustom?.id || null,
      code: "KQ_KHAO_SAT",
      category: "RESULT_SUMMARY",
      surveySystem: kqCustom?.surveySystem || "ALL",
      ageGroup: "Tất cả nhóm tuổi Mầm non",
      campusCode: kqCustom?.campusCode || "ALL",
      title: kqCustom?.title || kqDef.title,
      shortTitle: "Kết quả khảo sát",
      subtitle: kqCustom?.subtitle || kqDef.subtitle,
      version: kqCustom?.version || "2026.2",
      bodyTemplate: kqCustom?.bodyTemplate ?? kqDef.bodyTemplate,
      footerTemplate: kqCustom?.footerTemplate ?? kqDef.footerTemplate,
      directorName: kqCustom?.directorName || "",
      headerConfigJson: kqCustom?.headerConfigJson || null,
      isCustomized: Boolean(kqCustom),
      updatedAt: kqCustom?.updatedAt || null,
      updatedBy: kqCustom?.updatedBy || null,
      defaultCriteria: [],
    })

    // Include any extra custom DB templates not in default registry (e.g., extra psychology forms or campus-specific letters)
    for (const row of dbRows) {
      const alreadyExists = items.some(
        (it) =>
          it.code === row.code &&
          it.surveySystem === (row.surveySystem || "ALL") &&
          it.campusCode === (row.campusCode || "ALL")
      )
      if (!alreadyExists) {
        items.push({
          id: row.id,
          code: row.code,
          category: row.category,
          surveySystem: row.surveySystem || "ALL",
          ageGroup: row.ageGroup || "",
          campusCode: row.campusCode || "ALL",
          title: row.title,
          shortTitle: row.title,
          subtitle: row.subtitle || "",
          version: row.version || "2026.2",
          bodyTemplate: row.bodyTemplate || "",
          footerTemplate: row.footerTemplate || "",
          directorName: row.directorName || "",
          headerConfigJson: row.headerConfigJson || null,
          isCustomized: true,
          updatedAt: row.updatedAt,
          updatedBy: row.updatedBy,
          defaultCriteria: [],
        })
      }
    }

    let filtered = items
    if (codeFilter) {
      filtered = filtered.filter((i) => i.code === codeFilter)
    }
    if (categoryFilter) {
      filtered = filtered.filter((i) => i.category === categoryFilter)
    }
    if (systemFilter && systemFilter !== "ALL") {
      const normSys = normalizePreschoolSystem(systemFilter)
      filtered = filtered.filter((i) => i.surveySystem === "ALL" || i.surveySystem === normSys)
    }

    if (includeCriteria) {
      // Load live areas + criteria from DB so preview shows the real configured criteria
      const liveAreas = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "PreschoolDevArea" WHERE "status" = 'ACTIVE' ORDER BY "sortOrder" ASC`
      )
      const liveCriteria = await prisma.$queryRawUnsafe<any[]>(
        `SELECT c.* FROM "PreschoolDevCriteria" c
         JOIN "PreschoolDevArea" a ON a."id" = c."areaId"
         WHERE c."status" = 'ACTIVE' AND a."status" = 'ACTIVE'
         ORDER BY a."sortOrder" ASC, c."sortOrder" ASC, c."code" ASC`
      )
      const areaMap = new Map<string, any>()
      for (const a of liveAreas) areaMap.set(a.id, a)

      for (const item of filtered) {
        if (item.category === "INPUT_S" || item.category === "INPUT_GLOBAL" || item.category === "PSYCHOLOGY") {
          const targetAreaType = item.category === "PSYCHOLOGY" ? "PSYCHOLOGY" : "INPUT"
          const targetSys =
            item.category === "INPUT_GLOBAL"
              ? "HE_GLOBAL"
              : item.category === "INPUT_S"
                ? "HE_S"
                : "ALL"

          const matchedDbCriteria = liveCriteria.filter((c) => {
            const area = areaMap.get(c.areaId)
            if (!area || area.type !== targetAreaType) return false
            if (targetAreaType === "INPUT" && item.ageGroup && c.ageGroup !== item.ageGroup) {
              return false
            }
            const cSys = c.surveySystem || "ALL"
            if (c.formCode && c.formCode === item.code) return true
            if (targetSys === "ALL") return true
            return cSys === "ALL" || cSys === targetSys
          })

          if (matchedDbCriteria.length > 0) {
            item.criteria = matchedDbCriteria.map((c) => ({
              id: c.id,
              code: c.code,
              area: areaMap.get(c.areaId)?.name || "Đánh giá phát triển",
              areaColor: areaMap.get(c.areaId)?.color || "#00736E",
              name: c.name,
              surveySystem: c.surveySystem || "ALL",
              formCode: c.formCode || null,
            }))
            item.criteriaSource = "DATABASE"
          } else {
            item.criteria = (item.defaultCriteria || []).map((c: any) => ({
              code: c.code,
              area: c.area,
              areaColor: "#00736E",
              name: c.name,
              surveySystem: item.surveySystem,
              formCode: item.code,
            }))
            item.criteriaSource = "DEFAULT_REGISTRY"
          }
        }
      }
    }

    return NextResponse.json({
      templates: filtered,
      customRecords: dbRows,
    })
  } catch (e: any) {
    console.error("GET /api/preschool-form-templates error:", e)
    return NextResponse.json({ error: e.message || "Lỗi tải danh mục mẫu phiếu" }, { status: 500 })
  }
}

/**
 * POST /api/preschool-form-templates
 * Lưu hoặc cập nhật (upsert) cấu hình mẫu phiếu / thư / kết quả khảo sát Mầm non.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    await ensurePreschoolWorkflowSchema()

    const body = await req.json()
    const code = String(body.code || "").trim()
    const category = String(body.category || "").trim()
    const surveySystem = String(body.surveySystem || "ALL").trim()
    const campusCode = String(body.campusCode || "ALL").trim()
    const title = String(body.title || "").trim()

    if (!code || !category || !title) {
      return NextResponse.json({ error: "Thiếu thông tin bắt buộc (code, category, title)" }, { status: 400 })
    }

    const nowIso = new Date().toISOString()
    const actorName = (ctx as any)?.fullName || (ctx as any)?.email || "Admin"

    const existing = await prisma.$queryRawUnsafe<any[]>(
      `SELECT "id" FROM "PreschoolFormTemplate"
       WHERE "code" = ? AND "surveySystem" = ? AND "campusCode" = ?
       LIMIT 1`,
      code,
      surveySystem,
      campusCode
    )

    if (existing.length > 0) {
      await prisma.$executeRawUnsafe(
        `UPDATE "PreschoolFormTemplate"
         SET "category" = ?, "ageGroup" = ?, "title" = ?, "subtitle" = ?, "version" = ?,
             "headerConfigJson" = ?, "bodyTemplate" = ?, "footerTemplate" = ?,
             "directorName" = ?, "isActive" = 1, "updatedBy" = ?, "updatedAt" = ?
         WHERE "id" = ?`,
        category,
        body.ageGroup || null,
        title,
        body.subtitle || null,
        body.version || "2026.2",
        body.headerConfigJson ? (typeof body.headerConfigJson === "string" ? body.headerConfigJson : JSON.stringify(body.headerConfigJson)) : null,
        body.bodyTemplate ?? null,
        body.footerTemplate ?? null,
        body.directorName || null,
        actorName,
        nowIso,
        existing[0].id
      )
      return NextResponse.json({ success: true, id: existing[0].id, action: "UPDATED" })
    }

    const newId = generateId("pft")
    await prisma.$executeRawUnsafe(
      `INSERT INTO "PreschoolFormTemplate"
        ("id", "code", "category", "surveySystem", "ageGroup", "campusCode", "title", "subtitle", "version",
         "headerConfigJson", "bodyTemplate", "footerTemplate", "directorName", "isActive", "updatedBy", "createdAt", "updatedAt")
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      newId,
      code,
      category,
      surveySystem,
      body.ageGroup || null,
      campusCode,
      title,
      body.subtitle || null,
      body.version || "2026.2",
      body.headerConfigJson ? (typeof body.headerConfigJson === "string" ? body.headerConfigJson : JSON.stringify(body.headerConfigJson)) : null,
      body.bodyTemplate ?? null,
      body.footerTemplate ?? null,
      body.directorName || null,
      actorName,
      nowIso,
      nowIso
    )
    return NextResponse.json({ success: true, id: newId, action: "CREATED" })
  } catch (e: any) {
    console.error("POST /api/preschool-form-templates error:", e)
    return NextResponse.json({ error: e.message || "Lỗi lưu cấu hình mẫu phiếu" }, { status: 500 })
  }
}

/**
 * DELETE /api/preschool-form-templates?id=... (hoặc code=...&surveySystem=...&campusCode=...)
 * Khôi phục mẫu về mặc định bằng cách xóa bản ghi tùy biến.
 */
export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    await ensurePreschoolWorkflowSchema()

    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")
    const code = searchParams.get("code")
    const surveySystem = searchParams.get("surveySystem") || "ALL"
    const campusCode = searchParams.get("campusCode") || "ALL"

    if (id) {
      await prisma.$executeRawUnsafe(`DELETE FROM "PreschoolFormTemplate" WHERE "id" = ?`, id)
      return NextResponse.json({ success: true })
    }
    if (code) {
      await prisma.$executeRawUnsafe(
        `DELETE FROM "PreschoolFormTemplate" WHERE "code" = ? AND "surveySystem" = ? AND "campusCode" = ?`,
        code,
        surveySystem,
        campusCode
      )
      return NextResponse.json({ success: true })
    }
    return NextResponse.json({ error: "Thiếu id hoặc code để xóa/khôi phục" }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Lỗi xóa mẫu phiếu" }, { status: 500 })
  }
}
