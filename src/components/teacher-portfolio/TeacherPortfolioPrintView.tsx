"use client"

import { Printer } from "lucide-react"
import { formatDecimalVi, formatPercentVi } from "@/lib/department-quality/calculations"
import { extractTeacherAiTierBadge, formatNpsSigned } from "@/lib/teacher-portfolio/calculations"
import type { TeacherPortfolioDetailResponse } from "@/lib/teacher-portfolio/types"
import { TeacherAiTierAvatar } from "./TeacherAiTierAvatar"

export function TeacherPortfolioPrintView({ data }: { data: TeacherPortfolioDetailResponse }) {
  const { profile, assignments, tasks, kpis, competency, quality, advisoryProgress, nps, achievements, summary } = data
  const aiTierBadge = extractTeacherAiTierBadge(achievements.teacherAwards)
  const exportDate = new Date(data.generatedAt).toLocaleString("vi-VN")
  const semesterLabel =
    data.semester === "HK1" ? "Học kỳ I" : data.semester === "HK2" ? "Học kỳ II" : "Cả năm học"

  return (
    <div className="min-h-screen bg-slate-100 py-6 px-4 print:bg-white print:p-0">
      {/* Non-printable action bar */}
      <div className="max-w-[210mm] mx-auto mb-4 flex items-center justify-between print:hidden">
        <div className="text-xs text-slate-600 font-medium">
          Bản in chuẩn A4 — Hồ sơ năng lực giáo viên ({profile.teacherCode})
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold shadow-xs"
        >
          <Printer className="w-4 h-4" />
          <span>In / Lưu PDF</span>
        </button>
      </div>

      {/* A4 Sheet */}
      <div className="max-w-[210mm] mx-auto bg-white border border-[#E2E8F0] shadow-sm p-8 print:border-none print:shadow-none print:p-6 space-y-5 text-xs text-slate-800 tabular-nums">
        {/* Header */}
        <div className="border-b-2 border-[#003B3A] pb-4 flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold text-[#00736E]">HỆ THỐNG GIÁO DỤC SKY-LINE • SSM</div>
            <h1 className="text-xl font-bold text-[#003B3A] mt-0.5">HỒ SƠ NĂNG LỰC GIÁO VIÊN</h1>
            <div className="mt-1 text-slate-600">
              Năm học: <strong>{data.academicYear.name}</strong> • Kỳ áp dụng: <strong>{semesterLabel}</strong>
            </div>
          </div>
          <div className="text-right text-[11px] text-slate-500 space-y-0.5">
            <div>Ngày xuất: {exportDate}</div>
            <div>
              Trạng thái tổng kết:{" "}
              <strong className="text-[#003B3A]">
                {summary.status === "LOCKED" ? `Đã chốt (v${summary.versionNumber})` : "Bản nháp"}
              </strong>
            </div>
            <div>Phạm vi xuất: {data.permissions.roleDisplayLabel}</div>
          </div>
        </div>

        {/* 1. Profile Info */}
        <div className="flex items-center gap-4 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0]">
          <TeacherAiTierAvatar
            avatarUrl={profile.avatarUrl}
            teacherName={profile.teacherName}
            initials={profile.initials}
            badge={aiTierBadge}
            size="print"
          />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 flex-1">
            <div>
              <div className="text-[10.5px] text-slate-500">Họ và tên / Mã GV</div>
              <div className="font-bold text-[#003B3A]">{profile.teacherName}</div>
              <div className="text-[11px] text-slate-600">{profile.teacherCode}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-500">Chức vụ & Vai trò</div>
              <div className="font-semibold">{profile.position}</div>
              <div className="text-[11px] text-slate-600">{profile.rolesInPeriod.join(", ")}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-500">Cơ sở & Tổ CM</div>
              <div className="font-semibold">{profile.campusName}</div>
              <div className="text-[11px] text-slate-600">{profile.primaryDepartmentName}</div>
            </div>
            <div>
              <div className="text-[10.5px] text-slate-500">Trình độ & Thâm niên</div>
              <div className="font-semibold">{profile.qualification || profile.mainSubjectName || "—"}</div>
              <div className="text-[11px] text-slate-600">Thâm niên: {profile.seniorityLabel}</div>
            </div>
          </div>
        </div>

        {/* 2. Key KPIs Summary */}
        <div className="grid grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl border border-[#E2E8F0]">
            <div className="text-[10.5px] text-slate-500">Công việc hoàn thành</div>
            <div className="text-base font-bold text-[#003B3A] mt-0.5">
              {tasks.completedCount}/{tasks.totalValid}
            </div>
            <div className="text-[10.5px] text-slate-500">Quá hạn: {tasks.overdueCount}</div>
          </div>
          <div className="p-3 rounded-xl border border-[#E2E8F0]">
            <div className="text-[10.5px] text-slate-500">Chỉ tiêu KPI đạt</div>
            <div className="text-base font-bold text-[#003B3A] mt-0.5">
              {kpis.passedCount}/{kpis.evaluatedCount}
            </div>
            <div className="text-[10.5px] text-slate-500">Chưa có KQ: {kpis.unmeasuredCount}</div>
          </div>
          <div className="p-3 rounded-xl border border-[#E2E8F0]">
            <div className="text-[10.5px] text-slate-500">Dự giờ đã duyệt</div>
            <div className="text-base font-bold text-[#003B3A] mt-0.5">
              {competency.observations.taughtApprovedCount}
              {competency.observations.plannedTaught !== null ? `/${competency.observations.plannedTaught}` : ""} tiết
            </div>
            <div className="text-[10.5px] text-slate-500">Đi dự: {competency.observations.observedApprovedCount} tiết</div>
          </div>
          <div className="p-3 rounded-xl border border-[#E2E8F0]">
            <div className="text-[10.5px] text-slate-500">HS tiến bộ ({quality.selectedPeriod}) & NPS</div>
            <div className="text-base font-bold text-emerald-700 mt-0.5">
              {quality.overallImprovedRate !== null ? formatPercentVi(quality.overallImprovedRate) : "—"}
            </div>
            <div className="text-[10.5px] text-slate-500">
              {quality.totalImproved}/{quality.totalPaired} {quality.unitLabel} • NPS {formatNpsSigned(nps.overallNps)} (n={nps.overallResponses})
            </div>
          </div>
        </div>

        {/* 3. Assignments */}
        <div className="space-y-1.5">
          <h2 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-1">
            1. Phân công công tác (GVCN & GVBM)
          </h2>
          <div className="text-[11.5px] text-slate-700">
            <strong>Chủ nhiệm:</strong>{" "}
            {assignments.homeroom.length > 0
              ? assignments.homeroom.map((h) => `${h.className} (${h.roleLabel})`).join(", ")
              : "Không chủ nhiệm"}
          </div>
          <div className="text-[11.5px] text-slate-700">
            <strong>Giảng dạy bộ môn:</strong>{" "}
            {assignments.subjectTeaching.length > 0
              ? assignments.subjectTeaching
                  .map((s) => `${s.subjectName} — ${s.className} (HK${s.semester}${s.weeklyPeriods ? `, ${s.weeklyPeriods}t/tuần` : ""})`)
                  .join("; ")
              : "Chưa có phân công bộ môn"}
          </div>
        </div>

        {/* 4. Quality & Progress */}
        {quality.rows.length > 0 && (
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-1">
              2. Chất lượng giảng dạy & Học sinh tiến bộ ({quality.selectedPeriodLabel})
            </h2>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#003B3A] text-white">
                  <th className="py-1.5 px-2 text-left">Lớp — Môn</th>
                  <th className="py-1.5 px-2 text-right">Có KQ / Sĩ số</th>
                  <th className="py-1.5 px-2 text-right">Đạt ≥5</th>
                  <th className="py-1.5 px-2 text-right">Tỷ lệ tiến bộ</th>
                  <th className="py-1.5 px-2 text-right">STDEV.P KSĐN</th>
                  <th className="py-1.5 px-2 text-right">STDEV.P {quality.selectedPeriod}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {quality.rows.map((r) => (
                  <tr key={r.key}>
                    <td className="py-1.5 px-2 font-medium">{r.className} — {r.subjectName}</td>
                    <td className="py-1.5 px-2 text-right">{r.validResultCount}/{r.totalStudentsInScope}</td>
                    <td className="py-1.5 px-2 text-right">{formatPercentVi(r.standardMetRate)}</td>
                    <td className="py-1.5 px-2 text-right font-semibold">{r.improvedDisplay}</td>
                    <td className="py-1.5 px-2 text-right">{formatDecimalVi(r.baselineStdDev)}</td>
                    <td className="py-1.5 px-2 text-right">{formatDecimalVi(r.currentStdDev)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 4B. GVCN Academic Advisory Progress */}
        {advisoryProgress?.isAssigned && (
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-1">
              Cố vấn học tập (GVCN) & Tỷ lệ HS tiến bộ sau khi cố vấn ({advisoryProgress.appliedTermLabel})
            </h2>
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#003B3A] text-white">
                  <th className="py-1.5 px-2 text-left">Lớp chủ nhiệm (CVHT)</th>
                  <th className="py-1.5 px-2 text-right">Sĩ số</th>
                  <th className="py-1.5 px-2 text-right">Có mục tiêu SMART</th>
                  <th className="py-1.5 px-2 text-right">Đã cố vấn 1:1</th>
                  <th className="py-1.5 px-2 text-right">Tiến bộ sau cố vấn</th>
                  <th className="py-1.5 px-2 text-right">Tiến bộ toàn lớp ĐG</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {advisoryProgress.rows.map((r) => (
                  <tr key={r.classId}>
                    <td className="py-1.5 px-2 font-medium">{r.className}</td>
                    <td className="py-1.5 px-2 text-right">{r.totalStudents}</td>
                    <td className="py-1.5 px-2 text-right">
                      {r.withGoalsCount}/{r.totalStudents}
                    </td>
                    <td className="py-1.5 px-2 text-right">
                      {r.consultedStudentsCount}/{r.totalStudents} ({r.totalConsultationSessions} phiên)
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold text-emerald-700">
                      {r.progressDisplayAfterConsultation}
                    </td>
                    <td className="py-1.5 px-2 text-right font-semibold">
                      {r.overallProgressDisplay}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. Achievements */}
        {(achievements.teacherAwards.length > 0 || achievements.studentCoachingAwards.length > 0) && (
          <div className="space-y-1.5">
            <h2 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-1">
              3. Thành tích cá nhân & Bồi dưỡng học sinh
            </h2>
            <ul className="list-disc pl-5 space-y-0.5 text-[11.5px]">
              {achievements.teacherAwards.map((a) => (
                <li key={a.id}>
                  <strong>{a.title}</strong> ({a.groupLabel}
                  {a.awardScope ? ` • ${a.awardScope}` : ""})
                </li>
              ))}
              {achievements.studentCoachingAwards.map((s) => (
                <li key={s.id}>
                  Bồi dưỡng HS: <strong>{s.studentOrTeam}</strong> — {s.examName} ({s.awardLevelLabel})
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* 6. Annual / Semester Summary */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold text-[#003B3A] border-b border-[#E2E8F0] pb-1">
            4. Nhận xét tổng kết & Định hướng phát triển
          </h2>
          <div className="grid grid-cols-3 gap-3 text-[11.5px]">
            <div className="p-2.5 rounded-lg border border-[#E2E8F0]">
              <div className="font-semibold text-[#003B3A] mb-1">Điểm mạnh</div>
              <div className="whitespace-pre-wrap text-slate-700">{summary.strengths || "Chưa có nhận xét."}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E8F0]">
              <div className="font-semibold text-[#003B3A] mb-1">Cần cải thiện</div>
              <div className="whitespace-pre-wrap text-slate-700">{summary.improvements || "Chưa có nhận xét."}</div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E8F0]">
              <div className="font-semibold text-[#003B3A] mb-1">Mục tiêu kỳ tới</div>
              <div className="whitespace-pre-wrap text-slate-700">{summary.nextGoals || "Chưa có nhận xét."}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
