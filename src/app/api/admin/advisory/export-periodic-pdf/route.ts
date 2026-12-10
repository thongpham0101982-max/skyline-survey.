import fs from "fs"
import path from "path"
import {
  resolveAdvisoryCaller,
  isManagementRole,
  resolveTeacherAssignedClassIds
} from "@/lib/advisory/rbac-guard"
import {
  fetchPeriodicAdvisoryReport,
  type PeriodicAdvisoryReportData,
  type PeriodicReportType
} from "@/lib/advisory/periodic-report-service"

export const dynamic = "force-dynamic"

function esc(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function getLogoBase64(): string {
  try {
    const logoPath = path.join(process.cwd(), "public", "logo.png")
    if (fs.existsSync(logoPath)) {
      const buffer = fs.readFileSync(logoPath)
      return `data:image/png;base64,${buffer.toString("base64")}`
    }
  } catch {
    // ignore
  }
  return ""
}

function fmtRate(v: number | null | undefined): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—"
  return `${v.toFixed(1).replace(/\.0$/, "")}%`
}

function rateColor(rate: number | null): string {
  if (rate === null) return "#64748B"
  if (rate >= 85) return "#059669"
  if (rate >= 55) return "#D97706"
  return "#E11D48"
}

function renderGroupedBarSvg(report: PeriodicAdvisoryReportData): string {
  const items = report.byGrade.length > 0 ? report.byGrade : report.byCampus
  if (items.length === 0) {
    return `<div style="font-size:11px;color:#64748B;text-align:center;padding:24px 0;">Chưa có dữ liệu phân bổ theo khối/cơ sở.</div>`
  }

  const width = 560
  const height = 190
  const padL = 34
  const padR = 14
  const padT = 18
  const padB = 34
  const chartW = width - padL - padR
  const chartH = height - padT - padB
  const groupW = chartW / items.length
  const barW = Math.min(14, Math.max(7, (groupW - 18) / 4))

  const gridLines = [0, 25, 50, 75, 100]
    .map(v => {
      const y = padT + chartH - (v / 100) * chartH
      return `
        <line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#E2E8F0" stroke-width="0.7" stroke-dasharray="${v === 0 ? "" : "2,2"}" />
        <text x="${padL - 5}" y="${y + 3}" text-anchor="end" font-size="8.5" fill="#64748B">${v}%</text>
      `
    })
    .join("")

  const bars = items
    .map((item, idx) => {
      const cx = padL + idx * groupW + groupW / 2
      const startX = cx - barW * 2 - 3
      const vals = [
        { v: item.goalsSubmittedRate, color: "#003B3A" },
        { v: item.consultedStudentsRate, color: "#00A19A" },
        { v: item.hollandCompletedRate, color: "#0284C7" },
        { v: item.parentAccompaniedRate, color: "#D97706" }
      ]
      const rects = vals
        .map((b, bi) => {
          const h = Math.max(1.5, (Math.min(100, b.v) / 100) * chartH)
          const x = startX + bi * (barW + 2)
          const y = padT + chartH - h
          return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${b.color}" />`
        })
        .join("")

      return `
        ${rects}
        <text x="${cx.toFixed(1)}" y="${height - 16}" text-anchor="middle" font-size="9" font-weight="600" fill="#0F172A">${esc(item.label)}</text>
        <text x="${cx.toFixed(1)}" y="${height - 5}" text-anchor="middle" font-size="7.5" fill="#64748B">${item.totalStudents} HS</text>
      `
    })
    .join("")

  return `
    <svg viewBox="0 0 ${width} ${height}" width="100%" height="185" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      ${gridLines}
      ${bars}
    </svg>
    <div style="display:flex;gap:14px;justify-content:center;flex-wrap:wrap;margin-top:4px;font-size:9px;color:#334155;">
      <span><i style="display:inline-block;width:8px;height:8px;background:#003B3A;border-radius:2px;margin-right:4px;"></i>Lập mục tiêu</span>
      <span><i style="display:inline-block;width:8px;height:8px;background:#00A19A;border-radius:2px;margin-right:4px;"></i>Cố vấn 1:1</span>
      <span><i style="display:inline-block;width:8px;height:8px;background:#0284C7;border-radius:2px;margin-right:4px;"></i>Khảo sát Holland</span>
      <span><i style="display:inline-block;width:8px;height:8px;background:#D97706;border-radius:2px;margin-right:4px;"></i>PHHS đồng hành</span>
    </div>
  `
}

function renderRiasecBars(report: PeriodicAdvisoryReportData): string {
  const colors: Record<string, string> = {
    R: "#003B3A",
    I: "#00736E",
    A: "#00A19A",
    S: "#059669",
    E: "#D97706",
    C: "#475569"
  }
  return report.hollandDistribution
    .map(
      item => `
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;font-size:9.5px;">
        <div style="width:128px;color:#334155;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(item.label)}</div>
        <div style="flex:1;height:10px;background:#F1F5F9;border-radius:99px;overflow:hidden;">
          <div style="width:${Math.min(100, item.percent)}%;height:100%;background:${colors[item.code] || "#00A19A"};border-radius:99px;"></div>
        </div>
        <div style="width:62px;text-align:right;font-variant-numeric:tabular-nums;color:#0F172A;font-weight:600;">${item.count} (${fmtRate(item.percent)})</div>
      </div>`
    )
    .join("")
}

