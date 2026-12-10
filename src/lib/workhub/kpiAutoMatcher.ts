import type { WorkHubKpiDefinitionRecord } from "./types"

/**
 * Ánh xạ Nhóm chuyên môn Ban KT&ĐBCL (TaskGroup) sang Vị trí KPI (positionKey)
 */
export function resolvePositionKeyForTaskGroup(
  groupId?: string | null,
  groupName?: string | null
): string | null {
  const idLow = String(groupId || "").toLowerCase().trim()
  const nameLow = String(groupName || "").toLowerCase().trim()

  if (idLow === "tg_kt_pt" || nameLow.includes("phổ thông")) return "NV_KT_PT"
  if (idLow === "tg_kt_th" || nameLow.includes("tổng hợp")) return "NV_KT_TH"
  if (idLow === "tg_kt_ta" || nameLow.includes("ta&ctqt") || nameLow.includes("ctqt") || nameLow.includes("tiếng anh")) {
    return "NV_KT_TA_CTQT"
  }
  if (idLow === "tg_dbcl" || nameLow.includes("đbcl giáo viên") || nameLow.includes("dbcl giáo viên")) {
    return "NV_DBCL_GV"
  }
  if (idLow === "tg_dbcl_hs" || nameLow.includes("đbcl học sinh") || nameLow.includes("dbcl học sinh")) {
    return "NV_DBCL_HS"
  }
  if (nameLow === "đbcl" || nameLow === "dbcl" || nameLow.includes("dạy học") || nameLow.includes("điều phối")) {
    return "TN_DBCL_DH"
  }
  return null
}

/**
 * Kiểm tra xem ghi chú RACI của KPI (vd: "RACI 6.1.1–6.1.2" hoặc "RACI 6.3.1–6.3.3, 6.3.5")
 * có bao phủ mã RACI trích xuất từ tiêu đề công việc (vd: "6.3.2") hay không.
 */
function raciNoteCoversCode(raciNote: string | null | undefined, code: string): boolean {
  if (!raciNote || !code) return false
  const text = raciNote.replace(/[–—]/g, "-")
  // 1. Khớp trực tiếp
  const escaped = code.replace(/\./g, "\\.")
  if (new RegExp(`(^|[^0-9.])${escaped}([^0-9.]|$)`).test(text)) return true

  // 2. Khớp khoảng vd: 6.3.1-6.3.3
  const rangeRegex = /(\d+\.\d+)\.(\d+)\s*-\s*(\d+\.\d+)\.(\d+)/g
  let m: RegExpExecArray | null
  while ((m = rangeRegex.exec(text)) !== null) {
    const prefixStart = m[1]
    const numStart = Number(m[2])
    const prefixEnd = m[3]
    const numEnd = Number(m[4])
    if (prefixStart === prefixEnd) {
      const codeMatch = code.match(/^(\d+\.\d+)\.(\d+)$/)
      if (codeMatch && codeMatch[1] === prefixStart) {
        const val = Number(codeMatch[2])
        if (val >= numStart && val <= numEnd) return true
      }
    }
  }
  return false
}

