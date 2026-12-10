import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { requireAdminOrLeadershipSession } from "@/lib/security-guard"

export async function GET(req: any) {
  try {
    const { searchParams } = new URL(req.url);
    const categoryType = searchParams.get("categoryType");
    const academicYearId = searchParams.get("academicYearId");
    const where: any = {
      categoryType: {
        notIn: ["target", "LOAI_TUYEN_SINH", "DOI_TUONG_TS", "loai_tuyen_sinh", "doi_tuong_ts", "target_type", "TARGET_TYPE", "targetType"]
      }
    };
    if (categoryType) where.categoryType = categoryType;
    if (academicYearId) where.academicYearId = academicYearId;
    const configs = await (prisma as any).preschoolAssessmentConfig.findMany({
      where,
      include: { academicYear: true },
      orderBy: [{ categoryType: 'asc' }, { sortOrder: 'asc' }]
    });
    // Chuẩn hóa hiển thị tên hệ (tránh lỗi gõ "GLOBA" -> "Hệ Global")
    const normalized = (configs || []).map((c: any) => {
      const cat = String(c.categoryType || "").toUpperCase();
      const nameStr = String(c.name || "").trim();
      if (
        (cat.includes("SYSTEM") || cat.includes("HE")) &&
        /globa/i.test(nameStr) &&
        !/global/i.test(nameStr)
      ) {
        return { ...c, name: "Hệ Global", code: c.code === "GLOBA" ? "HE_GLOBAL" : c.code };
      }
      return c;
    });
    return NextResponse.json(normalized);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: any) {
  try {
    const ctx = await requireAdminOrLeadershipSession();
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { categoryType, code, name, academicYearId } = await req.json();
    if (!categoryType || !code || !name) return NextResponse.json({ error: "Thieu thong tin" }, { status: 400 });
    if (["target", "LOAI_TUYEN_SINH", "DOI_TUONG_TS", "loai_tuyen_sinh", "doi_tuong_ts", "target_type", "TARGET_TYPE", "targetType"].includes(categoryType)) {
      return NextResponse.json({ error: "Loại đối tượng không khả dụng cho Mầm non" }, { status: 400 });
    }
    const count = await (prisma as any).preschoolAssessmentConfig.count({ where: { categoryType } });
    const data: any = { categoryType, code, name, sortOrder: count };
    if (academicYearId) data.academicYearId = academicYearId;
    const result = await (prisma as any).preschoolAssessmentConfig.create({ data, include: { academicYear: true } });
    return NextResponse.json(result);
  } catch (error: any) {
    if (error.code === 'P2002') return NextResponse.json({ error: "Ma da ton tai" }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PUT(req: any) {
  try {
    const ctx = await requireAdminOrLeadershipSession();
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id, name, code } = await req.json();
    if (!id) return NextResponse.json({ error: "Thieu ID" }, { status: 400 });
    const data: any = {};
    if (name) data.name = name;
    if (code) data.code = code;
    const result = await (prisma as any).preschoolAssessmentConfig.update({ where: { id }, data });
    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: any) {
  try {
    const ctx = await requireAdminOrLeadershipSession();
    if (!ctx) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    const ids = searchParams.get("ids");
    if (ids) {
      const idList = ids.split(",");
      await (prisma as any).preschoolAssessmentConfig.deleteMany({
        where: { id: { in: idList } }
      });
      return NextResponse.json({ success: true });
    }
    if (!id) return NextResponse.json({ error: "Thieu ID" }, { status: 400 });
    await (prisma as any).preschoolAssessmentConfig.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
