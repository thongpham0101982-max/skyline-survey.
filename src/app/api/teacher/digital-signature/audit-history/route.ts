import { NextRequest, NextResponse } from "next/server";
import { requireStaffSession } from "@/lib/security-guard";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const staff = await requireStaffSession();
    if (!staff) {
      return NextResponse.json({ error: "Chưa đăng nhập hoặc không có quyền" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const documentId = searchParams.get("documentId");

    const pAny = prisma as any;
    const logs = await pAny.signatureAuditLog.findMany({
      where: documentId ? { documentId } : undefined,
      orderBy: { createdAt: "desc" },
      take: 50,
    });

    return NextResponse.json({ logs });
  } catch (err: any) {
    console.error("Lỗi khi tải lịch sử ký:", err);
    return NextResponse.json({ error: err.message || "Lỗi máy chủ" }, { status: 500 });
  }
}
