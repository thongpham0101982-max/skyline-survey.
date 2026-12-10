import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { sanitizeFileName, requireStaffSession, writeSecurityAuditLog } from "@/lib/security-guard";
import { canAccessStudentPhoto } from "@/lib/student-photo-access";
import fs from "fs";
import path from "path";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const { studentId } = await params;
    const codeParam = req.nextUrl.searchParams.get("code")?.trim() || "";

    if (!studentId && !codeParam) {
      return new NextResponse("Missing studentId or code", { status: 400 });
    }

    // 1. Resolve the target student (by id, then by studentCode) and every record sharing its code
    const searchTerms = [studentId, codeParam].filter(Boolean);
    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { id: { in: searchTerms } },
          { studentCode: { in: searchTerms } },
        ],
      },
      select: { id: true, studentCode: true },
    });
    if (!student) {
      return new NextResponse("Photo not found", { status: 404 });
    }
    const allIds = student.studentCode
      ? Array.from(new Set([
          student.id,
          ...(await prisma.student.findMany({
            where: { studentCode: student.studentCode },
            select: { id: true },
          })).map((s) => s.id),
        ]))
      : [student.id];

    // 2. Authorize: staff, linked parent, the student themself, or a signed photo-portal token
    const allowed = await canAccessStudentPhoto(
      { studentIds: allIds, studentCode: student.studentCode },
      req.nextUrl.searchParams.get("pt")
    );
    if (!allowed) {
      return new NextResponse("Unauthorized", { status: 401 });
    }

    // 3. Prefer the exact record's photo, else the newest photo across years
    let photo = await prisma.studentPhoto.findUnique({ where: { studentId: student.id } });
    if (!photo && allIds.length > 1) {
      photo = await prisma.studentPhoto.findFirst({
        where: { studentId: { in: allIds } },
        orderBy: { updatedAt: "desc" },
      });
    }

    // 3. Return photo if found in DB
    if (photo && photo.photoData) {
      let cleanBase64 = photo.photoData;
      let contentType = photo.contentType || "image/jpeg";

      if (cleanBase64.includes(",")) {
        const parts = cleanBase64.split(",");
        const header = parts[0];
        cleanBase64 = parts[1];
        if (header.includes("image/png")) contentType = "image/png";
        else if (header.includes("image/webp")) contentType = "image/webp";
        else if (header.includes("image/jpeg") || header.includes("image/jpg")) contentType = "image/jpeg";
      }

      const buffer = Buffer.from(cleanBase64, "base64");
      return new NextResponse(buffer, {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
        },
      });
    }

    // 4. Fallback: check filesystem uploads
    try {
      const candidates = Array.from(new Set([student.id, student.studentCode].filter(Boolean))) as string[];

      for (const idOrCode of candidates) {
        const safeCode = sanitizeFileName(idOrCode, "");
        if (!safeCode) continue;
        for (const ext of ["jpg", "jpeg", "png", "webp"]) {
          const localPath = path.join(process.cwd(), "public", "uploads", "students", `${safeCode}.${ext}`);
          if (fs.existsSync(localPath)) {
            const fileBuffer = fs.readFileSync(localPath);
            const ct = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
            return new NextResponse(fileBuffer, {
              headers: {
                "Content-Type": ct,
                "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400",
              },
            });
          }
        }
      }
    } catch (e) {}

    return new NextResponse("Photo not found", { status: 404 });
  } catch (error: any) {
    console.error("Serve Student Photo Error:", error);
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const ctx = await requireStaffSession();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { studentId } = await params;
    if (!studentId) {
      return NextResponse.json({ error: "Missing studentId" }, { status: 400 });
    }

    let base64Data = "";
    let contentType = "image/jpeg";

    const reqContentType = req.headers.get("content-type") || "";

    const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"]);
    const MAX_JSON_PHOTO_LEN = 7 * 1024 * 1024; // ~5MB binary in base64

    if (reqContentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) {
        return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
      }

      const normalizedMime = String(file.type || "").toLowerCase();
      if (!ALLOWED_PHOTO_MIMES.has(normalizedMime)) {
        return NextResponse.json({ error: "Chỉ cho phép tải lên tệp hình ảnh (JPG, PNG, WebP, GIF)" }, { status: 400 });
      }

      if (file.size > 5 * 1024 * 1024) {
        return NextResponse.json({ error: "Dung lượng ảnh vượt quá giới hạn 5MB" }, { status: 400 });
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      contentType = normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;
      base64Data = `data:${contentType};base64,${buffer.toString("base64")}`;
    } else {
      const body = await req.json();
      if (!body.photoData || typeof body.photoData !== "string") {
        return NextResponse.json({ error: "Missing photoData" }, { status: 400 });
      }
      if (body.photoData.length > MAX_JSON_PHOTO_LEN) {
        return NextResponse.json({ error: "Dung lượng ảnh vượt quá giới hạn 5MB" }, { status: 400 });
      }
      const normalizedMime = String(body.contentType || "image/jpeg").toLowerCase();
      if (!ALLOWED_PHOTO_MIMES.has(normalizedMime)) {
        return NextResponse.json({ error: "Định dạng ảnh không được hỗ trợ (chỉ chấp nhận JPG, PNG, WebP, GIF)" }, { status: 400 });
      }
      base64Data = body.photoData;
      contentType = normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;
    }

    // Find student to get studentCode
    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { id: studentId },
          { studentCode: studentId }
        ]
      },
      select: { id: true, studentCode: true },
    });

    if (!student) {
      return NextResponse.json({ error: "Học sinh không tồn tại trong hệ thống" }, { status: 404 });
    }

    // Find all student IDs with same studentCode to sync avatar across all school years
    const matchingStudents = await prisma.student.findMany({
      where: { studentCode: student.studentCode },
      select: { id: true },
    });

    const targetIds = Array.from(new Set([student.id, studentId, ...matchingStudents.map((s) => s.id)]));

    for (const sId of targetIds) {
      await prisma.studentPhoto.upsert({
        where: { studentId: sId },
        create: {
          studentId: sId,
          photoData: base64Data,
          contentType,
        },
        update: {
          photoData: base64Data,
          contentType,
          updatedAt: new Date(),
        },
      });
    }

    return NextResponse.json({ success: true, count: targetIds.length });
  } catch (error: any) {
    console.error("Save Student Photo Error:", error);
    return NextResponse.json({ error: "Internal Server Error: " + error.message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  try {
    const ctx = await requireStaffSession();
    if (!ctx) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { studentId } = await params;
    if (!studentId) {
      return NextResponse.json({ error: "Missing studentId" }, { status: 400 });
    }

    const student = await prisma.student.findFirst({
      where: {
        OR: [
          { id: studentId },
          { studentCode: studentId }
        ]
      },
      select: { id: true, studentCode: true },
    });

    if (student?.studentCode) {
      const matchingStudents = await prisma.student.findMany({
        where: { studentCode: student.studentCode },
        select: { id: true },
      });
      const allIds = Array.from(new Set([student.id, studentId, ...matchingStudents.map((s) => s.id)]));
      await prisma.studentPhoto.deleteMany({
        where: { studentId: { in: allIds } },
      });
    } else {
      await prisma.studentPhoto.deleteMany({
        where: { studentId },
      });
    }

    await writeSecurityAuditLog({
      userId: ctx.userId,
      userEmail: ctx.userEmail,
      action: "DELETE_STUDENT_PHOTO",
      targetTable: "StudentPhoto",
      targetId: String(studentId)
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Delete Student Photo Error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
