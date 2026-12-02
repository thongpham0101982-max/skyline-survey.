"use client";

import React, { useMemo, useState, useEffect } from "react";
import {
  Compass,
  FileText,
  Calendar,
  UserCheck,
  Search,
  ChevronRight,
  CheckCircle2,
  ClipboardList,
  Sparkles,
  BookOpen,
  MessageSquareText,
  X,
} from "lucide-react";

export interface CareerIntensiveSession {
  id: string;
  periodType: string;
  periodName: string;
  trackingLevel: string;
  comment: string;
  discussion: string;
  homework: string;
  tools: string[];
  updatedStatus: string;
  createdAt: string;
  counselorName: string;
}

export interface StudentCareerInsight {
  studentId: string;
  studentCode: string;
  studentName: string;
  holland: {
    hollandCode: string;
    scores: { R: number; I: number; A: number; S: number; E: number; C: number };
    top3: any[];
    recommendedCareerClusters: string[];
    combinedInterpretation: string;
    studentReflection: string;
    advisorReviewNote: string;
    advisorName: string | null;
    submittedAt: string | null;
  } | null;
  careerIntensive: {
    targetId: string;
    status: string;
    terminationStatus: string;
    outcome: string;
    notes: string;
    reason: string;
    assignedCounselors: string[];
    latestLevel: string;
    sessionCount: number;
    sessions: CareerIntensiveSession[];
  } | null;
  consultationLogs: Array<{
    id: string;
    meetingDate: string;
    content: string;
    difficulties: string;
    nextActions: string;
    notes: string;
    studentReflection: string;
    academicTopic: string;
    status: string;
    teacherName: string;
  }>;
}

export interface CareerInsightsPayload {
  summary: {
    totalStudents: number;
    hollandCompletedCount: number;
    careerIntensiveCount: number;
    totalIntensiveSessions: number;
    totalConsultationLogs: number;
  };
  byStudentId: Record<string, StudentCareerInsight>;
}

interface CareerInsightsTabProps {
  students: Array<{ id: string; studentCode: string; studentName: string }>;
  data: CareerInsightsPayload | null;
  loading: boolean;
  initialSelectedStudentId?: string | null;
  onClearInitialSelection?: () => void;
}

const RIASEC_META: Array<{ key: "R" | "I" | "A" | "S" | "E" | "C"; label: string }> = [
  { key: "R", label: "Kỹ thuật (R)" },
  { key: "I", label: "Nghiên cứu (I)" },
  { key: "A", label: "Nghệ thuật (A)" },
  { key: "S", label: "Xã hội (S)" },
  { key: "E", label: "Quản lý (E)" },
  { key: "C", label: "Nghiệp vụ (C)" },
];

function formatViDate(iso?: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
}

function getLevelBadgeClass(level: string) {
  const norm = (level || "").toLowerCase();
  if (norm.includes("đạt") || norm.includes("tốt") || norm.includes("hoàn thành") || norm.includes("rõ định hướng")) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (norm.includes("tiến bộ") || norm.includes("duy trì") || norm.includes("đang")) {
    return "bg-amber-50 text-amber-800 border-amber-200";
  }
  if (norm.includes("cần hỗ trợ") || norm.includes("ưu tiên") || norm.includes("cảnh báo")) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-50 text-slate-700 border-slate-200";
}

