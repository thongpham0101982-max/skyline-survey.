/**
 * Extracts strictly the Midterm Exam score (ĐGGK / ĐĐGgk) from a SubjectGradeEntry's componentScores.
 * NEVER falls back to compositeScore (Điểm tổng hợp / Điểm - Mức đạt) or TX1..TX4 scores.
 */
export function extractMidtermDggkScore(entry: any): string | null {
  if (!entry) return null;

  let comp: Record<string, any> = {};
  if (entry.componentScores) {
    if (typeof entry.componentScores === "string") {
      try {
        comp = JSON.parse(entry.componentScores) || {};
      } catch {
        comp = {};
      }
    } else if (typeof entry.componentScores === "object") {
      comp = entry.componentScores;
    }
  }

  const formatScore = (raw: any): string | null => {
    if (raw === undefined || raw === null) return null;
    const trimmed = String(raw).trim();
    if (!trimmed) return null;
    const num = Number(trimmed.replace(",", "."));
    return !Number.isNaN(num) ? num.toFixed(1) : trimmed;
  };

  // Priority 1: Explicit semantic ĐGGK / ĐĐGgk keys
  const explicitKeys = [
    "gk",
    "gk1",
    "gk2",
    "ĐĐGgk",
    "đđggk",
    "ddggk",
    "ĐGGK",
    "dggk",
    "đggk",
    "ĐG giữa kỳ",
  ];
  for (const k of explicitKeys) {
    const formatted = formatScore(comp[k]);
    if (formatted !== null) return formatted;
  }

  // Priority 2: Case-insensitive scan for any key matching gk / đđggk / giữa kỳ
  for (const [k, raw] of Object.entries(comp)) {
    const norm = k.toLowerCase().replace(/\s+/g, "");
    if (
      norm === "gk" ||
      norm === "gk1" ||
      norm === "gk2" ||
      norm === "đđggk" ||
      norm === "ddggk" ||
      norm === "đggk" ||
      norm === "dggk" ||
      norm.includes("giữakỳ") ||
      norm.includes("giữakì")
    ) {
      const formatted = formatScore(raw);
      if (formatted !== null) return formatted;
    }
  }

  // Priority 3: Legacy positional col4 (vnEdu 4-TX layout mirror for ĐĐGgk)
  const col4Val = formatScore(comp.col4);
  if (col4Val !== null) return col4Val;

  return null;
}
