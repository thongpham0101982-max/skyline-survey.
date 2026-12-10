// @ts-nocheck

export type PreschoolGradeKey =
  | "NT_12_18"
  | "NT_18_24"
  | "NT_24_36"
  | "MG_BE"
  | "MG_NHO"
  | "MG_LON"
  | "NT_ALL"
  | "MG_ALL";

const PRESCHOOL_SPECIAL_SCOPES = new Set([
  "y_te_b4a",
  "tam_ly_b7",
  "b7_tam_ly",
  "hoc_trai_nghiem_b6",
  "hoc_trai_nghiem",
  "mẫu phiếu học thử",
  "học thử",
  "học trải nghiệm",
  "khảo sát tâm lý",
  "tâm lý",
]);

const CANONICAL_GRADE_ALIASES: Record<Exclude<PreschoolGradeKey, "NT_ALL" | "MG_ALL">, string[]> = {
  NT_12_18: [
    "Nhà trẻ 12-18 tháng",
    "Nhà trẻ 12–18 tháng",
    "12 đến 18 tháng",
    "12-18 tháng",
    "12–18 tháng",
    "NT 12-18",
  ],
  NT_18_24: [
    "Nhà trẻ 18-24 tháng",
    "Nhà trẻ 18–24 tháng",
    "18 đến 24 tháng",
    "18-24 tháng",
    "18–24 tháng",
    "NT 18-24",
  ],
  NT_24_36: [
    "Nhà trẻ 24-36 tháng",
    "Nhà trẻ 24–36 tháng",
    "24 đến 36 tháng",
    "24-36 tháng",
    "24–36 tháng",
    "NT 24-36",
  ],
  MG_BE: [
    "Mẫu giáo bé",
    "Mẫu giáo Bé",
    "3 đến 4 tuổi",
    "3-4 tuổi",
    "3–4 tuổi",
    "MG Bé",
  ],
  MG_NHO: [
    "Mẫu giáo nhỡ",
    "Mẫu giáo Nhỡ",
    "4 đến 5 tuổi",
    "4-5 tuổi",
    "4–5 tuổi",
    "MG Nhỡ",
  ],
  MG_LON: [
    "Mẫu giáo lớn",
    "Mẫu giáo Lớn",
    "5 đến 6 tuổi",
    "5-6 tuổi",
    "5–6 tuổi",
    "MG Lớn",
  ],
};

// Stage 1/2 survey form equivalence (e.g. Giai đoạn 1 shifts 24-36m -> 18-24m form, MG Bé -> 24-36m form, etc.)
const STAGE_EQUIVALENCE_KEYS: Record<Exclude<PreschoolGradeKey, "NT_ALL" | "MG_ALL">, string[]> = {
  NT_12_18: ["NT_12_18"],
  NT_18_24: ["NT_18_24", "NT_24_36"],
  NT_24_36: ["NT_18_24", "NT_24_36", "MG_BE"],
  MG_BE: ["MG_BE", "NT_24_36", "MG_NHO"],
  MG_NHO: ["MG_NHO", "MG_BE", "MG_LON"],
  MG_LON: ["MG_LON", "MG_NHO"],
};

