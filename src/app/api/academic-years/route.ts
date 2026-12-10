import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireApiAccess } from "@/lib/rbac-utils";

export async function GET(req: Request) {
  const access = await requireApiAccess();
  if (!access.ok) return access.response;

  try {
    const { searchParams } = new URL(req.url);
    const getAll = searchParams.get("all") === "true";

    const rawYears = await prisma.academicYear.findMany({
      orderBy: { startDate: 'desc' }
    });

    if (getAll) {
      // Deduplicate by name
      const seenNames = new Set();
      const allYears = rawYears.filter(y => {
        if (seenNames.has(y.name)) return false;
        seenNames.add(y.name);
        return true;
      });
      return NextResponse.json(allYears);
    }

    const activeYears = rawYears.filter(y => y.status === 'ACTIVE');
    
    // Deduplicate by name
    const seenNames = new Set();
    let years = activeYears.filter(y => {
      if (seenNames.has(y.name)) return false;
      seenNames.add(y.name);
      return true;
    });

    // Fallback: if no active years exist, return the most recent one (or first one)
    if (years.length === 0 && rawYears.length > 0) {
      const fallbackSeen = new Set();
      years = rawYears.filter(y => {
        if (fallbackSeen.has(y.name)) return false;
        fallbackSeen.add(y.name);
        return true;
      }).slice(0, 1);
    }

    return NextResponse.json(years);
  } catch (error) {
    console.error("Error fetching academic years:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
