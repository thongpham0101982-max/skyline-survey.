import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { canAccessTeacherPortfolio, resolveTeacherPortfolioScope } from "@/lib/teacher-portfolio/permissions"
import { ensureTeacherPortfolioSchema } from "@/lib/teacher-portfolio/schemaEnsure"

export const dynamic = "force-dynamic"

async function ensureSlcAvatarTable() {
  try {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE IF NOT EXISTS "slc_community_profiles" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL UNIQUE,
        "teacherId" TEXT,
        "fullName" TEXT,
        "avatarUrl" TEXT,
        "campusId" TEXT,
        "campusName" TEXT,
        "mainSubject" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `)
  } catch {
    // Already exists
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ teacherId: string }> }
) {
  try {
    const session = await auth()
    if (!session?.user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập." }, { status: 401 })
    }

    const { teacherId } = await context.params
    const user = session.user as any
    const scope = await resolveTeacherPortfolioScope(user.id, user.role, {
      email: user.email,
      name: user.name,
    })

    const teacher = await prisma.teacher.findUnique({
      where: { id: teacherId },
      include: {
        campus: { select: { id: true, campusName: true } },
        departmentAssignments: { select: { departmentId: true } },
        mainSubjectRel: { select: { subjectName: true } },
      },
    })

    if (!teacher) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ giáo viên." }, { status: 404 })
    }

    const isSelf = scope.actorTeacherId === teacher.id
    const isAdminOrManager =
      scope.roleTier === "SYSTEM_ADMIN" ||
      scope.roleTier === "BAN_DHCM_KTDBCL" ||
      scope.roleTier === "CAMPUS_MANAGER"

    const access = canAccessTeacherPortfolio(scope, {
      teacherId: teacher.id,
      campusIds: [teacher.campusId],
      departmentIds: [
        ...(teacher.departmentId ? [teacher.departmentId] : []),
        ...teacher.departmentAssignments.map((d) => d.departmentId),
      ],
    })

    if (!access.allowed || (!isSelf && !isAdminOrManager)) {
      return NextResponse.json(
        { error: "Bạn không có quyền chỉnh sửa thông tin cá nhân của giáo viên này." },
        { status: 403 }
      )
    }

    const body = await request.json().catch(() => ({}))
    const pAny = prisma as any

    // 1. Update avatarUrl if provided in payload
    if ("avatarUrl" in body) {
      const rawAvatar = body.avatarUrl
      let cleanAvatar: string | null = null

      if (rawAvatar !== null && rawAvatar !== "") {
        if (typeof rawAvatar !== "string") {
          return NextResponse.json({ error: "Dữ liệu ảnh không hợp lệ." }, { status: 400 })
        }
        const trimmed = rawAvatar.trim()
        if (!/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)) {
          return NextResponse.json(
            { error: "Chỉ hỗ trợ định dạng ảnh PNG, JPG hoặc WebP." },
            { status: 400 }
          )
        }
        const b64 = trimmed.replace(/^data:image\/\w+;base64,/i, "")
        const sizeMb = Buffer.from(b64, "base64").length / (1024 * 1024)
        if (sizeMb > 2) {
          return NextResponse.json(
            { error: `Dung lượng ảnh (${sizeMb.toFixed(2)}MB) vượt quá giới hạn 2MB.` },
            { status: 400 }
          )
        }
        cleanAvatar = trimmed
      }

      await ensureSlcAvatarTable()
      if (pAny.slcCommunityProfile) {
        await pAny.slcCommunityProfile.upsert({
          where: { userId: teacher.userId },
          create: {
            userId: teacher.userId,
            teacherId: teacher.id,
            fullName: teacher.teacherName,
            avatarUrl: cleanAvatar,
            campusId: teacher.campusId,
            campusName: teacher.campus?.campusName || null,
            mainSubject: teacher.mainSubjectRel?.subjectName || null,
          },
          update: {
            avatarUrl: cleanAvatar,
            teacherId: teacher.id,
            fullName: teacher.teacherName,
          },
        })
      }
    }

    // 2. Update allowed Teacher fields (phone, dateOfBirth)
    const teacherUpdates: Record<string, any> = {}
    if ("phone" in body) {
      const phone = String(body.phone || "").trim()
      teacherUpdates.phone = phone || null
    }
    if ("dateOfBirth" in body) {
      const dobRaw = String(body.dateOfBirth || "").trim()
      if (!dobRaw) {
        teacherUpdates.dateOfBirth = null
      } else {
        const dt = new Date(dobRaw)
        if (!Number.isNaN(dt.getTime())) {
          teacherUpdates.dateOfBirth = dt
        }
      }
    }
    if (Object.keys(teacherUpdates).length > 0) {
      await prisma.teacher.update({
        where: { id: teacher.id },
        data: teacherUpdates,
      })
    }

    // 3. Upsert extended portfolio bio fields
    const hasBioFields = [
      "headline",
      "bio",
      "qualification",
      "specialization",
      "certificates",
      "teachingPhilosophy",
    ].some((k) => k in body)

    if (hasBioFields) {
      await ensureTeacherPortfolioSchema()
      const nowIso = new Date().toISOString()
      const headline = String(body.headline || "").trim().slice(0, 160)
      const bio = String(body.bio || "").trim().slice(0, 1500)
      const qualification = String(body.qualification || "").trim().slice(0, 160)
      const specialization = String(body.specialization || "").trim().slice(0, 200)
      const certificates = String(body.certificates || "").trim().slice(0, 1000)
      const teachingPhilosophy = String(body.teachingPhilosophy || "").trim().slice(0, 1000)

      await pAny.$executeRawUnsafe(
        `INSERT INTO "teacher_portfolio_profiles" (
          teacherId, headline, bio, qualification, specialization, certificates, teachingPhilosophy, updatedByUserId, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(teacherId) DO UPDATE SET
          headline = excluded.headline,
          bio = excluded.bio,
          qualification = excluded.qualification,
          specialization = excluded.specialization,
          certificates = excluded.certificates,
          teachingPhilosophy = excluded.teachingPhilosophy,
          updatedByUserId = excluded.updatedByUserId,
          updatedAt = excluded.updatedAt`,
        teacher.id,
        headline,
        bio,
        qualification,
        specialization,
        certificates,
        teachingPhilosophy,
        scope.userId,
        nowIso
      )
    }

    return NextResponse.json({ ok: true })
  } catch (error: any) {
    console.error("[PATCH /api/teacher-portfolio/[teacherId]/profile] Error:", error)
    return NextResponse.json(
      { error: error?.message || "Lỗi cập nhật thông tin hồ sơ giáo viên." },
      { status: 500 }
    )
  }
}