export async function GET(req: Request) {
  try {
    const caller = await resolveAdvisoryCaller()
    if (!caller.authenticated) {
      return new Response(
        `<h3 style="font-family:sans-serif;padding:24px;color:#B91C1C;">Vui lòng đăng nhập hệ thống SSM để xem báo cáo PDF.</h3>`,
        { status: 401, headers: { "Content-Type": "text/html; charset=utf-8" } }
      )
    }
    if (caller.actorRole !== "ADMIN" && caller.actorRole !== "TEACHER") {
      return new Response(
        `<h3 style="font-family:sans-serif;padding:24px;color:#B91C1C;">Bạn không có quyền truy cập báo cáo này.</h3>`,
        { status: 403, headers: { "Content-Type": "text/html; charset=utf-8" } }
      )
    }

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId") || ""
    const campusId = searchParams.get("campusId") || "ALL"
    const classId = searchParams.get("classId") || "ALL"
    const rawGrades = (searchParams.get("grades") || searchParams.get("grade") || "").trim()
    const grades = rawGrades ? rawGrades.split(",").map(g => g.trim()).filter(Boolean) : []
    const term = (searchParams.get("term") || "ALL").toUpperCase() as "ALL" | "HK1" | "HK2"
    const periodType = (searchParams.get("periodType") || "ALL_YEAR").toUpperCase() as PeriodicReportType
    const monthParam = searchParams.get("month")
    const month = monthParam ? Number(monthParam) : null
    const fromDate = searchParams.get("fromDate") || null
    const toDate = searchParams.get("toDate") || null
    const orientation = searchParams.get("orientation") === "portrait" ? "portrait" : "landscape"
    const includeAppendix = searchParams.get("includeAppendix") !== "false"
    const autoPrint = searchParams.get("autoPrint") === "true"
    const directDownload = searchParams.get("download") === "true"

    const isManager = caller.actorRole === "ADMIN" || isManagementRole(caller.rawRole)
    let allowedCampusIds: string[] | null = null
    let allowedClassIds: string[] | null = null

    if (isManager) {
      if (!caller.isFullAdmin && caller.campusIds.length > 0) {
        allowedCampusIds = caller.campusIds
      }
    } else {
      allowedClassIds = await resolveTeacherAssignedClassIds(caller, academicYearId || undefined)
      if (allowedClassIds.length === 0) {
        allowedClassIds = await resolveTeacherAssignedClassIds(caller)
      }
    }

    const report = await fetchPeriodicAdvisoryReport({
      academicYearId,
      campusId,
      grades,
      classId,
      term,
      periodType,
      month,
      fromDate,
      toDate,
      allowedCampusIds,
      allowedClassIds
    })

    const logoBase64 = getLogoBase64()
    const kpi = report.executiveKpis
    const generatedDateStr = new Date(report.meta.generatedAt).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    })
    const deployedGradesLabel =
      report.meta.appliedGrades.length > 0
        ? `Khối ${report.meta.appliedGrades.join(", ")}`
        : "Toàn bộ khối phổ thông"
    const documentFileName = `Bao_cao_CVHT_${report.meta.academicYearName.replace(/\s+/g, "_")}_${report.meta.periodType}`

    const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Báo cáo Giám sát Cố vấn học tập — ${esc(report.meta.periodLabel)}</title>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js" defer></script>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 10mm 10mm 12mm 10mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: "Segoe UI", "Inter", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: #0F172A;
      background: #E2E8F0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: #003B3A;
      color: #FFFFFF;
      padding: 10px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.15);
    }
    .toolbar-left {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 13px;
      font-weight: 600;
    }
    .toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }
    .btn {
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.1);
      color: #FFFFFF;
      padding: 6px 12px;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn:hover { background: rgba(255,255,255,0.2); }
    .btn-primary {
      background: #00A19A;
      border-color: #00A19A;
    }
    .btn-primary:hover { background: #008B85; }
    .sheet {
      width: ${orientation === "landscape" ? "277mm" : "190mm"};
      margin: 16px auto;
      background: #FFFFFF;
      padding: 12mm 12mm 14mm 12mm;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
      border-radius: 6px;
    }
    .tabular { font-variant-numeric: tabular-nums; }
    .masthead {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #003B3A;
      padding-bottom: 10px;
      margin-bottom: 12px;
      gap: 16px;
    }
    .brand-box {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-box img {
      height: 44px;
      width: auto;
      object-fit: contain;
    }
    .org-name {
      font-size: 11px;
      font-weight: 700;
      color: #003B3A;
      letter-spacing: 0.3px;
    }
    .doc-title {
      font-size: 16px;
      font-weight: 800;
      color: #003B3A;
      margin: 2px 0;
    }
    .doc-subtitle {
      font-size: 10.5px;
      color: #475569;
    }
    .meta-box {
      text-align: right;
      font-size: 10px;
      color: #334155;
      line-height: 1.55;
      border-left: 3px solid #00A19A;
      padding-left: 10px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 8px;
      margin-bottom: 12px;
    }
    .kpi-card {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-top: 3px solid #003B3A;
      border-radius: 8px;
      padding: 8px 9px;
    }
    .kpi-card.teal { border-top-color: #00A19A; }
    .kpi-card.emerald { border-top-color: #059669; }
    .kpi-card.amber { border-top-color: #D97706; }
    .kpi-label {
      font-size: 9.5px;
      font-weight: 600;
      color: #475569;
      margin-bottom: 3px;
    }
    .kpi-value {
      font-size: 16px;
      font-weight: 800;
      color: #0F172A;
      line-height: 1.15;
    }
    .kpi-sub {
      font-size: 8.8px;
      color: #64748B;
      margin-top: 3px;
      line-height: 1.3;
    }
    .section-heading {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-left: 4px solid #003B3A;
      padding: 4px 10px;
      background: #F8FAFC;
      margin: 14px 0 8px 0;
      border-radius: 0 6px 6px 0;
    }
    .section-heading h2 {
      margin: 0;
      font-size: 12px;
      font-weight: 700;
      color: #003B3A;
    }
    .section-heading span {
      font-size: 9.5px;
      color: #64748B;
    }
    .pillar-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin-bottom: 10px;
    }
    .pillar-card {
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 9px 10px;
      background: #FFFFFF;
    }
    .pillar-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #F1F5F9;
      padding-bottom: 5px;
      margin-bottom: 6px;
    }
    .pillar-title {
      font-size: 10.5px;
      font-weight: 700;
      color: #003B3A;
    }
    .pillar-badge {
      font-size: 10px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 99px;
      background: #F0FDFA;
      color: #00736E;
      border: 1px solid #CCFBF1;
    }
    .metric-row {
      margin-bottom: 5px;
      font-size: 9.5px;
    }
    .metric-row-top {
      display: flex;
      justify-content: space-between;
      margin-bottom: 2px;
      color: #334155;
    }
    .bar-bg {
      height: 6px;
      background: #F1F5F9;
      border-radius: 99px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 99px;
    }
    .two-col {
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 12px;
      margin-bottom: 10px;
    }
    .panel {
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 9px 11px;
      background: #FFFFFF;
    }
    .panel-title {
      font-size: 10.5px;
      font-weight: 700;
      color: #003B3A;
      margin-bottom: 6px;
    }
    table.ledger {
      width: 100%;
      border-collapse: collapse;
      font-size: 9.2px;
      margin-bottom: 10px;
      font-variant-numeric: tabular-nums;
    }
    table.ledger thead th {
      background: #003B3A;
      color: #FFFFFF;
      font-weight: 600;
      text-align: left;
      padding: 6px 5px;
      border: 1px solid #003B3A;
      white-space: nowrap;
    }
    table.ledger thead th.sub { color: #CCFBF1; }
    table.ledger thead th.hi { color: #5EEAD4; }
    table.ledger thead th.num, table.ledger tbody td.num { text-align: right; }
    table.ledger thead th.ctr, table.ledger tbody td.ctr { text-align: center; }
    table.ledger tbody td {
      padding: 5px 5px;
      border-bottom: 1px solid #E2E8F0;
      border-left: 1px solid #F1F5F9;
      border-right: 1px solid #F1F5F9;
      vertical-align: middle;
    }
    table.ledger tbody tr:nth-child(even) { background: #F8FAFC; }
    table.ledger tbody tr.total-row td {
      background: #F0FDFA;
      font-weight: 700;
      color: #003B3A;
      border-top: 1.5px solid #003B3A;
      border-bottom: 1.5px solid #003B3A;
    }
    .pill {
      display: inline-block;
      padding: 1px 6px;
      border-radius: 99px;
      font-size: 8.5px;
      font-weight: 600;
    }
    .pill-green { background: #ECFDF5; color: #059669; }
    .pill-amber { background: #FFFBEB; color: #D97706; }
    .pill-red { background: #FFF1F2; color: #E11D48; }
    .pill-slate { background: #F1F5F9; color: #475569; }
    .insight-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      margin: 10px 0 14px 0;
    }
    .insight-box {
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 9.5px;
      line-height: 1.45;
    }
    .insight-box h4 {
      margin: 0 0 5px 0;
      font-size: 10px;
      color: #003B3A;
    }
    .insight-box ul {
      margin: 0;
      padding-left: 14px;
    }
    .insight-box li { margin-bottom: 3px; color: #334155; }
    .sign-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 18px;
      page-break-inside: avoid;
    }
    .sign-table td {
      width: 33.33%;
      text-align: center;
      vertical-align: top;
      padding: 4px 10px;
    }
    .sign-role { font-size: 10.5px; font-weight: 700; color: #003B3A; }
    .sign-note { font-size: 9px; font-style: italic; color: #64748B; margin-top: 2px; }
    .sign-space { height: 56px; }
    .sign-name { font-size: 10px; font-weight: 600; color: #0F172A; }
    .page-break { page-break-before: always; }
    .avoid-break { page-break-inside: avoid; }
    @media print {
      body { background: #FFFFFF; }
      .toolbar { display: none !important; }
      .sheet {
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
        box-shadow: none !important;
        border-radius: 0 !important;
      }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <div class="toolbar-left">
      <span>Báo cáo Giám sát Cố vấn học tập — ${esc(report.meta.periodLabel)}</span>
      <span style="opacity:0.75;font-weight:400;">(${orientation === "landscape" ? "A4 Ngang" : "A4 Dọc"} · ${kpi.totalClassesInDeployedGrades} lớp · ${kpi.totalStudents} HS)</span>
    </div>
    <div class="toolbar-actions">
      <button type="button" class="btn" onclick="switchOrientation('${orientation === "landscape" ? "portrait" : "landscape"}')">
        Đổi sang ${orientation === "landscape" ? "A4 Dọc" : "A4 Ngang"}
      </button>
      <button type="button" class="btn" onclick="toggleAppendix()">
        ${includeAppendix ? "Ẩn Phụ lục Đôn đốc" : "Hiện Phụ lục Đôn đốc"}
      </button>
      <button type="button" class="btn" id="btn-download-pdf" onclick="downloadDirectPDF()">
        Tải file PDF (.pdf)
      </button>
      <button type="button" class="btn btn-primary" onclick="window.print()">
        In / Lưu PDF chuẩn Vector
      </button>
    </div>
  </div>

  <div id="printable-content" class="sheet">
    <!-- MASTHEAD -->
    <div class="masthead">
      <div class="brand-box">
        ${logoBase64 ? `<img src="${logoBase64}" alt="Sky-Line" />` : ""}
        <div>
          <div class="org-name">HỆ THỐNG GIÁO DỤC SKY-LINE · BAN KHẢO THÍ & ĐẢM BẢO CHẤT LƯỢNG</div>
          <div class="doc-title">BÁO CÁO GIÁM SÁT CÔNG TÁC CỐ VẤN HỌC TẬP ĐỊNH KỲ</div>
          <div class="doc-subtitle">Tổng hợp thực hiện 3 trụ cột: GVCN/Cố vấn · Học sinh · Phụ huynh đồng hành</div>
        </div>
      </div>
      <div class="meta-box tabular">
        <div><strong>Năm học:</strong> ${esc(report.meta.academicYearName)}</div>
        <div><strong>Kỳ báo cáo:</strong> ${esc(report.meta.periodLabel)}</div>
        <div><strong>Phạm vi:</strong> ${esc(report.meta.campusLabel)} (${esc(deployedGradesLabel)})</div>
        <div><strong>Ngày xuất:</strong> ${esc(generatedDateStr)}</div>
      </div>
    </div>

    <!-- 6 EXECUTIVE KPI CARDS -->
    <div class="kpi-grid tabular avoid-break">
      <div class="kpi-card">
        <div class="kpi-label">Quy mô triển khai</div>
        <div class="kpi-value">${kpi.totalClassesInDeployedGrades} lớp</div>
        <div class="kpi-sub">${kpi.totalStudents} HS (${esc(deployedGradesLabel)})<br/>Đạt chuẩn: ${kpi.completedClassesCount} · Đang chạy: ${kpi.activeClassesCount}</div>
      </div>
      <div class="kpi-card teal">
        <div class="kpi-label">Kế hoạch mục tiêu</div>
        <div class="kpi-value" style="color:${rateColor(kpi.goalsSubmittedRate)}">${fmtRate(kpi.goalsSubmittedRate)}</div>
        <div class="kpi-sub">Đã lập: <strong>${kpi.goalsSubmittedCount}</strong> HS<br/>Chưa lập: <strong style="color:#E11D48">${kpi.goalsUnsubmittedCount}</strong> HS</div>
      </div>
      <div class="kpi-card teal">
        <div class="kpi-label">Cố vấn 1:1 & Phản hồi</div>
        <div class="kpi-value">${kpi.consultedStudentsCount} HS <span style="font-size:11px;color:#00736E">(${fmtRate(kpi.consultedStudentsRate)})</span></div>
        <div class="kpi-sub">${kpi.consultationSessionsCount} lượt (${kpi.avgSessionsPerStudent} lượt/HS)<br/>Phản hồi: ${kpi.feedbackTotalCount} (chờ: ${kpi.feedbackPendingCount})</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Cố vấn Hướng nghiệp</div>
        <div class="kpi-value">${kpi.hollandCompletedCount} HS <span style="font-size:11px;color:#0284C7">(${fmtRate(kpi.hollandCompletedRate)})</span></div>
        <div class="kpi-sub">Đã khảo sát Holland<br/>Chuyên sâu: <strong>${kpi.careerIntensiveCompletedCount}</strong> / ${kpi.careerIntensiveAssignedCount} HS</div>
      </div>
      <div class="kpi-card emerald">
        <div class="kpi-label">Tiến bộ & Rubric</div>
        <div class="kpi-value" style="color:${rateColor(kpi.progressRateOnEvaluated)}">${fmtRate(kpi.progressRateOnEvaluated)}</div>
        <div class="kpi-sub">Đạt/Tiến bộ: ${kpi.achievedCount + kpi.makingProgressCount}/${kpi.progressEvaluatedCount} HS<br/>Rubric: ${kpi.rubricEvaluatedCount} HS (TB: ${kpi.avgRubricScore ?? "—"}/4)</div>
      </div>
      <div class="kpi-card amber">
        <div class="kpi-label">GVCN ĐG & PHHS Ký</div>
        <div class="kpi-value">${kpi.gvcnReviewedCount} <span style="font-size:11px;color:#64748B">/ ${kpi.parentSignedCount} ký</span></div>
        <div class="kpi-sub">GVCN đánh giá: ${fmtRate(kpi.gvcnReviewedRate)}<br/>PHHS đồng hành: <strong>${kpi.parentAccompaniedCount}</strong> (${fmtRate(kpi.parentAccompaniedRate)})</div>
      </div>
    </div>

    <!-- PHẦN I: 3 TRỤ CỘT GIÁM SÁT -->
    <div class="section-heading">
      <h2>I. Đánh giá thực hiện theo 3 trụ cột: GVCN – Học sinh – Phụ huynh</h2>
      <span>Cảnh báo 360°: Xanh ${kpi.warningGreenCount} · Vàng ${kpi.warningYellowCount} · Đỏ ${kpi.warningRedCount}</span>
    </div>
    <div class="pillar-grid avoid-break">
      ${[report.triPartyPillars.gvcn, report.triPartyPillars.student, report.triPartyPillars.parent]
        .map(
          p => `
        <div class="pillar-card">
          <div class="pillar-head">
            <div class="pillar-title">${esc(p.title)}</div>
            <div class="pillar-badge tabular">TB: ${fmtRate(p.overallScore)}</div>
          </div>
          ${p.metrics
            .map(
              m => `
            <div class="metric-row">
              <div class="metric-row-top tabular">
                <span>${esc(m.label)}</span>
                <strong>${m.value}/${m.total} (${fmtRate(m.rate)})</strong>
              </div>
              <div class="bar-bg">
                <div class="bar-fill" style="width:${Math.min(100, m.rate)}%;background:${rateColor(m.rate)};"></div>
              </div>
            </div>`
            )
            .join("")}
        </div>`
        )
        .join("")}
    </div>

    <!-- BIỂU ĐỒ TRỰC QUAN -->
    <div class="two-col avoid-break">
      <div class="panel">
        <div class="panel-title">So sánh tỷ lệ triển khai theo ${report.byGrade.length > 0 ? "Khối triển khai" : "Cơ sở"} (%)</div>
        ${renderGroupedBarSvg(report)}
      </div>
      <div class="panel">
        <div class="panel-title">Phân bố Hướng nghiệp Holland (RIASEC) & Tiến bộ Mục tiêu</div>
        ${renderRiasecBars(report)}
        <div style="border-top:1px solid #E2E8F0;margin-top:8px;padding-top:7px;display:grid;grid-template-columns:repeat(2,1fr);gap:5px;font-size:9px;" class="tabular">
          <div><span class="pill pill-green">Đạt mục tiêu</span> <strong>${kpi.achievedCount}</strong> HS</div>
          <div><span class="pill pill-green">Đang tiến bộ</span> <strong>${kpi.makingProgressCount}</strong> HS</div>
          <div><span class="pill pill-red">Chưa tiến bộ</span> <strong>${kpi.noProgressCount}</strong> HS</div>
          <div><span class="pill pill-slate">Chưa đủ dữ liệu</span> <strong>${kpi.insufficientDataCount}</strong> HS</div>
        </div>
      </div>
    </div>

    <!-- PHẦN II: TỔNG HỢP THEO CƠ SỞ & KHỐI -->
    <div class="section-heading">
      <h2>II. Tổng hợp tiến độ theo Cơ sở & Khối triển khai</h2>
      <span>Đơn vị tính: Lớp, Học sinh (HS), Lượt, %</span>
    </div>
    <table class="ledger">
      <thead>
        <tr>
          <th>Cơ sở / Khối</th>
          <th class="ctr sub">Số lớp</th>
          <th class="num sub">Sĩ số</th>
          <th class="num">Lập MT (HS / %)</th>
          <th class="num sub">Chưa lập</th>
          <th class="num">Cố vấn 1:1 (HS / Lượt)</th>
          <th class="num sub">Phản hồi</th>
          <th class="num">Holland / Chuyên sâu</th>
          <th class="num hi">Tiến bộ (%)</th>
          <th class="num hi">Rubric (HS / TB)</th>
          <th class="num sub">GVCN ĐG</th>
          <th class="num hi">PHHS Ký / Đồng hành</th>
        </tr>
      </thead>
      <tbody>
        ${report.byCampus
          .map(
            c => `
          <tr>
            <td><strong>${esc(c.subLabel || c.key)}</strong> — ${esc(c.label)}</td>
            <td class="ctr">${c.totalClasses}</td>
            <td class="num">${c.totalStudents}</td>
            <td class="num">${c.goalsSubmittedCount} (<span style="color:${rateColor(c.goalsSubmittedRate)};font-weight:600">${fmtRate(c.goalsSubmittedRate)}</span>)</td>
            <td class="num" style="color:${c.goalsUnsubmittedCount > 0 ? "#E11D48" : "#64748B"};font-weight:600">${c.goalsUnsubmittedCount}</td>
            <td class="num">${c.consultedStudentsCount} (${fmtRate(c.consultedStudentsRate)}) · <strong>${c.consultationSessionsCount}</strong></td>
            <td class="num">${c.feedbackTotalCount} ${c.feedbackPendingCount > 0 ? `<span style="color:#D97706">(${c.feedbackPendingCount} chờ)</span>` : ""}</td>
            <td class="num">${c.hollandCompletedCount} (${fmtRate(c.hollandCompletedRate)}) / <strong>${c.careerIntensiveCompletedCount}</strong></td>
            <td class="num" style="color:${rateColor(c.progressRate)};font-weight:700">${fmtRate(c.progressRate)}</td>
            <td class="num">${c.rubricEvaluatedCount} (${c.avgRubricScore ?? "—"})</td>
            <td class="num">${c.gvcnReviewedCount} (${fmtRate(c.gvcnReviewedRate)})</td>
            <td class="num">${c.parentSignedCount} / <strong>${c.parentAccompaniedCount}</strong> (${fmtRate(c.parentAccompaniedRate)})</td>
          </tr>`
          )
          .join("")}
        ${report.byGrade
          .map(
            g => `
          <tr>
            <td style="padding-left:14px;color:#334155;">↳ ${esc(g.label)}</td>
            <td class="ctr">${g.totalClasses}</td>
            <td class="num">${g.totalStudents}</td>
            <td class="num">${g.goalsSubmittedCount} (${fmtRate(g.goalsSubmittedRate)})</td>
            <td class="num" style="color:${g.goalsUnsubmittedCount > 0 ? "#E11D48" : "#64748B"}">${g.goalsUnsubmittedCount}</td>
            <td class="num">${g.consultedStudentsCount} (${fmtRate(g.consultedStudentsRate)}) · ${g.consultationSessionsCount}</td>
            <td class="num">${g.feedbackTotalCount}</td>
            <td class="num">${g.hollandCompletedCount} (${fmtRate(g.hollandCompletedRate)}) / ${g.careerIntensiveCompletedCount}</td>
            <td class="num" style="color:${rateColor(g.progressRate)};font-weight:600">${fmtRate(g.progressRate)}</td>
            <td class="num">${g.rubricEvaluatedCount} (${g.avgRubricScore ?? "—"})</td>
            <td class="num">${g.gvcnReviewedCount} (${fmtRate(g.gvcnReviewedRate)})</td>
            <td class="num">${g.parentSignedCount} / ${g.parentAccompaniedCount} (${fmtRate(g.parentAccompaniedRate)})</td>
          </tr>`
          )
          .join("")}
        <tr class="total-row">
          <td>TỔNG TOÀN PHẠM VI</td>
          <td class="ctr">${kpi.totalClassesInDeployedGrades}</td>
          <td class="num">${kpi.totalStudents}</td>
          <td class="num">${kpi.goalsSubmittedCount} (${fmtRate(kpi.goalsSubmittedRate)})</td>
          <td class="num">${kpi.goalsUnsubmittedCount}</td>
          <td class="num">${kpi.consultedStudentsCount} (${fmtRate(kpi.consultedStudentsRate)}) · ${kpi.consultationSessionsCount}</td>
          <td class="num">${kpi.feedbackTotalCount} (${kpi.feedbackPendingCount} chờ)</td>
          <td class="num">${kpi.hollandCompletedCount} (${fmtRate(kpi.hollandCompletedRate)}) / ${kpi.careerIntensiveCompletedCount}</td>
          <td class="num">${fmtRate(kpi.progressRateOnEvaluated)}</td>
          <td class="num">${kpi.rubricEvaluatedCount} (${kpi.avgRubricScore ?? "—"})</td>
          <td class="num">${kpi.gvcnReviewedCount} (${fmtRate(kpi.gvcnReviewedRate)})</td>
          <td class="num">${kpi.parentSignedCount} / ${kpi.parentAccompaniedCount} (${fmtRate(kpi.parentAccompaniedRate)})</td>
        </tr>
      </tbody>
    </table>

    <!-- PHẦN III: CHI TIẾT THEO LỚP -->
    <div class="section-heading page-break">
      <h2>III. Bảng giám sát chi tiết theo từng lớp triển khai (${report.byClass.length} lớp)</h2>
      <span>Sắp xếp theo Khối → Cơ sở → Lớp</span>
    </div>
    <table class="ledger">
      <thead>
        <tr>
          <th class="ctr">STT</th>
          <th>Cơ sở</th>
          <th>Lớp & Khối</th>
          <th class="sub">GVCN / Cố vấn</th>
          <th class="num sub">Sĩ số</th>
          <th class="num">Đã lập MT</th>
          <th class="num sub">Chưa lập</th>
          <th class="num">1:1 (HS / Lượt)</th>
          <th class="num sub">Phản hồi</th>
          <th class="num">Holland / Ch.sâu</th>
          <th class="num hi">Tiến bộ</th>
          <th class="num hi">Rubric</th>
          <th class="num sub">GVCN ĐG</th>
          <th class="num hi">PHHS Ký / Đ.hành</th>
        </tr>
      </thead>
      <tbody>
        ${report.byClass
          .map(
            (cls, idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td><strong>${esc(cls.campusCode)}</strong></td>
            <td><strong>${esc(cls.className)}</strong> <span style="color:#64748B;font-size:8.5px;">(${esc(cls.gradeLabel)})</span></td>
            <td>${esc(cls.homeroomTeacherName)}</td>
            <td class="num">${cls.totalStudents}</td>
            <td class="num">${cls.goalsSubmittedCount} (<span style="color:${rateColor(cls.goalsSubmittedRate)};font-weight:600">${fmtRate(cls.goalsSubmittedRate)}</span>)</td>
            <td class="num" style="color:${cls.goalsUnsubmittedCount > 0 ? "#E11D48" : "#64748B"};font-weight:600">${cls.goalsUnsubmittedCount}</td>
            <td class="num">${cls.consultedStudentsCount} (${fmtRate(cls.consultedStudentsRate)}) · <strong>${cls.consultationSessionsCount}</strong></td>
            <td class="num">${cls.feedbackTotalCount}${cls.feedbackPendingCount > 0 ? ` <span style="color:#D97706">(${cls.feedbackPendingCount})</span>` : ""}</td>
            <td class="num">${cls.hollandCompletedCount} / ${cls.careerIntensiveCompletedCount}</td>
            <td class="num" style="color:${rateColor(cls.progressRate)};font-weight:600">${fmtRate(cls.progressRate)}</td>
            <td class="num">${cls.rubricEvaluatedCount}${cls.avgRubricScore !== null ? ` (${cls.avgRubricScore})` : ""}</td>
            <td class="num">${cls.gvcnReviewedCount} (${fmtRate(cls.gvcnReviewedRate)})</td>
            <td class="num">${cls.parentSignedCount} / <strong>${cls.parentAccompaniedCount}</strong></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>

    <!-- NHẬN XÉT & KHUYẾN NGHỊ TỰ ĐỘNG -->
    <div class="section-heading avoid-break">
      <h2>IV. Tổng hợp nhận xét & Khuyến nghị hành động kỳ tới</h2>
      <span>Phân tích tự động từ dữ liệu thực tế</span>
    </div>
    <div class="insight-grid avoid-break">
      <div class="insight-box" style="border-top:3px solid #059669;">
        <h4>Điểm sáng nổi bật</h4>
        <ul>${report.autoInsights.highlights.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      </div>
      <div class="insight-box" style="border-top:3px solid #D97706;">
        <h4>Điểm nghẽn cần lưu ý</h4>
        <ul>${report.autoInsights.bottlenecks.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      </div>
      <div class="insight-box" style="border-top:3px solid #003B3A;">
        <h4>Đề xuất hành động</h4>
        <ul>${report.autoInsights.recommendations.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      </div>
    </div>

    ${
      includeAppendix && report.unsubmittedStudents.length > 0
        ? `
    <!-- PHỤ LỤC A: DS HS CHƯA LẬP MỤC TIÊU -->
    <div class="section-heading page-break">
      <h2>Phụ lục A. Danh sách học sinh chưa lập kế hoạch mục tiêu (${report.unsubmittedStudents.length} HS)</h2>
      <span>Đề nghị GVCN đôn đốc hoàn thiện</span>
    </div>
    <table class="ledger">
      <thead>
        <tr>
          <th class="ctr">STT</th>
          <th>Cơ sở</th>
          <th>Lớp</th>
          <th>Mã HS</th>
          <th>Họ và tên học sinh</th>
          <th class="sub">GVCN phụ trách</th>
          <th class="ctr sub">Cố vấn 1:1</th>
          <th class="ctr sub">Holland</th>
          <th class="hi">Ghi chú đôn đốc</th>
        </tr>
      </thead>
      <tbody>
        ${report.unsubmittedStudents
          .map(
            (st, idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td>${esc(st.campusCode)}</td>
            <td><strong>${esc(st.className)}</strong></td>
            <td>${esc(st.studentCode)}</td>
            <td><strong>${esc(st.studentName)}</strong></td>
            <td>${esc(st.homeroomTeacherName)}</td>
            <td class="ctr">${st.consultedSessions} lượt</td>
            <td class="ctr">${st.hollandCompleted ? "Đã làm" : "Chưa làm"}</td>
            <td><span class="pill pill-red">Chưa lập mục tiêu</span></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`
        : ""
    }

    ${
      includeAppendix && report.attentionStudents.length > 0
        ? `
    <!-- PHỤ LỤC B: DS HS CẦN ƯU TIÊN HỖ TRỢ -->
    <div class="section-heading avoid-break">
      <h2>Phụ lục B. Danh sách học sinh cần ưu tiên hỗ trợ / cảnh báo (${report.attentionStudents.length} HS)</h2>
      <span>Cảnh báo Đỏ, Chưa tiến bộ hoặc Phản hồi cần lưu ý</span>
    </div>
    <table class="ledger">
      <thead>
        <tr>
          <th class="ctr">STT</th>
          <th>Cơ sở</th>
          <th>Lớp</th>
          <th>Mã HS</th>
          <th>Họ và tên học sinh</th>
          <th class="sub">GVCN phụ trách</th>
          <th class="hi">Lý do cần theo dõi / hỗ trợ</th>
        </tr>
      </thead>
      <tbody>
        ${report.attentionStudents
          .slice(0, 120)
          .map(
            (st, idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td>${esc(st.campusCode)}</td>
            <td><strong>${esc(st.className)}</strong></td>
            <td>${esc(st.studentCode)}</td>
            <td><strong>${esc(st.studentName)}</strong></td>
            <td>${esc(st.homeroomTeacherName)}</td>
            <td>${esc(st.reasons.join("; "))}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`
        : ""
    }

    <!-- KHUNG KÝ DUYỆT 3 BÊN -->
    <table class="sign-table">
      <tr>
        <td>
          <div class="sign-role">NGƯỜI LẬP BÁO CÁO</div>
          <div class="sign-note">(Ký và ghi rõ họ tên)</div>
          <div class="sign-space"></div>
          <div class="sign-name">${esc(caller.actorName || "...................................................")}</div>
        </td>
        <td>
          <div class="sign-role">BAN KHẢO THÍ & ĐBCL / TỔ TRƯỞNG CVHT</div>
          <div class="sign-note">(Ký kiểm duyệt và ghi rõ họ tên)</div>
          <div class="sign-space"></div>
          <div class="sign-name">...................................................</div>
        </td>
        <td>
          <div class="sign-role">BAN GIÁM HIỆU / GIÁM ĐỐC CƠ SỞ</div>
          <div class="sign-note">(Ký duyệt và đóng dấu)</div>
          <div class="sign-space"></div>
          <div class="sign-name">...................................................</div>
        </td>
      </tr>
    </table>
  </div>

  <script>
    function switchOrientation(nextOri) {
      const url = new URL(window.location.href);
      url.searchParams.set("orientation", nextOri);
      url.searchParams.delete("autoPrint");
      url.searchParams.delete("download");
      window.location.href = url.toString();
    }
    function toggleAppendix() {
      const url = new URL(window.location.href);
      const curr = url.searchParams.get("includeAppendix") !== "false";
      url.searchParams.set("includeAppendix", curr ? "false" : "true");
      url.searchParams.delete("autoPrint");
      url.searchParams.delete("download");
      window.location.href = url.toString();
    }
    function downloadDirectPDF() {
      const btn = document.getElementById("btn-download-pdf");
      const element = document.getElementById("printable-content");
      if (!element) return;
      const origText = btn ? btn.textContent : "";
      if (btn) { btn.textContent = "Đang tạo PDF..."; btn.disabled = true; }
      const opt = {
        margin: [8, 8, 10, 8],
        filename: "${esc(documentFileName)}.pdf",
        image: { type: "jpeg", quality: 0.96 },
        html2canvas: { scale: 2, useCORS: true, logging: false },
        jsPDF: { unit: "mm", format: "a4", orientation: "${orientation}" },
        pagebreak: { mode: ["css", "legacy"], avoid: [".avoid-break", "tr", ".sign-table"] }
      };
      if (typeof html2pdf !== "undefined") {
        html2pdf().set(opt).from(element).save().then(() => {
          if (btn) { btn.textContent = origText; btn.disabled = false; }
        }).catch(() => {
          if (btn) { btn.textContent = origText; btn.disabled = false; }
          window.print();
        });
      } else {
        if (btn) { btn.textContent = origText; btn.disabled = false; }
        window.print();
      }
    }
    window.addEventListener("DOMContentLoaded", () => {
      ${directDownload ? `setTimeout(() => downloadDirectPDF(), 500);` : autoPrint ? `setTimeout(() => window.print(), 500);` : ""}
    });
  </script>
</body>
</html>`

    return new Response(html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, no-cache, must-revalidate"
      }
    })
  } catch (error: any) {
    console.error("GET /api/admin/advisory/export-periodic-pdf error:", error)
    return new Response(
      `<h3 style="font-family:sans-serif;padding:24px;color:#B91C1C;">Lỗi xuất báo cáo PDF: ${esc(error.message)}</h3>`,
      { status: 500, headers: { "Content-Type": "text/html; charset=utf-8" } }
    )
  }
}