function cleanPreschoolGradeText(raw?: string | null): string {
  return String(raw || "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/^(khối|khoi|lớp|lop)\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes any preschool grade / age-group label into a canonical key.
 * Handles both student-format ("18 đến 24 tháng", "3 đến 4 tuổi") and
 * assignment-format ("Nhà trẻ 18-24 tháng", "Mẫu giáo bé", "NT 18-24", en-dashes, etc.).
 */
export function normalizePreschoolGradeKey(grade?: string | null): PreschoolGradeKey | "" {
  const s = cleanPreschoolGradeText(grade);
  if (!s || s === "tất cả" || s === "tat ca" || s === "all") return "";
  if (PRESCHOOL_SPECIAL_SCOPES.has(s)) return "";

  if (/\b12\b/.test(s) && /\b18\b/.test(s)) return "NT_12_18";
  if (/\b18\b/.test(s) && /\b24\b/.test(s)) return "NT_18_24";
  if (/\b24\b/.test(s) && /\b36\b/.test(s)) return "NT_24_36";

  if (
    s.includes("mẫu giáo bé") ||
    s.includes("mau giao be") ||
    s.includes("mg bé") ||
    s.includes("mg be") ||
    (/\b3\b/.test(s) && /\b4\b/.test(s) && (s.includes("tuổi") || s.includes("tuoi")))
  ) {
    return "MG_BE";
  }

  if (
    s.includes("mẫu giáo nhỡ") ||
    s.includes("mau giao nho") ||
    s.includes("mg nhỡ") ||
    s.includes("mg nho") ||
    (/\b4\b/.test(s) && /\b5\b/.test(s) && (s.includes("tuổi") || s.includes("tuoi")))
  ) {
    return "MG_NHO";
  }

  if (
    s.includes("mẫu giáo lớn") ||
    s.includes("mau giao lon") ||
    s.includes("mg lớn") ||
    s.includes("mg lon") ||
    (/\b5\b/.test(s) && /\b6\b/.test(s) && (s.includes("tuổi") || s.includes("tuoi")))
  ) {
    return "MG_LON";
  }

  if (s === "nhà trẻ" || s === "nha tre") return "NT_ALL";
  if (s === "mẫu giáo" || s === "mau giao") return "MG_ALL";

  return "";
}

/**
 * Returns all known DB/UI string aliases for a preschool grade (for Prisma `{ in: ... }` queries).
 */
export function expandPreschoolGradeAliases(grade?: string | null): string[] {
  const trimmed = String(grade || "").trim();
  if (!trimmed) return [];
  const key = normalizePreschoolGradeKey(trimmed);
  const result = new Set<string>([trimmed]);
  if (key && key !== "NT_ALL" && key !== "MG_ALL") {
    for (const alias of CANONICAL_GRADE_ALIASES[key]) {
      result.add(alias);
    }
  } else if (key === "NT_ALL") {
    for (const k of ["NT_12_18", "NT_18_24", "NT_24_36"] as const) {
      for (const alias of CANONICAL_GRADE_ALIASES[k]) result.add(alias);
    }
  } else if (key === "MG_ALL") {
    for (const k of ["MG_BE", "MG_NHO", "MG_LON"] as const) {
      for (const alias of CANONICAL_GRADE_ALIASES[k]) result.add(alias);
    }
  }
  return Array.from(result);
}

/**
 * Checks whether a preschool student's grade/age-group matches a teacher assignment's grade.
 */
export function matchesPreschoolGrade(
  stGradeOrAgeGroup?: string | null,
  taGrade?: string | null,
  options?: { allowStageShift?: boolean }
): boolean {
  const allowStageShift = options?.allowStageShift ?? true;
  const cleanTa = cleanPreschoolGradeText(taGrade);
  if (!cleanTa || cleanTa === "tất cả" || cleanTa === "tat ca" || cleanTa === "all") return true;

  const cleanSt = cleanPreschoolGradeText(stGradeOrAgeGroup);
  if (!cleanSt) return false;
  if (cleanSt === cleanTa) return true;

  if (PRESCHOOL_SPECIAL_SCOPES.has(cleanTa)) return false;

  const stKey = normalizePreschoolGradeKey(cleanSt);
  const taKey = normalizePreschoolGradeKey(cleanTa);

  if (taKey === "NT_ALL") return stKey === "NT_12_18" || stKey === "NT_18_24" || stKey === "NT_24_36" || stKey === "NT_ALL";
  if (taKey === "MG_ALL") return stKey === "MG_BE" || stKey === "MG_NHO" || stKey === "MG_LON" || stKey === "MG_ALL";

  if (stKey && taKey) {
    if (stKey === taKey) return true;
    if (allowStageShift && stKey !== "NT_ALL" && stKey !== "MG_ALL") {
      const allowed = STAGE_EQUIVALENCE_KEYS[stKey] || [];
      if (allowed.includes(taKey)) return true;
    }
    return false;
  }

  return cleanSt.includes(cleanTa) || cleanTa.includes(cleanSt);
}

/**
 * Maps a student's grade and their batch's start date to the correct criteria age group
 * based on the 2026-2027 preschool survey timelines (Updated Version).
 */
export function getSurveyFormAgeGroup(grade?: string | null, batchStartDate?: string | Date | null): string {
  const normalizedGrade = (grade || "").trim();
  if (!normalizedGrade) return "18 đến 24 tháng";

  // Determine Giai đoạn (Stage 1 or Stage 2) based on date
  let isStage2 = false;

  let dateObj = null;
  if (batchStartDate) {
    if (batchStartDate instanceof Date) {
      dateObj = batchStartDate;
    } else if (typeof batchStartDate === "string") {
      const parts = batchStartDate.split("/");
      if (parts.length === 3) {
        dateObj = new Date(parts[2], parts[1] - 1, parts[0]);
      } else {
        dateObj = new Date(batchStartDate);
      }
    }
  }
  if (dateObj && !isNaN(dateObj.getTime())) {
    const month = dateObj.getMonth(); // 0-indexed: 0 = January, 11 = December
    // Stage 2 is from January to May (months 0 to 4)
    if (month >= 0 && month <= 4) {
      isStage2 = true;
    }
  } else {
    // If no batch date is provided, default to current local date
    const now = new Date();
    const month = now.getMonth();
    if (month >= 0 && month <= 4) {
      isStage2 = true;
    }
  }

  const key = normalizePreschoolGradeKey(normalizedGrade);

  if (isStage2) {
    // Giai đoạn 2 (01/01 đến 31/05):
    if (key === "NT_12_18") return "12 đến 18 tháng";
    if (key === "NT_18_24") return "18 đến 24 tháng";
    if (key === "NT_24_36") return "24 đến 36 tháng";
    if (key === "MG_BE") return "3 đến 4 tuổi";
    if (key === "MG_NHO") return "4 đến 5 tuổi";
    if (key === "MG_LON") return "5 đến 6 tuổi";
  } else {
    // Giai đoạn 1 (01/06 đến 31/12):
    if (key === "NT_12_18") return "12 đến 18 tháng";
    if (key === "NT_18_24") return "18 đến 24 tháng";
    if (key === "NT_24_36") return "18 đến 24 tháng";
    if (key === "MG_BE") return "24 đến 36 tháng";
    if (key === "MG_NHO") return "3 đến 4 tuổi";
    if (key === "MG_LON") return "4 đến 5 tuổi";
  }

  return normalizedGrade;
}

/**
 * Maps a student's grade/class to the corresponding trial study criteria age group statically,
 * regardless of the Giai đoạn (Evaluation Stage/Phase).
 */
export function getProbationAgeGroup(grade?: string | null): string {
  const normalizedGrade = (grade || "").trim();
  if (!normalizedGrade) return "18 đến 24 tháng";
  const key = normalizePreschoolGradeKey(normalizedGrade);
  if (key === "NT_12_18") return "12 đến 18 tháng";
  if (key === "NT_18_24") return "18 đến 24 tháng";
  if (key === "NT_24_36") return "24 đến 36 tháng";
  if (key === "MG_BE") return "3 đến 4 tuổi";
  if (key === "MG_NHO") return "4 đến 5 tuổi";
  if (key === "MG_LON") return "5 đến 6 tuổi";
  return normalizedGrade;
}
