"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Sparkles, Heart, Compass, Shield, Coins, AlertTriangle, MessageSquareQuote } from "lucide-react";
import {
  SpecialLessonPortfolioItem,
  SpecialSubjectPortfolioItem,
  buildStudentSpecialSubjectsPortfolio,
  formatSpecialEvalLabel,
} from "@/lib/specialSubjectsPortfolio";

interface StudentSpecialSubjectsSectionProps {
  // Dữ liệu hồ sơ có nhiều dạng (admin / giáo viên / phụ huynh / bản in)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  student: any;
  isPrintMode?: boolean;
}

/* ------------------------------------------------------------------ */
/* Phân tích kết quả môn đặc thù theo học sinh                         */
/* Cùng quy tắc với Dashboard môn đặc thù (/api/special-subjects/dashboard): */
/* mỗi tiêu chí (rubricDetails) được quy về nhóm Hiểu / Biết / Vận dụng. */
/* ------------------------------------------------------------------ */

type Level = "TOT" | "DAT" | "CCG";
type GroupKey = "hieu" | "biet" | "vanDung";
type Tally = Record<Level, number>;

const GROUPS: { key: GroupKey; label: string }[] = [
  { key: "hieu", label: "Hiểu" },
  { key: "biet", label: "Biết" },
  { key: "vanDung", label: "Vận dụng" },
];

// Bảng màu mức kết quả (đã kiểm tra CVD/độ sáng bằng dataviz validator).
const LEVELS: { key: Level; label: string; color: string }[] = [
  { key: "TOT", label: "Tốt", color: "#047857" },
  { key: "DAT", label: "Đạt", color: "#14B8A6" },
  { key: "CCG", label: "Cần cố gắng", color: "#D97706" },
];

const emptyTally = (): Tally => ({ TOT: 0, DAT: 0, CCG: 0 });
const tallyTotal = (t: Tally) => t.TOT + t.DAT + t.CCG;

function toLevel(raw: unknown): Level | null {
  const v = String(raw || "").toUpperCase().trim();
  if (v === "TOT") return "TOT";
  if (v === "HOAN_THANH" || v === "DAT") return "DAT";
  if (v === "CAN_CO_GANG") return "CCG";
  return null;
}

/** Quy nhóm năng lực của 1 tiêu chí — giống Dashboard (không khớp → Vận dụng). */
function parseCompetencyGroups(raw: unknown): GroupKey[] {
  const s = String(raw || "").toLowerCase();
  const out: GroupKey[] = [];
  if (s.includes("hiểu") || s.includes("hieu")) out.push("hieu");
  if (s.includes("biết") || s.includes("biet")) out.push("biet");
  if (s.includes("vận dụng") || s.includes("van dung")) out.push("vanDung");
  return out.length > 0 ? out : ["vanDung"];
}

function parseRubric(raw: unknown): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

interface GradeEntry {
  lessonId?: string | null;
  lesson?: { periodIndex?: number | string | null } | null;
  evalResult?: string | null;
  resultText?: string | null;
  teacherFeedback?: string | null;
  rubricDetails?: unknown;
  subjectCode?: string | null;
  assignment?: { subject?: { code?: string | null } | null } | null;
}

interface StructureLesson {
  id: string;
  periodIndex: number | string;
  lessonName?: string | null;
  topicName?: string | null;
  criteria?: { id: string; competencyGroup?: string | null }[];
}

interface SubjectAnalysis {
  sub: SpecialSubjectPortfolioItem;
  lessons: SpecialLessonPortfolioItem[];
  totalLessons: number;
  evaluated: SpecialLessonPortfolioItem[];
  groups: Record<GroupKey, Tally>;
  lessonTally: Tally;
  absent: number;
  needSupport: SpecialLessonPortfolioItem[];
  feedbacks: SpecialLessonPortfolioItem[];
  structureLoaded: boolean;
}

interface StructureData {
  lessons: StructureLesson[];
  criterionGroups: Map<string, GroupKey[]>;
}

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : 0);

/* ------------------------------------------------------------------ */