const KEYWORD_RULES: Array<{
  kpiCode: string
  patterns: RegExp[]
}> = [
  // NV KT Phổ thông
  {
    kpiCode: "KPI-KTPT-03",
    patterns: [/ma trận/i, /bộ đề/i, /thư viện câu hỏi/i, /ngân hàng đề/i, /thẩm định đề/i],
  },
  {
    kpiCode: "KPI-KTPT-04",
    patterns: [/lms/i, /moodle/i, /kiểm tra trực tuyến/i],
  },
  {
    kpiCode: "KPI-KTPT-06",
    patterns: [/phân tích kết quả/i, /báo cáo.*kiểm tra/i, /chất lượng kiểm tra/i, /giữa kỳ/i, /cuối kỳ/i],
  },
  {
    kpiCode: "KPI-KTPT-02",
    patterns: [/quy chế/i, /quy trình.*kiểm tra/i, /coi.*chấm/i, /nhập điểm/i],
  },
  {
    kpiCode: "KPI-KTPT-05",
    patterns: [/cập nhật.*điểm/i, /sổ điểm/i, /dữ liệu điểm/i],
  },
  {
    kpiCode: "KPI-KTPT-08",
    patterns: [/hướng dẫn.*gv/i, /hướng dẫn.*qlcm/i, /tập huấn/i],
  },
  {
    kpiCode: "KPI-KTPT-07",
    patterns: [/bàn giao.*kết quả/i, /bàn giao.*dữ liệu/i],
  },

  // NV KT Tổng hợp
  {
    kpiCode: "KPI-KTTH-01",
    patterns: [/hồ sơ khảo sát đầu vào/i, /mô tả chức năng khảo sát đầu vào/i, /tài khoản.*khảo sát/i, /thiết lập.*khảo sát/i],
  },
  {
    kpiCode: "KPI-KTTH-02",
    patterns: [/quy trình khảo sát đầu vào/i, /quy chế.*khảo sát/i, /buổi khảo sát định hướng/i, /triển khai khảo sát/i],
  },
  {
    kpiCode: "KPI-KTTH-03",
    patterns: [/hồ sơ định hướng/i, /phiếu định hướng/i, /trình.*định hướng/i],
  },
  {
    kpiCode: "KPI-KTTH-04",
    patterns: [/dashboard khảo sát/i, /báo cáo.*khảo sát đầu vào/i],
  },
  {
    kpiCode: "KPI-KTTH-05",
    patterns: [/song ngữ/i],
  },
  {
    kpiCode: "KPI-KTTH-06",
    patterns: [/lms/i, /moodle/i, /ca kiểm tra/i],
  },
  {
    kpiCode: "KPI-KTTH-08",
    patterns: [/thành tích/i, /tin học trẻ/i, /cập nhật.*ssm/i],
  },
  {
    kpiCode: "KPI-KTTH-07",
    patterns: [/enjoy ai/i, /kỳ thi/i, /ket\/pet/i, /cambridge/i, /chứng chỉ/i, /lưu trữ bài kiểm tra/i, /thư viện câu hỏi/i],
  },

  // NV KT TA & CTQT
  {
    kpiCode: "KPI-KTTA-04",
    patterns: [/nhập kết quả chứng chỉ/i, /chuẩn đầu ra/i, /ip1\.1/i, /ket\/pet/i, /cambridge/i, /ielts/i],
  },
  {
    kpiCode: "KPI-KTTA-05",
    patterns: [/trao bằng/i, /trao chứng chỉ/i],
  },
  {
    kpiCode: "KPI-KTTA-06",
    patterns: [/exam officer/i, /workshop/i, /webinar/i, /tham gia đào tạo/i],
  },
  {
    kpiCode: "KPI-KTTA-08",
    patterns: [/tài khoản/i, /platform/i, /nền tảng/i],
  },
  {
    kpiCode: "KPI-KTTA-07",
    patterns: [/kiểm định/i, /biểu phí/i, /hợp đồng/i, /hồ sơ.*ctqt/i, /bảo mật thông tin/i],
  },
  {
    kpiCode: "KPI-KTTA-02",
    patterns: [/giám sát.*kỳ thi/i, /điều phối kỳ thi/i, /bảo mật.*đề thi/i],
  },
  {
    kpiCode: "KPI-KTTA-01",
    patterns: [/ban hành văn bản/i, /kế hoạch.*tổ chức kỳ thi/i],
  },

  // NV ĐBCL Giáo viên
  {
    kpiCode: "KPI-DBGV-01",
    patterns: [/dự giờ/i],
  },
  {
    kpiCode: "KPI-DBGV-02",
    patterns: [/phân tích.*đánh giá năng lực/i, /phân tích đgnl/i],
  },
  {
    kpiCode: "KPI-DBGV-03",
    patterns: [/báo cáo chất lượng/i, /đánh giá năng lực mầm non/i, /hệ thống phân tích/i],
  },
  {
    kpiCode: "KPI-DBGV-04",
    patterns: [/thành tích giáo viên/i],
  },
  {
    kpiCode: "KPI-DBGV-05",
    patterns: [/đối sánh tiến bộ/i],
  },
  {
    kpiCode: "KPI-DBGV-06",
    patterns: [/nps/i],
  },
  {
    kpiCode: "KPI-DBGV-07",
    patterns: [/hồ sơ giáo viên/i, /phân công.*môn học/i, /quản lý tkb/i],
  },
  {
    kpiCode: "KPI-DBGV-08",
    patterns: [/lỗi dữ liệu/i],
  },

  // NV ĐBCL Học sinh
  {
    kpiCode: "KPI-DBHS-07",
    patterns: [/thư chúc mừng/i, /gửi.*phụ huynh/i, /báo cáo kết quả học tập/i],
  },
  {
    kpiCode: "KPI-DBHS-04",
    patterns: [/mầm non/i, /đgnl mầm non/i],
  },
  {
    kpiCode: "KPI-DBHS-02",
    patterns: [/trải nghiệm/i, /hướng nghiệp/i, /clb/i],
  },
  {
    kpiCode: "KPI-DBHS-05",
    patterns: [/phẩm chất/i, /khảo sát hài lòng/i],
  },
  {
    kpiCode: "KPI-DBHS-06",
    patterns: [/cố vấn học tập/i],
  },
  {
    kpiCode: "KPI-DBHS-08",
    patterns: [/cam kết đầu vào/i],
  },
  {
    kpiCode: "KPI-DBHS-03",
    patterns: [/môn đặc thù/i],
  },
]

