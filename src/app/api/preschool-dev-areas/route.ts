import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requireAdminOrLeadershipSession } from "@/lib/security-guard"
import { ensurePreschoolWorkflowSchema, generateId } from "@/lib/preschool-workflow-db"
import { PRESCHOOL_FORM_REGISTRY, normalizePreschoolSystem } from "@/lib/preschool-workflow"

export async function GET(req: NextRequest) {
  try {
    await ensurePreschoolWorkflowSchema()
    const { searchParams } = new URL(req.url)
    const ageGroup = searchParams.get("ageGroup")
    const type = searchParams.get("type") || "INPUT"
    const rawSystem = searchParams.get("surveySystem")
    const formCode = searchParams.get("formCode")
    const exactSystem = searchParams.get("exactSystem") === "1"

    const areas = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PreschoolDevArea" WHERE "status" = 'ACTIVE' AND "type" = ? ORDER BY "sortOrder" ASC`,
      type
    )

    const criteriaRows = await prisma.$queryRawUnsafe<any[]>(
      `SELECT * FROM "PreschoolDevCriteria" WHERE "status" = 'ACTIVE' ${ageGroup ? `AND "ageGroup" = ?` : ""} ORDER BY "sortOrder" ASC`,
      ...(ageGroup ? [ageGroup] : [])
    )

    const normSystem =
      rawSystem && rawSystem !== "ALL" ? normalizePreschoolSystem(rawSystem) : null

    const filteredCriteria = criteriaRows.filter((c) => {
      const cSys = c.surveySystem || "ALL"
      if (formCode && c.formCode) {
        return c.formCode === formCode
      }
      if (!normSystem) return true
      if (exactSystem) return cSys === normSystem
      return cSys === "ALL" || cSys === normSystem
    })

    const byArea = new Map<string, any[]>()
    for (const c of filteredCriteria) {
      if (!byArea.has(c.areaId)) byArea.set(c.areaId, [])
      byArea.get(c.areaId)!.push({
        ...c,
        surveySystem: c.surveySystem || "ALL",
        formCode: c.formCode || null,
      })
    }

    const result = areas.map((a) => ({
      ...a,
      criteria: byArea.get(a.id) || [],
    }))

    return NextResponse.json(result)
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    await ensurePreschoolWorkflowSchema()

    const body = await req.json()
    const { action } = body

    if (action === "CREATE_AREA") {
      const { code, name, description, color, type } = body
      if (!code || !name) return NextResponse.json({ error: "Cần nhập Mã và Tên" }, { status: 400 })
      const count = await (prisma as any).preschoolDevArea.count({ where: { type: type || "INPUT" } })
      const area = await (prisma as any).preschoolDevArea.create({
        data: {
          code,
          name,
          description: description || null,
          color: color || null,
          type: type || "INPUT",
          sortOrder: count,
        },
      })
      return NextResponse.json(area)
    }

    if (action === "CREATE_CRITERIA") {
      const { areaId, code, name, ageGroup, surveySystem, formCode } = body
      if (!areaId || !code || !name || !ageGroup) {
        return NextResponse.json({ error: "Cần nhập đầy đủ Lĩnh vực, Mã, Tên, Nhóm tuổi" }, { status: 400 })
      }
      const count = await (prisma as any).preschoolDevCriteria.count({ where: { areaId } })
      const id = generateId("pdc")
      const nowIso = new Date().toISOString()
      const effSystem = surveySystem && surveySystem !== "ALL" ? normalizePreschoolSystem(surveySystem) : "ALL"
      await prisma.$executeRawUnsafe(
        `INSERT INTO "PreschoolDevCriteria" ("id", "areaId", "code", "name", "ageGroup", "surveySystem", "formCode", "sortOrder", "status", "createdAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
        id,
        areaId,
        code,
        name,
        ageGroup,
        effSystem,
        formCode || null,
        count,
        nowIso
      )
      return NextResponse.json({
        id,
        areaId,
        code,
        name,
        ageGroup,
        surveySystem: effSystem,
        formCode: formCode || null,
        sortOrder: count,
        status: "ACTIVE",
      })
    }

    // Khởi tạo / bổ sung tiêu chí chuẩn từ PRESCHOOL_FORM_REGISTRY cho Hệ Global hoặc Tâm lý BM.KTĐBCL.09
    if (action === "INIT_STANDARD_CRITERIA") {
      const { formCode, ageGroup, type } = body
      const def = formCode ? PRESCHOOL_FORM_REGISTRY[formCode] : null
      if (!def || !def.defaultCriteria?.length) {
        return NextResponse.json({ error: "Không tìm thấy khung tiêu chí chuẩn cho mã biểu mẫu này" }, { status: 400 })
      }
      const targetType = type || (def.category === "TAM_LY" ? "PSYCHOLOGY" : "INPUT")
      const targetAgeGroup = ageGroup || def.ageGroupLabel
      const targetSystem = def.system || "ALL"
      const nowIso = new Date().toISOString()

      // Group defaultCriteria by area name
      const areaGroups = new Map<string, typeof def.defaultCriteria>()
      for (const c of def.defaultCriteria) {
        if (!areaGroups.has(c.area)) areaGroups.set(c.area, [])
        areaGroups.get(c.area)!.push(c)
      }

      let createdCriteria = 0
      let areaOrder = 0
      for (const [areaName, crits] of areaGroups.entries()) {
        areaOrder++
        const areaSlug =
          `${targetType}_` +
          areaName
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^A-Za-z0-9]+/g, "_")
            .replace(/^_|_$/g, "")
            .toUpperCase()
            .slice(0, 28)

        let existingAreas = await prisma.$queryRawUnsafe<any[]>(
          `SELECT * FROM "PreschoolDevArea" WHERE "type" = ? AND (LOWER("name") = LOWER(?) OR "code" = ?) LIMIT 1`,
          targetType,
          areaName,
          areaSlug
        )
        let areaId = existingAreas[0]?.id
        if (!areaId) {
          areaId = generateId("pda")
          await prisma.$executeRawUnsafe(
            `INSERT INTO "PreschoolDevArea" ("id", "code", "name", "description", "sortOrder", "status", "color", "type", "createdAt")
             VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
            areaId,
            areaSlug,
            areaName,
            `Lĩnh vực ${areaName}`,
            areaOrder,
            targetType === "PSYCHOLOGY" ? "#00736E" : "#00A19A",
            targetType,
            nowIso
          )
        }

        for (let i = 0; i < crits.length; i++) {
          const crit = crits[i]
          const dup = await prisma.$queryRawUnsafe<any[]>(
            `SELECT "id" FROM "PreschoolDevCriteria" WHERE "areaId" = ? AND "code" = ? AND "ageGroup" = ? LIMIT 1`,
            areaId,
            crit.code,
            targetAgeGroup
          )
          if (dup.length === 0) {
            await prisma.$executeRawUnsafe(
              `INSERT INTO "PreschoolDevCriteria" ("id", "areaId", "code", "name", "ageGroup", "surveySystem", "formCode", "sortOrder", "status", "createdAt")
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
              generateId("pdc"),
              areaId,
              crit.code,
              crit.name,
              targetAgeGroup,
              targetSystem,
              def.code,
              i + 1,
              nowIso
            )
            createdCriteria++
          }
        }
      }

      return NextResponse.json({ success: true, createdCriteria, formCode: def.code })
    }

    // Đồng bộ toàn bộ mẫu phiếu theo đúng 2 hệ chuẩn (Hệ S & Hệ Global) + Tâm lý BM.09 + chuẩn hóa lỗi tên GLOBA
    if (action === "SYNC_ALL_FORMS_BY_SYSTEM") {
      const nowIso = new Date().toISOString()
      let syncedCriteria = 0

      // 1. Sửa tên GLOBA -> Hệ Global trong PreschoolAssessmentConfig nếu tồn tại
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE "PreschoolAssessmentConfig"
           SET "name" = 'Hệ Global', "code" = CASE WHEN UPPER("code") = 'GLOBA' THEN 'HE_GLOBAL' ELSE "code" END
           WHERE UPPER("name") LIKE '%GLOBA%' AND UPPER("name") NOT LIKE '%GLOBAL%'`
        )
      } catch {}

      // 2. Đảm bảo lĩnh vực Tiếng Anh (Hệ Global) & tiêu chí chuẩn cho BM.KTĐBCL.08, 06, 07
      const globalForms = ["BM.KTĐBCL.08", "BM.KTĐBCL.06", "BM.KTĐBCL.07"]
      const engAreaCode = "TIENG_ANH_GLOBAL"
      let engAreas = await prisma.$queryRawUnsafe<any[]>(
        `SELECT "id" FROM "PreschoolDevArea" WHERE "code" = ? AND "type" = 'INPUT' LIMIT 1`,
        engAreaCode
      )
      let engAreaId = engAreas[0]?.id
      if (!engAreaId) {
        engAreaId = generateId("pda")
        await prisma.$executeRawUnsafe(
          `INSERT INTO "PreschoolDevArea" ("id", "code", "name", "description", "sortOrder", "status", "color", "type", "createdAt")
           VALUES (?, ?, ?, ?, 10, 'ACTIVE', '#00A19A', 'INPUT', ?)`,
          engAreaId,
          engAreaCode,
          "Tiếp xúc & Phản xạ Tiếng Anh (Hệ Global)",
          "Đánh giá mức độ tiếp xúc, phản xạ và tự tin giao tiếp tiếng Anh cho trẻ đăng ký Hệ Global",
          nowIso
        )
      }

      for (const fCode of globalForms) {
        const def = PRESCHOOL_FORM_REGISTRY[fCode]
        if (!def) continue
        const engCrits = (def.defaultCriteria || []).filter((c) => c.code.includes("EN_"))
        for (let i = 0; i < engCrits.length; i++) {
          const crit = engCrits[i]
          const dup = await prisma.$queryRawUnsafe<any[]>(
            `SELECT "id" FROM "PreschoolDevCriteria" WHERE "areaId" = ? AND "code" = ? AND "ageGroup" = ? LIMIT 1`,
            engAreaId,
            crit.code,
            def.ageGroupLabel
          )
          if (dup.length === 0) {
            await prisma.$executeRawUnsafe(
              `INSERT INTO "PreschoolDevCriteria" ("id", "areaId", "code", "name", "ageGroup", "surveySystem", "formCode", "sortOrder", "status", "createdAt")
               VALUES (?, ?, ?, ?, ?, 'HE_GLOBAL', ?, ?, 'ACTIVE', ?)`,
              generateId("pdc"),
              engAreaId,
              crit.code,
              crit.name,
              def.ageGroupLabel,
              fCode,
              i + 1,
              nowIso
            )
            syncedCriteria++
          }
        }
      }

      // 3. Đảm bảo khung Tâm lý BM.KTĐBCL.09 có sẵn trong CSDL
      const psyDef = PRESCHOOL_FORM_REGISTRY["BM.KTĐBCL.09"]
      if (psyDef?.defaultCriteria?.length) {
        const psyGroups = new Map<string, typeof psyDef.defaultCriteria>()
        for (const c of psyDef.defaultCriteria) {
          if (!psyGroups.has(c.area)) psyGroups.set(c.area, [])
          psyGroups.get(c.area)!.push(c)
        }
        let pOrder = 0
        for (const [areaName, crits] of psyGroups.entries()) {
          pOrder++
          const areaSlug =
            "PSYCHOLOGY_" +
            areaName
              .normalize("NFD")
              .replace(/[\u0300-\u036f]/g, "")
              .replace(/[^A-Za-z0-9]+/g, "_")
              .replace(/^_|_$/g, "")
              .toUpperCase()
              .slice(0, 26)
          let pAreas = await prisma.$queryRawUnsafe<any[]>(
            `SELECT "id" FROM "PreschoolDevArea" WHERE "type" = 'PSYCHOLOGY' AND (LOWER("name") = LOWER(?) OR "code" = ?) LIMIT 1`,
            areaName,
            areaSlug
          )
          let pAreaId = pAreas[0]?.id
          if (!pAreaId) {
            pAreaId = generateId("pda")
            await prisma.$executeRawUnsafe(
              `INSERT INTO "PreschoolDevArea" ("id", "code", "name", "description", "sortOrder", "status", "color", "type", "createdAt")
               VALUES (?, ?, ?, ?, ?, 'ACTIVE', '#00736E', 'PSYCHOLOGY', ?)`,
              pAreaId,
              areaSlug,
              areaName,
              `Hạng mục sàng lọc tâm lý: ${areaName}`,
              pOrder,
              nowIso
            )
          }
          for (let i = 0; i < crits.length; i++) {
            const crit = crits[i]
            const dup = await prisma.$queryRawUnsafe<any[]>(
              `SELECT "id" FROM "PreschoolDevCriteria" WHERE "areaId" = ? AND "code" = ? AND "ageGroup" = ? LIMIT 1`,
              pAreaId,
              crit.code,
              psyDef.ageGroupLabel
            )
            if (dup.length === 0) {
              await prisma.$executeRawUnsafe(
                `INSERT INTO "PreschoolDevCriteria" ("id", "areaId", "code", "name", "ageGroup", "surveySystem", "formCode", "sortOrder", "status", "createdAt")
                 VALUES (?, ?, ?, ?, ?, 'ALL', 'BM.KTĐBCL.09', ?, 'ACTIVE', ?)`,
                generateId("pdc"),
                pAreaId,
                crit.code,
                crit.name,
                psyDef.ageGroupLabel,
                i + 1,
                nowIso
              )
              syncedCriteria++
            }
          }
        }
      }

      return NextResponse.json({ success: true, syncedCriteria })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (e: any) {
    if (e.code === "P2002" || String(e.message || "").includes("UNIQUE")) {
      return NextResponse.json({ error: "Mã tiêu chí đã tồn tại trong lĩnh vực và nhóm tuổi này" }, { status: 409 })
    }
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function PUT(req: NextRequest) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    await ensurePreschoolWorkflowSchema()

    const body = await req.json()
    const { action, id } = body
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 })

    if (action === "UPDATE_AREA") {
      const updated = await (prisma as any).preschoolDevArea.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.description !== undefined ? { description: body.description } : {}),
          ...(body.color !== undefined ? { color: body.color } : {}),
          ...(body.sortOrder !== undefined ? { sortOrder: body.sortOrder } : {}),
          ...(body.status !== undefined ? { status: body.status } : {}),
        },
      })
      return NextResponse.json(updated)
    }

    if (action === "UPDATE_CRITERIA") {
      const sets: string[] = []
      const vals: any[] = []
      if (body.name !== undefined) {
        sets.push(`"name" = ?`)
        vals.push(body.name)
      }
      if (body.ageGroup !== undefined) {
        sets.push(`"ageGroup" = ?`)
        vals.push(body.ageGroup)
      }
      if (body.surveySystem !== undefined) {
        sets.push(`"surveySystem" = ?`)
        vals.push(body.surveySystem === "ALL" ? "ALL" : normalizePreschoolSystem(body.surveySystem))
      }
      if (body.formCode !== undefined) {
        sets.push(`"formCode" = ?`)
        vals.push(body.formCode || null)
      }
      if (body.sortOrder !== undefined) {
        sets.push(`"sortOrder" = ?`)
        vals.push(body.sortOrder)
      }
      if (body.status !== undefined) {
        sets.push(`"status" = ?`)
        vals.push(body.status)
      }
      if (sets.length > 0) {
        await prisma.$executeRawUnsafe(
          `UPDATE "PreschoolDevCriteria" SET ${sets.join(", ")} WHERE "id" = ?`,
          ...vals,
          id
        )
      }
      const rows = await prisma.$queryRawUnsafe<any[]>(
        `SELECT * FROM "PreschoolDevCriteria" WHERE "id" = ? LIMIT 1`,
        id
      )
      return NextResponse.json(rows[0] || { id })
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const ctx = await requireAdminOrLeadershipSession()
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const { searchParams } = new URL(req.url)
    const type = searchParams.get("type")
    const id = searchParams.get("id")
    const ids = searchParams.get("ids")

    if (type === "area") {
      if (ids) {
        const idList = ids.split(",").filter(Boolean)
        await (prisma as any).preschoolDevArea.deleteMany({ where: { id: { in: idList } } })
      } else if (id) {
        await (prisma as any).preschoolDevArea.delete({ where: { id } })
      }
      return NextResponse.json({ success: true })
    }

    if (type === "criteria") {
      if (ids) {
        const idList = ids.split(",").filter(Boolean)
        await (prisma as any).preschoolDevCriteria.deleteMany({ where: { id: { in: idList } } })
      } else if (id) {
        await (prisma as any).preschoolDevCriteria.delete({ where: { id } })
      }
      return NextResponse.json({ success: true })
    }

    return NextResponse.json({ error: "Invalid type" }, { status: 400 })
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 })
  }
}
