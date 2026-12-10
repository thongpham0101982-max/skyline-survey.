import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { extractTeacherAiTierBadge } from "@/lib/teacher-portfolio/calculations";
import type { PortfolioTeacherAiTierBadge } from "@/lib/teacher-portfolio/types";

export const dynamic = "force-dynamic";

let avatarTableEnsured = false;

async function ensureAvatarProfileTable() {
  if (avatarTableEnsured) return;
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
    `);
    avatarTableEnsured = true;
  } catch {
    // Table already exists or managed by schema
  }
}

/**
 * GET: Lấy ảnh đại diện (avatar) của người dùng hiện tại hoặc theo userId
 */
export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const currentUserId = (session?.user as any)?.id;
    if (!currentUserId) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const targetUserId = searchParams.get("userId") || currentUserId;

    await ensureAvatarProfileTable();
    const pAny = prisma as any;

    const [profile, teacher] = await Promise.all([
      pAny.slcCommunityProfile
        ?.findUnique({
          where: { userId: targetUserId },
          select: { avatarUrl: true, updatedAt: true },
        })
        .catch(() => null),
      prisma.teacher
        .findUnique({
          where: { userId: targetUserId },
          select: { id: true },
        })
        .catch(() => null),
    ]);

    let aiTierBadge: PortfolioTeacherAiTierBadge | null = null;
    if (teacher?.id) {
      const [confirmedUnified, recognitions, badges] = await Promise.all([
        prisma
          .$queryRawUnsafe<
            Array<{
              achievementType?: string | null;
              title?: string | null;
              recognizingUnit?: string | null;
              decisionNumber?: string | null;
              recordedDate?: string | null;
            }>
          >(
            `SELECT "achievementType", "title", "recognizingUnit", "decisionNumber", "recordedDate"
             FROM "teacher_achievements"
             WHERE "teacherId" = ? AND "status" = 'CONFIRMED'
             ORDER BY "recordedDate" DESC, "createdAt" DESC`,
            teacher.id
          )
          .catch(() => []),
        prisma.teacherRecognition
          .findMany({
            where: { teacherId: teacher.id },
            select: { title: true, issuingAuthority: true, eventBatch: true, recordedDate: true },
            orderBy: { createdAt: "desc" },
          })
          .catch(() => []),
        (pAny.teacherBadge?.findMany
          ? pAny.teacherBadge.findMany({
              where: { teacherId: teacher.id },
              select: { badgeCode: true, unlockedAt: true },
            })
          : Promise.resolve([])
        ).catch(() => []),
      ]);

      const combinedAwards = [
        ...(confirmedUnified || []).map((u) => ({
          achievementType: u.achievementType || null,
          title: String(u.title || ""),
          issuingAuthority: u.recognizingUnit || null,
          eventBatch: u.decisionNumber || null,
          recordedDate: u.recordedDate || null,
        })),
        ...(recognitions || []).map((r) => ({
          title: r.title,
          issuingAuthority: r.issuingAuthority || null,
          eventBatch: r.eventBatch || null,
          recordedDate: r.recordedDate || null,
        })),
        ...(badges || []).map((b: { badgeCode?: string | null }) => ({
          title: String(b.badgeCode || ""),
          issuingAuthority: "Hệ thống Sky-Line AI Growth",
          eventBatch: String(b.badgeCode || ""),
          recordedDate: null,
        })),
      ];

      aiTierBadge = extractTeacherAiTierBadge(combinedAwards);
    }

    return NextResponse.json({
      success: true,
      userId: targetUserId,
      avatarUrl: profile?.avatarUrl || null,
      updatedAt: profile?.updatedAt || null,
      aiTierBadge,
    });
  } catch (err: any) {
    console.error("[UserAvatar GET] Error:", err);
    return NextResponse.json(
      { error: err.message || "Lỗi máy chủ khi tải ảnh đại diện" },
      { status: 500 }
    );
  }
}

/**
 * POST: Cập nhật ảnh đại diện (avatar) của giáo viên / người dùng hiện tại
 */
export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const userId = (session?.user as any)?.id;
    if (!userId) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const rawAvatarUrl = body?.avatarUrl;

    let cleanAvatarUrl: string | null = null;

    if (rawAvatarUrl !== null && rawAvatarUrl !== "") {
      if (typeof rawAvatarUrl !== "string") {
        return NextResponse.json(
          { error: "Dữ liệu ảnh đại diện không hợp lệ." },
          { status: 400 }
        );
      }

      const trimmed = rawAvatarUrl.trim();
      if (!trimmed.startsWith("data:image/")) {
        return NextResponse.json(
          { error: "Định dạng ảnh không hợp lệ. Vui lòng chọn tệp PNG, JPG hoặc WebP." },
          { status: 400 }
        );
      }

      const match = trimmed.match(/^data:image\/(png|jpeg|jpg|webp);base64,/i);
      if (!match) {
        return NextResponse.json(
          { error: "Hệ thống chỉ hỗ trợ ảnh định dạng PNG, JPG hoặc WebP." },
          { status: 400 }
        );
      }

      const base64Data = trimmed.replace(/^data:image\/\w+;base64,/i, "");
      const buffer = Buffer.from(base64Data, "base64");
      const sizeInMb = buffer.length / (1024 * 1024);

      if (sizeInMb > 2) {
        return NextResponse.json(
          { error: `Dung lượng ảnh (${sizeInMb.toFixed(2)}MB) vượt quá giới hạn 2MB cho phép.` },
          { status: 400 }
        );
      }

      if (buffer.length < 50) {
        return NextResponse.json(
          { error: "Tệp ảnh quá nhỏ hoặc bị hỏng." },
          { status: 400 }
        );
      }

      cleanAvatarUrl = trimmed;
    }

    await ensureAvatarProfileTable();
    const pAny = prisma as any;

    const teacher = await prisma.teacher
      .findUnique({
        where: { userId },
        include: {
          campus: true,
          mainSubjectRel: true,
        },
      })
      .catch(() => null);

    const fullName =
      teacher?.teacherName || (session?.user as any)?.name || "Giáo viên Sky-Line";
    const campusId = teacher?.campusId || null;
    const campusName = teacher?.campus?.campusName || null;
    const mainSubject = teacher?.mainSubjectRel?.subjectName || null;

    const updatedProfile = await pAny.slcCommunityProfile.upsert({
      where: { userId },
      update: {
        avatarUrl: cleanAvatarUrl,
        fullName,
        ...(teacher?.id ? { teacherId: teacher.id } : {}),
        ...(campusId ? { campusId } : {}),
        ...(campusName ? { campusName } : {}),
        ...(mainSubject ? { mainSubject } : {}),
      },
      create: {
        userId,
        teacherId: teacher?.id || null,
        fullName,
        avatarUrl: cleanAvatarUrl,
        campusId,
        campusName,
        mainSubject,
      },
    });

    return NextResponse.json({
      success: true,
      avatarUrl: updatedProfile?.avatarUrl ?? cleanAvatarUrl,
      message: cleanAvatarUrl
        ? "Đã cập nhật ảnh đại diện thành công."
        : "Đã gỡ ảnh đại diện.",
    });
  } catch (err: any) {
    console.error("[UserAvatar POST] Error:", err);
    return NextResponse.json(
      { error: err.message || "Lỗi máy chủ khi lưu ảnh đại diện" },
      { status: 500 }
    );
  }
}

/**
 * DELETE: Gỡ ảnh đại diện hiện tại của người dùng
 */
export async function DELETE() {
  try {
    const session = await auth();
    const userId = (session?.user as any)?.id;
    if (!userId) {
      return NextResponse.json({ error: "Chưa đăng nhập" }, { status: 401 });
    }

    await ensureAvatarProfileTable();
    const pAny = prisma as any;

    await pAny.slcCommunityProfile
      ?.update({
        where: { userId },
        data: { avatarUrl: null },
      })
      .catch(() => null);

    return NextResponse.json({
      success: true,
      avatarUrl: null,
      message: "Đã gỡ ảnh đại diện về mặc định.",
    });
  } catch (err: any) {
    console.error("[UserAvatar DELETE] Error:", err);
    return NextResponse.json(
      { error: err.message || "Lỗi máy chủ khi gỡ ảnh đại diện" },
      { status: 500 }
    );
  }
}