const GROUP_FALLBACK_KPI_CODE: Record<string, string> = {
  NV_KT_PT: "KPI-KTPT-01",
  NV_KT_TH: "KPI-KTTH-01",
  NV_KT_TA_CTQT: "KPI-KTTA-03",
  NV_DBCL_GV: "KPI-DBGV-03",
  NV_DBCL_HS: "KPI-DBHS-01",
  TN_DBCL_DH: "KPI-TNDH-01",
}

/**
 * Tự động tìm chỉ số KPI phù hợp nhất cho một đầu việc dựa trên:
 * 1) Mã RACI trong tiêu đề (vd: [6.1.3])
 * 2) Từ khóa nghiệp vụ trong phạm vi KPI của nhóm/vị trí đó
 * 3) KPI mặc định đại diện cho nhóm chuyên môn
 */
export function matchBestKpiForTask(
  task: {
    title: string
    category?: string | null
    taskGroupId?: string | null
    taskGroupName?: string | null
  },
  definitions: WorkHubKpiDefinitionRecord[]
): WorkHubKpiDefinitionRecord | null {
  const activeDefs = definitions.filter((d) => d.isActive)
  if (activeDefs.length === 0) return null

  const positionKey = resolvePositionKeyForTaskGroup(task.taskGroupId, task.taskGroupName)
  const scopedDefs = positionKey
    ? activeDefs.filter((d) => d.positionKey === positionKey)
    : activeDefs
  const candidates = scopedDefs.length > 0 ? scopedDefs : activeDefs

  const fullText = `${task.title || ""} ${task.category || ""}`.trim()

  // Bước 1: Khớp mã RACI chính xác trong tiêu đề, vd: [6.1.3] hoặc [4.2.2]
  const raciMatch = fullText.match(/\[?(\d+\.\d+(?:\.\d+)?)\]?/)
  if (raciMatch) {
    const code = raciMatch[1]
    const byRaci =
      candidates.find((d) => raciNoteCoversCode(d.raciNote, code)) ||
      activeDefs.find((d) => raciNoteCoversCode(d.raciNote, code))
    if (byRaci) return byRaci
  }

  // Bước 2: Khớp từ khóa nghiệp vụ trong phạm vi KPI của nhóm
  for (const rule of KEYWORD_RULES) {
    const def = candidates.find((d) => d.kpiCode === rule.kpiCode)
    if (!def) continue
    if (rule.patterns.some((re) => re.test(fullText))) {
      return def
    }
  }

  // Bước 3: Fallback về KPI vận hành chính của nhóm
  if (positionKey) {
    const fallbackCode = GROUP_FALLBACK_KPI_CODE[positionKey]
    const fb = candidates.find((d) => d.kpiCode === fallbackCode) || candidates[0]
    if (fb) return fb
  }

  return null
}