export default function CareerInsightsTab({
  students,
  data,
  loading,
  initialSelectedStudentId,
  onClearInitialSelection,
}: CareerInsightsTabProps) {
  const [filterMode, setFilterMode] = useState<"ALL" | "HOLLAND" | "INTENSIVE" | "LOGS">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(initialSelectedStudentId || null);

  useEffect(() => {
    if (initialSelectedStudentId) {
      setSelectedStudentId(initialSelectedStudentId);
      onClearInitialSelection?.();
    }
  }, [initialSelectedStudentId, onClearInitialSelection]);

  const enrichedList = useMemo(() => {
    const byId = data?.byStudentId || {};
    return students.map((st) => {
      const insight = byId[st.id];
      return {
        studentId: st.id,
        studentCode: st.studentCode,
        studentName: st.studentName,
        holland: insight?.holland || null,
        careerIntensive: insight?.careerIntensive || null,
        consultationLogs: insight?.consultationLogs || [],
      } as StudentCareerInsight;
    });
  }, [students, data]);

  const filteredList = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedList.filter((item) => {
      if (filterMode === "HOLLAND" && !item.holland) return false;
      if (filterMode === "INTENSIVE" && !item.careerIntensive) return false;
      if (filterMode === "LOGS" && item.consultationLogs.length === 0) return false;
      if (q) {
        const hitName = item.studentName.toLowerCase().includes(q);
        const hitCode = item.studentCode.toLowerCase().includes(q);
        const hitHolland = (item.holland?.hollandCode || "").toLowerCase().includes(q);
        if (!hitName && !hitCode && !hitHolland) return false;
      }
      return true;
    });
  }, [enrichedList, filterMode, searchQuery]);

  const selectedInsight = useMemo(() => {
    if (!selectedStudentId) return null;
    return enrichedList.find((i) => i.studentId === selectedStudentId) || null;
  }, [enrichedList, selectedStudentId]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-xs text-slate-500">
        Đang đồng bộ kết quả Hướng nghiệp chuyên sâu & Nhật ký tư vấn của giáo viên...
      </div>
    );
  }

  const summary = data?.summary || {
    totalStudents: students.length,
    hollandCompletedCount: 0,
    careerIntensiveCount: 0,
    totalIntensiveSessions: 0,
    totalConsultationLogs: 0,
  };

  return (
    <div className="space-y-4">
      {/* 1. Unified Sky-Line Academic Ledger Strip */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs tabular-nums">
            <span className="font-bold text-[#003B3A]">Tổng hợp Hướng nghiệp & Tư vấn lớp:</span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] font-semibold">
              <Compass className="w-3.5 h-3.5" />
              Đã có Holland: {summary.hollandCompletedCount}/{summary.totalStudents} HS
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
              <UserCheck className="w-3.5 h-3.5" />
              HN chuyên sâu: {summary.careerIntensiveCount} HS ({summary.totalIntensiveSessions} phiên)
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 font-semibold">
              <FileText className="w-3.5 h-3.5 text-[#008B85]" />
              Nhật ký tư vấn GV: {summary.totalConsultationLogs} lượt
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên HS, mã HS, mã Holland..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00A19A]/30 focus:border-[#00A19A]"
            />
          </div>
        </div>

        {/* Filter pills */}
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-[#F1F5F9]">
          {[
            { id: "ALL" as const, label: `Tất cả học sinh (${enrichedList.length})` },
            { id: "HOLLAND" as const, label: `Có kết quả Holland (${summary.hollandCompletedCount})` },
            { id: "INTENSIVE" as const, label: `Hướng nghiệp chuyên sâu (${summary.careerIntensiveCount})` },
            {
              id: "LOGS" as const,
              label: `Có nhật ký tư vấn GV (${enrichedList.filter((i) => i.consultationLogs.length > 0).length})`,
            },
          ].map((pill) => {
            const active = filterMode === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilterMode(pill.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer tabular-nums ${
                  active
                    ? "bg-[#003B3A] text-white"
                    : "bg-[#F8FAFC] text-slate-600 hover:bg-slate-100 border border-[#E2E8F0]"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Selected Student Detail Panel (when a student is selected) */}
      {selectedInsight && (
        <div className="bg-white rounded-2xl border-l-4 border-l-[#003B3A] border border-[#E2E8F0] shadow-sm overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center font-bold text-xs">
                {selectedInsight.studentName.trim().split(" ").pop()?.charAt(0) || "H"}
              </div>
              <div>
                <div className="text-sm font-bold text-[#003B3A] flex items-center gap-2">
                  <span>{selectedInsight.studentName}</span>
                  <span className="text-xs font-medium text-slate-500 tabular-nums">
                    ({selectedInsight.studentCode})
                  </span>
                  {selectedInsight.holland?.hollandCode && (
                    <span className="px-2 py-0.5 rounded-md bg-[#003B3A] text-[#5EEAD4] text-[11px] font-bold tracking-wide">
                      Holland: {selectedInsight.holland.hollandCode}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  Hồ sơ kết quả Hướng nghiệp chuyên sâu & Nhật ký tư vấn đồng hành của giáo viên
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedStudentId(null)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-200/70 transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Đóng chi tiết</span>
            </button>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Left Column: Hướng nghiệp chuyên sâu & Holland */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-[#00A19A]" />
                  <span>Kết quả Hướng nghiệp chuyên sâu & Trắc nghiệm Holland</span>
                </h4>
              </div>

              {/* Holland summary card */}
              {selectedInsight.holland ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-slate-600">Mã sở thích nghề nghiệp:</span>
                      <span className="px-2.5 py-0.5 rounded-md bg-[#008B85] text-white text-xs font-bold">
                        {selectedInsight.holland.hollandCode || "Đã hoàn thành"}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Ngày khảo sát: {formatViDate(selectedInsight.holland.submittedAt)}
                    </span>
                  </div>

                  {/* RIASEC 6 bars */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 tabular-nums">
                    {RIASEC_META.map((m) => {
                      const val = selectedInsight.holland?.scores?.[m.key] ?? 0;
                      const maxVal = Math.max(
                        18,
                        ...RIASEC_META.map((x) => selectedInsight.holland?.scores?.[x.key] ?? 0)
                      );
                      const pct = Math.min(100, Math.round((val / maxVal) * 100));
                      return (
                        <div key={m.key} className="bg-white rounded-lg border border-[#E2E8F0] p-2">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-medium text-slate-600">{m.label}</span>
                            <span className="font-bold text-[#003B3A]">{val}</span>
                          </div>
                          <div className="mt-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#00A19A]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {selectedInsight.holland.recommendedCareerClusters.length > 0 && (
                    <div className="text-xs">
                      <span className="font-semibold text-slate-600">Nhóm ngành gợi ý: </span>
                      <span className="text-slate-800">
                        {selectedInsight.holland.recommendedCareerClusters.slice(0, 5).join(" • ")}
                      </span>
                    </div>
                  )}

                  {selectedInsight.holland.advisorReviewNote && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#CCFBF1] text-xs text-slate-700">
                      <span className="font-semibold text-[#00736E]">Nhận xét GV/CVHT: </span>
                      {selectedInsight.holland.advisorReviewNote}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-3.5 text-xs text-slate-500">
                  Học sinh chưa có kết quả trắc nghiệm Holland hoàn thành.
                </div>
              )}

              {/* Career Intensive Tracking & Sessions */}
              {selectedInsight.careerIntensive ? (
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#00A19A]" />
                      <span>Tiến độ Hướng nghiệp chuyên sâu</span>
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getLevelBadgeClass(
                        selectedInsight.careerIntensive.latestLevel
                      )}`}
                    >
                      {selectedInsight.careerIntensive.latestLevel}
                    </span>
                  </div>

                  {selectedInsight.careerIntensive.assignedCounselors.length > 0 && (
                    <div className="text-xs text-slate-600">
                      GV phụ trách chuyên sâu:{" "}
                      <strong className="text-[#003B3A]">
                        {selectedInsight.careerIntensive.assignedCounselors.join(", ")}
                      </strong>
                    </div>
                  )}

                  {(selectedInsight.careerIntensive.outcome || selectedInsight.careerIntensive.notes) && (
                    <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-slate-700 space-y-1">
                      {selectedInsight.careerIntensive.outcome && (
                        <div>
                          <span className="font-semibold text-[#003B3A]">Kết quả / Định hướng: </span>
                          {selectedInsight.careerIntensive.outcome}
                        </div>
                      )}
                      {selectedInsight.careerIntensive.notes && (
                        <div>
                          <span className="font-semibold text-slate-600">Ghi chú chuyên môn: </span>
                          {selectedInsight.careerIntensive.notes}
                        </div>
                      )}
                    </div>
                  )}

                  {selectedInsight.careerIntensive.sessions.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Lịch sử các phiên tư vấn hướng nghiệp chuyên sâu ({selectedInsight.careerIntensive.sessions.length} phiên):
                      </div>
                      {selectedInsight.careerIntensive.sessions.map((sess) => (
                        <div
                          key={sess.id}
                          className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#003B3A]">{sess.periodName}</span>
                            <div className="flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                              <span>{sess.counselorName}</span>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3" />
                                {formatViDate(sess.createdAt)}
                              </span>
                            </div>
                          </div>
                          {sess.discussion && (
                            <p className="text-slate-700 leading-relaxed whitespace-pre-line">{sess.discussion}</p>
                          )}
                          {sess.homework && (
                            <div className="p-2 rounded-lg bg-white border border-emerald-200/70 text-[11.5px] text-emerald-900">
                              <span className="font-semibold text-emerald-700">Nhiệm vụ sau buổi tư vấn: </span>
                              {sess.homework}
                            </div>
                          )}
                          {sess.tools.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {sess.tools.map((t, i) => (
                                <span
                                  key={i}
                                  className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10.5px] text-slate-600"
                                >
                                  {t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-xs text-slate-500 italic">
                      Đã lập hồ sơ theo dõi chuyên sâu, chưa ghi nhận phiên tư vấn chi tiết.
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-3.5 text-xs text-slate-500">
                  Học sinh chưa có hồ sơ theo dõi Hướng nghiệp chuyên sâu.
                </div>
              )}
            </div>

            {/* Right Column: Nhật ký tư vấn 1:1 của GV */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-[#003B3A] flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4 text-[#00A19A]" />
                  <span>Nhật ký tư vấn của Giáo viên ({selectedInsight.consultationLogs.length})</span>
                </h4>
              </div>

              {selectedInsight.consultationLogs.length > 0 ? (
                <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
                  {selectedInsight.consultationLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5 border-b border-[#E2E8F0]">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-bold text-[#003B3A] tabular-nums">
                            <Calendar className="w-3.5 h-3.5 text-[#008B85]" />
                            {formatViDate(log.meetingDate)}
                          </span>
                          {log.academicTopic && (
                            <span className="px-2 py-0.5 rounded bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] text-[10.5px] font-semibold">
                              {log.academicTopic}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-600">
                          GV: {log.teacherName}
                        </span>
                      </div>

                      <div className="space-y-1.5 leading-relaxed">
                        <div>
                          <span className="font-semibold text-[#003B3A]">Nội dung tư vấn: </span>
                          <span className="text-slate-700 whitespace-pre-line">{log.content}</span>
                        </div>
                        {log.difficulties && (
                          <div>
                            <span className="font-semibold text-amber-800">Khó khăn ghi nhận: </span>
                            <span className="text-slate-700 whitespace-pre-line">{log.difficulties}</span>
                          </div>
                        )}
                        {log.nextActions && (
                          <div className="p-2 rounded-lg bg-white border border-[#E2E8F0]">
                            <span className="font-semibold text-[#00736E]">Hành động tiếp theo: </span>
                            <span className="text-slate-700 whitespace-pre-line">{log.nextActions}</span>
                          </div>
                        )}
                        {log.studentReflection && (
                          <div className="text-[11.5px] text-slate-600 italic">
                            Tự đánh giá của học sinh: “{log.studentReflection}”
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500 space-y-1.5">
                  <ClipboardList className="w-6 h-6 text-slate-300 mx-auto" />
                  <div>Chưa có nhật ký tư vấn 1:1 nào của giáo viên cho học sinh này.</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Sky-Line Academic Ledger Table */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#003B3A] border-b border-[#003B3A]">
            <tr className="text-[11px] font-semibold whitespace-nowrap">
              <th className="py-3 px-3 text-center w-12 text-white">STT</th>
              <th className="py-3 px-3 text-teal-100 w-28">Mã HS</th>
              <th className="py-3 px-3 text-white min-w-[170px]">Họ và tên</th>
              <th className="py-3 px-3 text-center text-[#5EEAD4] w-28">Mã Holland</th>
              <th className="py-3 px-3 text-teal-100 min-w-[230px]">Kết quả Hướng nghiệp chuyên sâu</th>
              <th className="py-3 px-3 text-center text-teal-100 w-28">Phiên tư vấn HN</th>
              <th className="py-3 px-3 text-teal-100 min-w-[220px]">Nhật ký tư vấn gần nhất của GV</th>
              <th className="py-3 px-3 text-center text-white w-28">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] text-xs bg-white tabular-nums">
            {filteredList.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-500">
                  Không có học sinh nào khớp bộ lọc hiện tại.
                </td>
              </tr>
            ) : (
              filteredList.map((item, idx) => {
                const isSelected = selectedStudentId === item.studentId;
                const latestLog = item.consultationLogs[0] || null;
                return (
                  <tr
                    key={item.studentId}
                    onClick={() => setSelectedStudentId(item.studentId)}
                    className={`transition-colors align-middle cursor-pointer ${
                      isSelected
                        ? "bg-[#F0FDFA]/70 hover:bg-[#F0FDFA]"
                        : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <td className="py-3 px-3 text-center font-semibold text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-3 font-medium text-slate-600">{item.studentCode}</td>
                    <td className="py-3 px-3 font-bold text-[#003B3A]">{item.studentName}</td>
                    <td className="py-3 px-3 text-center">
                      {item.holland?.hollandCode ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[#F0FDFA] border border-[#CCFBF1] text-[#00736E] font-bold text-[11px]">
                          {item.holland.hollandCode}
                        </span>
                      ) : (
                        <span className="text-slate-300">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {item.careerIntensive ? (
                        <div className="space-y-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${getLevelBadgeClass(
                              item.careerIntensive.latestLevel
                            )}`}
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            {item.careerIntensive.latestLevel}
                          </span>
                          {item.careerIntensive.assignedCounselors.length > 0 && (
                            <div className="text-[11px] text-slate-500">
                              GV: {item.careerIntensive.assignedCounselors.join(", ")}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Chưa theo dõi chuyên sâu</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      {item.careerIntensive && item.careerIntensive.sessionCount > 0 ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold text-[11px]">
                          {item.careerIntensive.sessionCount} phiên
                        </span>
                      ) : (
                        <span className="text-slate-300">0</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {latestLog ? (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <span className="font-semibold text-[#00736E]">
                              {item.consultationLogs.length} lượt
                            </span>
                            <span>•</span>
                            <span>{formatViDate(latestLog.meetingDate)}</span>
                            <span>•</span>
                            <span className="truncate max-w-[120px]">{latestLog.teacherName}</span>
                          </div>
                          <p className="text-[11.5px] text-slate-700 line-clamp-1">{latestLog.content}</p>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">Chưa có nhật ký tư vấn</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedStudentId(item.studentId);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#003B3A] text-white"
                            : "bg-[#F0FDFA] text-[#00736E] hover:bg-[#CCFBF1]/70 border border-[#CCFBF1]"
                        }`}
                      >
                        <BookOpen className="w-3 h-3" />
                        <span>Chi tiết</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