export function StudentSpecialSubjectsSection({ student, isPrintMode = false }: StudentSpecialSubjectsSectionProps) {
  const basePortfolio: SpecialSubjectPortfolioItem[] = useMemo(() => {
    if (Array.isArray(student?.specialSubjectsPortfolio) && student.specialSubjectsPortfolio.length > 0) {
      return student.specialSubjectsPortfolio;
    }
    if (
      Array.isArray(student?.student?.specialSubjectsPortfolio) &&
      student.student.specialSubjectsPortfolio.length > 0
    ) {
      return student.student.specialSubjectsPortfolio;
    }
    return buildStudentSpecialSubjectsPortfolio({ student });
  }, [student]);

  const rawEntries: GradeEntry[] = useMemo(
    () =>
      Array.isArray(student?.specialGradeEntries)
        ? student.specialGradeEntries
        : Array.isArray(student?.student?.specialGradeEntries)
        ? student.student.specialGradeEntries
        : [],
    [student]
  );

  // Khung chương trình (bài học + tiêu chí kèm nhóm năng lực) theo môn & khối
  const [structureMap, setStructureMap] = useState<Record<string, StructureData>>({});

  useEffect(() => {
    let cancelled = false;
    basePortfolio.forEach(async (sub) => {
      const grade = sub.studentGrade || "1";
      const key = `${sub.code}_${grade}`;
      if (structureMap[key]) return;
      try {
        const res = await fetch(
          `/api/special-subjects/structure?subjectCode=${encodeURIComponent(sub.code)}&grade=${encodeURIComponent(grade)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !Array.isArray(data?.lessons)) return;
        const criterionGroups = new Map<string, GroupKey[]>();
        ;(data.lessons as StructureLesson[]).forEach((l) =>
          (l.criteria || []).forEach((c) => criterionGroups.set(c.id, parseCompetencyGroups(c.competencyGroup)))
        );
        setStructureMap((prev) => ({ ...prev, [key]: { lessons: data.lessons, criterionGroups } }));
      } catch {}
    });
    return () => {
      cancelled = true;
    };
  }, [basePortfolio, structureMap]);

  const analyses: SubjectAnalysis[] = useMemo(
    () =>
      basePortfolio.map((sub) => {
        const structure = structureMap[`${sub.code}_${sub.studentGrade || "1"}`];
        const subjectEntries = rawEntries.filter(
          (e) => String(e?.assignment?.subject?.code || e?.subjectCode || "").toUpperCase() === sub.code
        );

        // Danh sách bài: ưu tiên khung chương trình đầy đủ, ghép kết quả của học sinh
        let lessons: SpecialLessonPortfolioItem[] = Array.isArray(sub.lessons) ? sub.lessons : [];
        if (structure && structure.lessons.length > lessons.length) {
          lessons = structure.lessons.map((l) => {
            const matched =
              subjectEntries.find(
                (e) => e.lessonId === l.id || Number(e?.lesson?.periodIndex) === Number(l.periodIndex)
              ) || null;
            const evalRes =
              matched?.evalResult && matched.evalResult !== "CHUA_DANH_GIA"
                ? matched.evalResult
                : matched?.resultText || null;
            const fb = matched?.teacherFeedback ? String(matched.teacherFeedback).trim() : "";
            return {
              id: l.id,
              periodIndex: Number(l.periodIndex),
              lessonName: l.lessonName || `Bài ${l.periodIndex}`,
              topicName: l.topicName || "Chủ đề bài học",
              evalResult: evalRes,
              evalLabel: formatSpecialEvalLabel(evalRes),
              teacherFeedback: fb,
              evaluatorName: "",
              status: evalRes || fb ? "COMPLETED" : "UNGRADED",
              isEvaluated: Boolean(evalRes || fb),
            };
          });
        }

        // Nhóm năng lực: chỉ tính tiêu chí thuộc khung của khối hiện tại
        const groups: Record<GroupKey, Tally> = { hieu: emptyTally(), biet: emptyTally(), vanDung: emptyTally() };
        if (structure) {
          const lessonIds = new Set(structure.lessons.map((l) => l.id));
          subjectEntries.forEach((e) => {
            if (e.lessonId && !lessonIds.has(e.lessonId)) return;
            const rubric = parseRubric(e.rubricDetails);
            if (!rubric) return;
            Object.entries(rubric).forEach(([critId, val]) => {
              const lvl = toLevel(val);
              const gs = structure.criterionGroups.get(critId);
              if (!lvl || !gs) return;
              gs.forEach((g) => (groups[g][lvl] += 1));
            });
          });
        }

        // Kết quả theo bài
        const lessonTally = emptyTally();
        let absent = 0;
        lessons.forEach((l) => {
          const lvl = toLevel(l.evalResult);
          if (lvl) lessonTally[lvl] += 1;
          else if (String(l.evalResult || "").toUpperCase() === "VANG") absent += 1;
        });

        const evaluated = lessons.filter((l) => l.isEvaluated);
        const needSupport = lessons.filter((l) => toLevel(l.evalResult) === "CCG");
        const feedbacks = [...evaluated]
          .filter((l) => l.teacherFeedback && l.teacherFeedback.trim())
          .sort((a, b) => b.periodIndex - a.periodIndex)
          .slice(0, 2);

        return {
          sub,
          lessons,
          totalLessons: Math.max(lessons.length, sub.totalLessons || 0),
          evaluated,
          groups,
          lessonTally,
          absent,
          needSupport,
          feedbacks,
          structureLoaded: Boolean(structure),
        };
      }),
    [basePortfolio, structureMap, rawEntries]
  );

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-black text-[#003B3A] uppercase tracking-wider flex items-center justify-between border-b border-slate-100 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-[#003B3A]" />
          <Sparkles className="w-4 h-4 text-teal-800" />
          <span>MÔN HỌC ĐẶC THÙ SKY-LINE (SKL)</span>
        </div>
        <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200 normal-case tracking-normal">
          Chương trình Bản sắc Sky-Line
        </span>
      </h3>

      {analyses.length === 0 ? (
        <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl text-center text-xs text-slate-400 italic">
          Chưa có dữ liệu môn học đặc thù áp dụng cho khối lớp này.
        </div>
      ) : (
        <div className="space-y-3">
          {analyses.map((a) => (
            <SubjectCard key={a.sub.code} a={a} isPrintMode={isPrintMode} />
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function subjectVisual(code: string) {
  switch (code) {
    case "CXXH":
      return { Icon: Heart, cls: "bg-teal-50 text-teal-700 border-teal-200" };
    case "GDHN":
      return { Icon: Compass, cls: "bg-amber-50 text-amber-700 border-amber-200" };
    case "GDGT":
      return { Icon: Shield, cls: "bg-rose-50 text-rose-700 border-rose-200" };
    default:
      return { Icon: Coins, cls: "bg-emerald-50 text-emerald-700 border-emerald-200" };
  }
}

function OverallBadge({ label }: { label?: string | null }) {
  if (!label || label === "Chưa đánh giá") {
    return <span className="text-[11px] text-slate-400">Chưa đánh giá</span>;
  }
  const map: Record<string, { cls: string; mark: string }> = {
    "Tốt": { cls: "bg-emerald-50 text-emerald-800 ring-emerald-200", mark: "★" },
    "Đạt": { cls: "bg-teal-50 text-teal-800 ring-teal-200", mark: "✓" },
    "Cần cố gắng": { cls: "bg-amber-50 text-amber-800 ring-amber-200", mark: "!" },
  };
  const m = map[label] || { cls: "bg-slate-50 text-slate-600 ring-slate-200", mark: "" };
  return (
    <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ring-1 ${m.cls}`}>
      {m.mark && <span aria-hidden="true">{m.mark}</span>}
      {label}
    </span>
  );
}

/** Thanh xếp chồng 100%: Tốt · Đạt · Cần cố gắng. */
function StackedRow({ label, tally, unit }: { label: string; tally: Tally; unit: string }) {
  const total = tallyTotal(tally);
  const summary = LEVELS.map((l) => `${l.label} ${tally[l.key]} (${pct(tally[l.key], total)}%)`).join(" · ");
  return (
    <div className="grid grid-cols-[72px_1fr_auto] items-center gap-2.5">
      <span className="text-[11px] font-semibold text-slate-700">{label}</span>
      {total === 0 ? (
        <div className="h-3.5 rounded bg-slate-100" title="Chưa có lượt đánh giá" />
      ) : (
        <div
          className="flex h-3.5 gap-[2px] overflow-hidden rounded"
          role="img"
          aria-label={`${label}: ${summary}`}
        >
          {LEVELS.map((l) =>
            tally[l.key] > 0 ? (
              <div
                key={l.key}
                className="h-full first:rounded-l last:rounded-r"
                style={{ width: `${(tally[l.key] / total) * 100}%`, backgroundColor: l.color, minWidth: 3 }}
                title={`${label} · ${l.label}: ${tally[l.key]} ${unit} (${pct(tally[l.key], total)}%)`}
              />
            ) : null
          )}
        </div>
      )}
      <span className="min-w-[150px] text-right text-[11px] tabular-nums text-slate-600">
        {total === 0 ? (
          <span className="text-slate-400">Chưa có {unit}</span>
        ) : (
          <>
            {pct(tally.TOT, total)}% · {pct(tally.DAT, total)}% · {pct(tally.CCG, total)}%
            <span className="text-slate-400"> / {total} {unit}</span>
          </>
        )}
      </span>
    </div>
  );
}

function SubjectCard({ a, isPrintMode }: { a: SubjectAnalysis; isPrintMode: boolean }) {
  const { Icon, cls } = subjectVisual(a.sub.code);
  const progress = pct(a.evaluated.length, a.totalLessons);
  const hasCriteriaData = GROUPS.some((g) => tallyTotal(a.groups[g.key]) > 0);

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 break-inside-avoid">
      {/* Tiêu đề môn + tiến độ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${cls}`}>
            <Icon className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-900 leading-tight">{a.sub.name}</div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Khối {a.sub.studentGrade || "—"} · đã đánh giá {a.evaluated.length}/{a.totalLessons} bài
              {a.absent > 0 ? ` · vắng ${a.absent}` : ""}
              {a.sub.teacherName ? ` · GV: ${a.sub.teacherName}` : ""}
            </div>
          </div>
        </div>
        <OverallBadge label={a.sub.overallLabel} />
      </div>
      <div className="flex items-center gap-2" aria-label={`Tiến độ đánh giá ${progress}%`}>
        <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
          <div className="h-full rounded-full bg-[#00A19A]" style={{ width: `${progress}%` }} />
        </div>
        <span className="text-[11px] font-semibold tabular-nums text-slate-600 w-9 text-right">{progress}%</span>
      </div>

      {a.evaluated.length === 0 ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
          Chưa có bài học nào được đánh giá trong năm học.
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_260px]">
          {/* Biểu đồ phân bố */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#003B3A]">Phân bố kết quả theo nhóm năng lực</span>
              <div className="flex items-center gap-3 text-[11px] text-slate-600">
                {LEVELS.map((l) => (
                  <span key={l.key} className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: l.color }} />
                    {l.label}
                  </span>
                ))}
              </div>
            </div>
            {hasCriteriaData ? (
              GROUPS.map((g) => <StackedRow key={g.key} label={g.label} tally={a.groups[g.key]} unit="lượt" />)
            ) : (
              <p className="text-[11px] text-slate-400">
                {a.structureLoaded ? "Chưa có dữ liệu đánh giá theo tiêu chí." : "Đang tải khung tiêu chí…"}
              </p>
            )}
            <div className="border-t border-dashed border-slate-200 pt-2">
              <StackedRow label="Kết quả bài" tally={a.lessonTally} unit="bài" />
            </div>
          </div>

          {/* Điểm cần chú ý */}
          <div className="space-y-2 text-[11px]">
            <div>
              <div className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                Bài cần hỗ trợ
                <span className="tabular-nums text-slate-400">({a.needSupport.length})</span>
              </div>
              {a.needSupport.length === 0 ? (
                <p className="text-slate-400">Không có bài ở mức Cần cố gắng.</p>
              ) : (
                <ul className="space-y-0.5 text-slate-700">
                  {a.needSupport.slice(0, 3).map((l) => (
                    <li key={l.id} className="truncate" title={l.lessonName}>
                      Bài {l.periodIndex}: {l.lessonName}
                    </li>
                  ))}
                  {a.needSupport.length > 3 && (
                    <li className="text-slate-400">+{a.needSupport.length - 3} bài khác</li>
                  )}
                </ul>
              )}
            </div>
            <div>
              <div className="mb-1 flex items-center gap-1 font-semibold text-slate-700">
                <MessageSquareQuote className="w-3.5 h-3.5 text-[#00736E]" aria-hidden="true" />
                Nhận xét gần nhất
              </div>
              {a.feedbacks.length === 0 ? (
                <p className="text-slate-400">Chưa có nhận xét của giáo viên.</p>
              ) : (
                <ul className="space-y-1.5">
                  {a.feedbacks.map((l) => (
                    <li key={l.id} className="text-slate-700 leading-relaxed">
                      <span className="font-semibold text-slate-500">Bài {l.periodIndex}:</span> {l.teacherFeedback}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bảng dữ liệu (chỉ bài đã đánh giá) — thu gọn mặc định, ẩn khi in */}
      {!isPrintMode && a.evaluated.length > 0 && (
        <details className="group text-[11px]">
          <summary className="cursor-pointer select-none font-semibold text-[#00736E] hover:underline print:hidden">
            Xem chi tiết {a.evaluated.length} bài đã đánh giá
          </summary>
          <table className="mt-2 w-full border-collapse text-left">
            <thead className="text-slate-500">
              <tr className="border-b border-slate-200">
                <th className="py-1.5 pr-2 font-semibold">Bài học</th>
                <th className="py-1.5 px-2 font-semibold w-28">Kết quả</th>
                <th className="py-1.5 pl-2 font-semibold">Nhận xét của giáo viên</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {a.evaluated.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="py-1.5 pr-2">
                    <span className="tabular-nums text-slate-400">Bài {l.periodIndex}</span> {l.lessonName}
                  </td>
                  <td className="py-1.5 px-2">
                    <OverallBadge label={l.evalLabel} />
                  </td>
                  <td className="py-1.5 pl-2">{l.teacherFeedback || <span className="text-slate-400">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}
