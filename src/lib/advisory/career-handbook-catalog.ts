import { RIASEC_PROFILES, type RiasecCode } from "@/lib/advisory/holland-skl-psych"

export const HOLLAND_COUNSELING_NOTE =
  "Kết quả phản ánh nhóm sở thích nghề nghiệp của học sinh tại thời điểm khảo sát."

export interface CareerOccupationItem {
  id: string
  indexNumber?: number
  name: string
  englishName?: string
  hollandCode: string
  iscoCode?: string
  groupCode: string
  groupName: string
  riasecPrimary: RiasecCode
  essentialCompetencies?: string[]
  additionalCompetencies?: string[]
  minEducation?: string
  description: string
  mainTasks?: string[]
  trainingPath?: string[]
  vietnamUniversities?: string[]
  pdfSourcePage?: number | null
  pdfUrl?: string | null
}

export interface CareerIndustryGroup {
  code: string
  name: string
  englishName?: string
  occupations: CareerOccupationItem[]
}

export interface RiasecHandbookGroup {
  code: RiasecCode
  shortCodeVi: string
  nameVi: string
  sectorName: string
  wheelColor: string
  wheelOuterColor: string
  description: string
  recommendedSubjects: string[]
  subjectCombinations: string[]
  industryGroups: CareerIndustryGroup[]
}

export interface RiasecDimensionRankItem {
  code: RiasecCode
  nameVi: string
  shortCodeVi: string
  score: number
  maxScore: number
  percentage: number
  rank: number
  isTied: boolean
  tiedCodes: RiasecCode[]
  isHighlighted: boolean
}

export interface ComputedHollandAnalysis {
  ranked: RiasecDimensionRankItem[]
  topGroups: RiasecDimensionRankItem[]
  displayCode: string | null
  hasSavedCode: boolean
  hasTieInTop3: boolean
  tieSummaryText: string | null
  statusLabel: "COMPLETE" | "NO_CODE_FALLBACK" | "NO_RESULT"
}

export const RIASEC_WHEEL_ORDER: RiasecCode[] = ["R", "I", "A", "S", "E", "C"]

const DIMENSION_LABELS_VI: Record<RiasecCode, { nameVi: string; shortCodeVi: string; sectorName: string; wheelColor: string; wheelOuterColor: string }> = {
  R: {
    nameVi: "Kỹ thuật",
    shortCodeVi: "KT (R)",
    sectorName: "(Thuộc) Kỹ thuật",
    wheelColor: "#CBD5E1",
    wheelOuterColor: "#64748B"
  },
  I: {
    nameVi: "Nghiên cứu",
    shortCodeVi: "NC (I)",
    sectorName: "Khoa học & Công nghệ",
    wheelColor: "#7DD3FC",
    wheelOuterColor: "#0284C7"
  },
  A: {
    nameVi: "Nghệ thuật",
    shortCodeVi: "NT (A)",
    sectorName: "Nghệ thuật",
    wheelColor: "#FCD34D",
    wheelOuterColor: "#F59E0B"
  },
  S: {
    nameVi: "Xã hội",
    shortCodeVi: "XH (S)",
    sectorName: "Dịch vụ Xã hội",
    wheelColor: "#6EE7B7",
    wheelOuterColor: "#10B981"
  },
  E: {
    nameVi: "Quản lý",
    shortCodeVi: "QL (E)",
    sectorName: "Quản trị & Bán hàng",
    wheelColor: "#FCA5A5",
    wheelOuterColor: "#EF4444"
  },
  C: {
    nameVi: "Nghiệp vụ",
    shortCodeVi: "NV (C)",
    sectorName: "Vận hành kinh doanh",
    wheelColor: "#C4B5FD",
    wheelOuterColor: "#8B5CF6"
  }
}

export function computeRiasecRankingAndTies(
  scores?: Partial<Record<RiasecCode, number>> | null,
  savedHollandCode?: string | null,
  maxScore = 18
): ComputedHollandAnalysis {
  const safeScores: Record<RiasecCode, number> = {
    R: Number(scores?.R ?? 0),
    I: Number(scores?.I ?? 0),
    A: Number(scores?.A ?? 0),
    S: Number(scores?.S ?? 0),
    E: Number(scores?.E ?? 0),
    C: Number(scores?.C ?? 0)
  }

  const totalSum = Object.values(safeScores).reduce((a, b) => a + b, 0)
  const cleanSavedCode = (savedHollandCode || "").trim()

  if (!scores && !cleanSavedCode) {
    return {
      ranked: [],
      topGroups: [],
      displayCode: null,
      hasSavedCode: false,
      hasTieInTop3: false,
      tieSummaryText: null,
      statusLabel: "NO_RESULT"
    }
  }

  // Sort descending by score, keeping canonical RIASEC order for deterministic display
  const sortedCodes = [...RIASEC_WHEEL_ORDER].sort((a, b) => {
    const diff = safeScores[b] - safeScores[a]
    if (diff !== 0) return diff
    return RIASEC_WHEEL_ORDER.indexOf(a) - RIASEC_WHEEL_ORDER.indexOf(b)
  })

  // Competition ranking (1, 1, 1, 4...)
  const rankMap = new Map<RiasecCode, number>()
  sortedCodes.forEach((code, idx) => {
    if (idx === 0) {
      rankMap.set(code, 1)
    } else {
      const prevCode = sortedCodes[idx - 1]
      rankMap.set(code, safeScores[code] === safeScores[prevCode] ? rankMap.get(prevCode)! : idx + 1)
    }
  })

  const ranked: RiasecDimensionRankItem[] = sortedCodes.map(code => {
    const sc = safeScores[code]
    const tiedCodes = sortedCodes.filter(c => safeScores[c] === sc)
    const rank = rankMap.get(code) || 1
    return {
      code,
      nameVi: DIMENSION_LABELS_VI[code].nameVi,
      shortCodeVi: DIMENSION_LABELS_VI[code].shortCodeVi,
      score: sc,
      maxScore,
      percentage: maxScore > 0 ? Math.round((sc / maxScore) * 100) : 0,
      rank,
      isTied: tiedCodes.length > 1,
      tiedCodes,
      isHighlighted: totalSum > 0 && rank <= 3
    }
  })

  const topGroups = ranked.filter(r => r.isHighlighted)

  // Check ties affecting top 3
  const tieGroupsInTop = new Map<number, RiasecDimensionRankItem[]>()
  for (const item of topGroups) {
    if (item.isTied && item.score > 0) {
      const list = tieGroupsInTop.get(item.rank) || []
      list.push(item)
      tieGroupsInTop.set(item.rank, list)
    }
  }

  let tieSummaryText: string | null = null
  if (tieGroupsInTop.size > 0) {
    const parts: string[] = []
    tieGroupsInTop.forEach((items, rank) => {
      const codesStr = items.map(i => i.code).join(", ")
      parts.push(`Đồng hạng #${rank}: ${codesStr} (${items[0].score}/${maxScore} — ${items[0].percentage}%)`)
    })
    tieSummaryText = parts.join(" · ")
  }

  const derivedCode =
    totalSum > 0
      ? sortedCodes.slice(0, 3).join("")
      : null

  return {
    ranked,
    topGroups,
    displayCode: cleanSavedCode || derivedCode,
    hasSavedCode: Boolean(cleanSavedCode),
    hasTieInTop3: tieGroupsInTop.size > 0,
    tieSummaryText,
    statusLabel: cleanSavedCode
      ? "COMPLETE"
      : derivedCode
      ? "NO_CODE_FALLBACK"
      : "NO_RESULT"
  }
}

/**
 * Danh mục Cẩm nang Nghề nghiệp theo 6 nhóm RIASEC.
 * Cấu trúc sẵn sàng nạp bộ 199 nghề chuẩn ILO + PDF gốc từ cổng EPI khi được bổ sung.
 */
export const RIASEC_HANDBOOK_GROUPS: Record<RiasecCode, RiasecHandbookGroup> = {
  R: {
    code: "R",
    ...DIMENSION_LABELS_VI.R,
    description:
      "Tập trung vào vận hành phương tiện, kỹ thuật cơ khí – điện – tự động hóa, xây dựng, nông-lâm nghiệp và chế tạo ứng dụng thực tiễn.",
    recommendedSubjects: RIASEC_PROFILES.R.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.R.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "R1",
        name: "Kỹ thuật Cơ khí, Điện & Tự động hóa",
        englishName: "Mechanical, Electrical & Automation Engineering",
        occupations: [
          {
            id: "r-mechatronics",
            name: "Kỹ sư Cơ điện tử & Tự động hóa",
            englishName: "Mechatronics & Automation Engineer",
            hollandCode: "R • I • C",
            groupCode: "R1",
            groupName: "Kỹ thuật Cơ khí, Điện & Tự động hóa",
            riasecPrimary: "R",
            essentialCompetencies: ["Tư duy kỹ thuật – không gian", "Thao tác thiết bị & lập trình điều khiển"],
            additionalCompetencies: ["Phân tích logic", "Làm việc nhóm dự án"],
            minEducation: "Đại học / Cao đẳng chuyên ngành Kỹ thuật",
            description:
              "Thiết kế, lắp đặt, lập trình và bảo trì các hệ thống cơ khí tự động, dây chuyền sản xuất thông minh và robot công nghiệp.",
            mainTasks: [
              "Thiết kế bản vẽ cơ khí và sơ đồ mạch điều khiển tự động.",
              "Lập trình PLC, cảm biến và kiểm thử vận hành thiết bị thực tế.",
              "Phân tích sự cố kỹ thuật và tối ưu hiệu suất hệ thống."
            ],
            trainingPath: [
              "Chọn tổ hợp môn A00 / A01 ở bậc THPT, tham gia CLB STEM – Robotics.",
              "Theo học bậc Đại học ngành Kỹ thuật Cơ điện tử / Kỹ thuật Điều khiển & Tự động hóa."
            ],
            vietnamUniversities: ["ĐH Bách khoa – ĐH Đà Nẵng", "ĐH Bách khoa Hà Nội", "ĐH Bách khoa TP.HCM"]
          },
          {
            id: "r-architecture-civil",
            name: "Kỹ sư Xây dựng công trình",
            englishName: "Civil Engineer",
            hollandCode: "R • I • E",
            groupCode: "R1",
            groupName: "Kỹ thuật Cơ khí, Điện & Tự động hóa",
            riasecPrimary: "R",
            essentialCompetencies: ["Tư duy hình học – kết cấu", "Tính toán kỹ thuật chính xác"],
            additionalCompetencies: ["Quản lý tiến độ công trình", "Đọc hiểu bản vẽ CAD/BIM"],
            minEducation: "Đại học chuyên ngành Xây dựng",
            description:
              "Khảo sát, thiết kế kết cấu, tổ chức thi công và giám sát chất lượng các công trình dân dụng, giao thông và hạ tầng.",
            mainTasks: [
              "Tính toán kết cấu, lập dự toán vật liệu và biện pháp thi công.",
              "Giám sát chất lượng, an toàn lao động và tiến độ tại công trường.",
              "Phối hợp với kiến trúc sư và chủ đầu tư để nghiệm thu công trình."
            ],
            trainingPath: [
              "Tập trung Toán, Vật lí và Tin học ứng dụng.",
              "Theo học ngành Kỹ thuật Xây dựng / Quản lý Xây dựng tại các trường kỹ thuật."
            ],
            vietnamUniversities: ["ĐH Bách khoa – ĐH Đà Nẵng", "ĐH Xây dựng Hà Nội", "ĐH Kiến trúc Đà Nẵng"]
          }
        ]
      },
      {
        code: "R2",
        name: "Vận hành, Hàng không & Nông nghiệp công nghệ cao",
        englishName: "Operations, Aviation & High-Tech Agriculture",
        occupations: [
          {
            id: "r-pilot",
            name: "Phi công & Kỹ thuật Hàng không",
            englishName: "Commercial Pilot / Aviation Technician",
            hollandCode: "R • I • E",
            groupCode: "R2",
            groupName: "Vận hành, Hàng không & Nông nghiệp công nghệ cao",
            riasecPrimary: "R",
            essentialCompetencies: ["Phản xạ nhanh & bình tĩnh", "Kỷ luật quy trình an toàn cao"],
            additionalCompetencies: ["Tiếng Anh hàng không (ICAO)", "Thể lực & thị lực đạt chuẩn"],
            minEducation: "Tốt nghiệp THPT & Đào tạo chuyên ngành Hàng không",
            description:
              "Điều khiển tàu bay thương mại hoặc kiểm tra, bảo dưỡng hệ thống động cơ và thiết bị điện tử hàng không theo chuẩn an toàn quốc tế.",
            mainTasks: [
              "Kiểm tra kỹ thuật trước chuyến bay và tuân thủ quy trình điều hành bay.",
              "Phối hợp với kiểm soát không lưu và tổ bay xử lý tình huống thời tiết/kỹ thuật."
            ],
            trainingPath: [
              "Rèn luyện thể lực, Toán – Vật lí và chứng chỉ tiếng Anh tốt ở THPT.",
              "Theo học Học viện Hàng không hoặc các trường đào tạo phi công được Cục Hàng không cấp phép."
            ],
            vietnamUniversities: ["Học viện Hàng không Việt Nam", "ĐH Bách khoa TP.HCM (Kỹ thuật Hàng không)"]
          }
        ]
      }
    ]
  },
  I: {
    code: "I",
    ...DIMENSION_LABELS_VI.I,
    description:
      "Tập trung vào nghiên cứu khoa học, phân tích dữ liệu, công nghệ thông tin – AI, y sinh và giải quyết các bài toán phức tạp dựa trên bằng chứng.",
    recommendedSubjects: RIASEC_PROFILES.I.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.I.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "I1",
        name: "Khoa học Dữ liệu, AI & Công nghệ Phần mềm",
        englishName: "Data Science, AI & Software Engineering",
        occupations: [
          {
            id: "i-data-ai",
            name: "Kỹ sư Trí tuệ nhân tạo & Khoa học dữ liệu",
            englishName: "AI & Data Scientist",
            hollandCode: "I • R • C",
            groupCode: "I1",
            groupName: "Khoa học Dữ liệu, AI & Công nghệ Phần mềm",
            riasecPrimary: "I",
            essentialCompetencies: ["Tư duy toán học & thống kê", "Lập trình & tư duy thuật toán"],
            additionalCompetencies: ["Tự học tài liệu tiếng Anh", "Tư duy phản biện"],
            minEducation: "Đại học ngành Khoa học máy tính / Khoa học dữ liệu / AI",
            description:
              "Xây dựng mô hình học máy, khai phá dữ liệu lớn và phát triển các ứng dụng trí tuệ nhân tạo giải quyết bài toán thực tiễn.",
            mainTasks: [
              "Thu thập, làm sạch và phân tích dữ liệu để phát hiện quy luật.",
              "Huấn luyện, đánh giá và triển khai các mô hình AI / Machine Learning.",
              "Nghiên cứu công nghệ mới và tối ưu hóa độ chính xác hệ thống."
            ],
            trainingPath: [
              "Phát triển nền tảng Toán học, Tin học và Tiếng Anh ở bậc THPT.",
              "Theo học ngành Trí tuệ nhân tạo / Khoa học Dữ liệu / Khoa học Máy tính."
            ],
            vietnamUniversities: ["ĐH Bách khoa – ĐH Đà Nẵng", "ĐH CNTT & TT Việt – Hàn (VKU)", "ĐH FPT", "ĐH Công nghệ – ĐHQGHN"]
          }
        ]
      },
      {
        code: "I2",
        name: "Y học, Dược học & Công nghệ Sinh học",
        englishName: "Medicine, Pharmacy & Biotechnology",
        occupations: [
          {
            id: "i-doctor",
            name: "Bác sĩ Y khoa & Chuyên gia Y sinh",
            englishName: "Medical Doctor / Biomedical Specialist",
            hollandCode: "I • S • R",
            groupCode: "I2",
            groupName: "Y học, Dược học & Công nghệ Sinh học",
            riasecPrimary: "I",
            essentialCompetencies: ["Tư duy khoa học tự nhiên (Sinh – Hóa)", "Cẩn trọng & thấu cảm"],
            additionalCompetencies: ["Chịu áp lực cao", "Học tập suốt đời"],
            minEducation: "Đại học Y khoa (6 năm) & Thực hành chứng chỉ hành nghề",
            description:
              "Khám, chẩn đoán, điều trị bệnh, tư vấn phòng bệnh và nghiên cứu ứng dụng các tiến bộ y học hiện đại.",
            mainTasks: [
              "Thăm khám lâm sàng, chỉ định xét nghiệm và xây dựng phác đồ điều trị.",
              "Theo dõi diễn tiến sức khỏe và tư vấn chăm sóc cho bệnh nhân cùng gia đình."
            ],
            trainingPath: [
              "Tập trung tổ hợp B00 (Toán, Hóa, Sinh) ở THPT.",
              "Theo học ngành Y khoa (6 năm), thực hành bệnh viện và đào tạo chuyên khoa sau đại học."
            ],
            vietnamUniversities: ["Khoa Y – Dược ĐH Đà Nẵng", "ĐH Y Dược Huế", "ĐH Y Hà Nội", "ĐH Y Dược TP.HCM"]
          }
        ]
      }
    ]
  },
  A: {
    code: "A",
    ...DIMENSION_LABELS_VI.A,
    description:
      "Tập trung vào sáng tạo nội dung, thiết kế mỹ thuật – đồ họa – UI/UX, kiến trúc, truyền thông đa phương tiện, âm nhạc và biểu đạt thẩm mỹ.",
    recommendedSubjects: RIASEC_PROFILES.A.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.A.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "A1",
        name: "Thiết kế Đồ họa, UI/UX & Truyền thông Đa phương tiện",
        englishName: "Graphic Design, UI/UX & Multimedia",
        occupations: [
          {
            id: "a-ux-design",
            name: "Chuyên viên Thiết kế Đồ họa & UI/UX",
            englishName: "Graphic & UI/UX Designer",
            hollandCode: "A • I • E",
            groupCode: "A1",
            groupName: "Thiết kế Đồ họa, UI/UX & Truyền thông Đa phương tiện",
            riasecPrimary: "A",
            essentialCompetencies: ["Cảm thụ thẩm mỹ & bố cục màu sắc", "Tư duy sáng tạo trực quan"],
            additionalCompetencies: ["Nghiên cứu trải nghiệm người dùng", "Sử dụng công cụ thiết kế số"],
            minEducation: "Đại học / Cao đẳng Thiết kế Mỹ thuật số / Đa phương tiện",
            description:
              "Sáng tạo nhận diện thương hiệu, giao diện ứng dụng/website và các sản phẩm thị giác giúp truyền tải thông điệp trực quan, cuốn hút.",
            mainTasks: [
              "Nghiên cứu nhu cầu người dùng, phác thảo ý tưởng và thiết kế giao diện/ấn phẩm.",
              "Phối hợp với đội ngũ kỹ thuật và truyền thông để hoàn thiện sản phẩm."
            ],
            trainingPath: [
              "Xây dựng Portfolio cá nhân từ các dự án thiết kế/truyền thông ở trường THPT.",
              "Theo học ngành Thiết kế Đồ họa / Truyền thông Đa phương tiện / Thiết kế Mỹ thuật số."
            ],
            vietnamUniversities: ["ĐH Kiến trúc Đà Nẵng", "ĐH FPT", "ĐH Kiến trúc TP.HCM", "ĐH Mỹ thuật Công nghiệp"]
          }
        ]
      },
      {
        code: "A2",
        name: "Kiến trúc, Nội thất & Sáng tạo Nội dung",
        englishName: "Architecture, Interior & Content Creation",
        occupations: [
          {
            id: "a-architect",
            name: "Kiến trúc sư Công trình & Nội thất",
            englishName: "Architect & Interior Designer",
            hollandCode: "A • R • I",
            groupCode: "A2",
            groupName: "Kiến trúc, Nội thất & Sáng tạo Nội dung",
            riasecPrimary: "A",
            essentialCompetencies: ["Tư duy không gian 3D & mỹ thuật", "Kết hợp nghệ thuật với kỹ thuật"],
            additionalCompetencies: ["Kỹ năng vẽ tay & phần mềm 3D", "Thuyết trình ý tưởng"],
            minEducation: "Đại học chuyên ngành Kiến trúc (5 năm)",
            description:
              "Thiết kế không gian sống, công trình văn hóa – giáo dục – đô thị hài hòa giữa công năng sử dụng, tính bền vững và giá trị thẩm mỹ.",
            mainTasks: [
              "Lên phương án ý tưởng kiến trúc, bản vẽ mặt bằng và phối cảnh 3D.",
              "Giám sát tác giả trong quá trình thi công để bảo đảm đúng thiết kế."
            ],
            trainingPath: [
              "Luyện vẽ mỹ thuật (khối V00 / H00) kết hợp nền tảng Toán – Vật lí.",
              "Theo học ngành Kiến trúc hoặc Thiết kế Nội thất bậc Đại học."
            ],
            vietnamUniversities: ["ĐH Bách khoa – ĐH Đà Nẵng", "ĐH Kiến trúc Đà Nẵng", "ĐH Kiến trúc Hà Nội"]
          }
        ]
      }
    ]
  },
  S: {
    code: "S",
    ...DIMENSION_LABELS_VI.S,
    description:
      "Tập trung vào giáo dục – đào tạo, tham vấn tâm lý, công tác xã hội, chăm sóc sức khỏe, ngôn ngữ và các dịch vụ đồng hành phát triển con người.",
    recommendedSubjects: RIASEC_PROFILES.S.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.S.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "S1",
        name: "Giáo dục, Tham vấn Tâm lý & Phát triển Con người",
        englishName: "Education, Counseling Psychology & Human Development",
        occupations: [
          {
            id: "s-psychologist",
            name: "Chuyên viên Tâm lý học đường & Hướng nghiệp",
            englishName: "School Psychologist & Career Counselor",
            hollandCode: "S • I • A",
            groupCode: "S1",
            groupName: "Giáo dục, Tham vấn Tâm lý & Phát triển Con người",
            riasecPrimary: "S",
            essentialCompetencies: ["Lắng nghe sâu & thấu cảm", "Đạo đức nghề nghiệp & bảo mật"],
            additionalCompetencies: ["Phân tích trắc nghiệm tâm lý", "Kỹ năng giao tiếp sư phạm"],
            minEducation: "Đại học / Thạc sĩ Tâm lý học / Tâm lý Giáo dục",
            description:
              "Đồng hành, tham vấn tâm lý, hỗ trợ quản trị cảm xúc và định hướng nghề nghiệp cho học sinh, phối hợp cùng giáo viên và gia đình.",
            mainTasks: [
              "Thực hiện tham vấn cá nhân/nhóm và triển khai các bộ công cụ đánh giá hướng nghiệp.",
              "Tổ chức chuyên đề kỹ năng sống, phòng ngừa áp lực học đường và kết nối gia đình – nhà trường."
            ],
            trainingPath: [
              "Phát triển kỹ năng giao tiếp, Ngữ văn, Tiếng Anh và tham gia hoạt động cộng đồng ở THPT.",
              "Theo học ngành Tâm lý học / Tâm lý học Giáo dục bậc Đại học và chuyên sâu sau đại học."
            ],
            vietnamUniversities: ["ĐH Sư phạm – ĐH Đà Nẵng", "ĐH KHXH&NV – ĐHQGHN", "ĐH Sư phạm TP.HCM"]
          },
          {
            id: "s-lawyer",
            name: "Luật sư & Chuyên viên Tư vấn Pháp lý",
            englishName: "Lawyer & Legal Advisor",
            hollandCode: "S • A • E",
            groupCode: "S1",
            groupName: "Giáo dục, Tham vấn Tâm lý & Phát triển Con người",
            riasecPrimary: "S",
            essentialCompetencies: ["Năng lực ngôn ngữ & tranh biện", "Tư duy phân tích – logic pháp lý"],
            additionalCompetencies: ["Nghiên cứu văn bản quy phạm", "Bản lĩnh & trung thực"],
            minEducation: "Cử nhân Luật & Chứng chỉ hành nghề Luật sư",
            description:
              "Bào chữa, bảo vệ quyền và lợi ích hợp pháp cho cá nhân/tổ chức, tư vấn pháp lý và soạn thảo hợp đồng, văn bản pháp luật.",
            mainTasks: [
              "Nghiên cứu hồ sơ pháp lý, quy định pháp luật và đưa ra giải pháp tư vấn.",
              "Đại diện tranh tụng hoặc hỗ trợ đàm phán, hòa giải tranh chấp."
            ],
            trainingPath: [
              "Tập trung tổ hợp D01 / C00, rèn luyện kỹ năng tranh biện và đọc hiểu chuyên sâu.",
              "Hoàn thành Cử nhân Luật → Đào tạo nghề Luật sư tại Học viện Tư pháp → Tập sự & cấp thẻ Luật sư."
            ],
            vietnamUniversities: ["ĐH Kinh tế – ĐH Đà Nẵng (Khoa Luật)", "ĐH Luật Huế", "ĐH Luật Hà Nội", "ĐH Luật TP.HCM"]
          }
        ]
      }
    ]
  },
  E: {
    code: "E",
    ...DIMENSION_LABELS_VI.E,
    description:
      "Tập trung vào quản trị kinh doanh, lãnh đạo dự án, marketing, thương mại quốc tế, đàm phán, khởi nghiệp và phát triển thị trường.",
    recommendedSubjects: RIASEC_PROFILES.E.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.E.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "E1",
        name: "Quản trị Kinh doanh, Marketing & Thương mại Quốc tế",
        englishName: "Business Administration, Marketing & International Trade",
        occupations: [
          {
            id: "e-business-mgmt",
            name: "Chuyên viên Quản trị Kinh doanh & Marketing",
            englishName: "Business & Marketing Specialist",
            hollandCode: "E • S • C",
            groupCode: "E1",
            groupName: "Quản trị Kinh doanh, Marketing & Thương mại Quốc tế",
            riasecPrimary: "E",
            essentialCompetencies: ["Tư duy chiến lược & thương mại", "Giao tiếp thuyết phục & lãnh đạo nhóm"],
            additionalCompetencies: ["Phân tích thị trường số", "Ngoại ngữ thương mại"],
            minEducation: "Đại học Quản trị Kinh doanh / Marketing / Kinh doanh Quốc tế",
            description:
              "Hoạch định chiến lược sản phẩm, phát triển thương hiệu, quản lý vận hành doanh nghiệp và mở rộng quan hệ đối tác – khách hàng.",
            mainTasks: [
              "Nghiên cứu nhu cầu thị trường, xây dựng kế hoạch kinh doanh và chiến dịch truyền thông.",
              "Điều phối nguồn lực đội nhóm, theo dõi doanh số và tối ưu hiệu quả kinh doanh."
            ],
            trainingPath: [
              "Tham gia điều hành CLB, dự án khởi nghiệp học sinh, trau dồi Toán – Tiếng Anh.",
              "Theo học ngành Quản trị Kinh doanh / Marketing / Kinh doanh Quốc tế."
            ],
            vietnamUniversities: ["ĐH Kinh tế – ĐH Đà Nẵng", "ĐH Ngoại thương", "ĐH Kinh tế Quốc dân", "ĐH Kinh tế TP.HCM"]
          }
        ]
      }
    ]
  },
  C: {
    code: "C",
    ...DIMENSION_LABELS_VI.C,
    description:
      "Tập trung vào tài chính – kế toán – kiểm toán, phân tích hệ thống quản trị, logistics – chuỗi cung ứng và vận hành dữ liệu chuẩn xác.",
    recommendedSubjects: RIASEC_PROFILES.C.recommendedSubjects,
    subjectCombinations: RIASEC_PROFILES.C.skylineSubjectCombinations,
    industryGroups: [
      {
        code: "C1",
        name: "Tài chính – Kế toán – Kiểm toán & Quản trị Chuỗi cung ứng",
        englishName: "Finance, Accounting, Auditing & Supply Chain",
        occupations: [
          {
            id: "c-finance-audit",
            name: "Chuyên viên Tài chính – Kế toán – Kiểm toán",
            englishName: "Finance, Accounting & Audit Specialist",
            hollandCode: "C • E • I",
            groupCode: "C1",
            groupName: "Tài chính – Kế toán – Kiểm toán & Quản trị Chuỗi cung ứng",
            riasecPrimary: "C",
            essentialCompetencies: ["Tư duy số liệu chuẩn xác", "Tuân thủ quy trình & chuẩn mực"],
            additionalCompetencies: ["Thành thạo Excel / hệ thống ERP", "Cẩn trọng & bảo mật"],
            minEducation: "Đại học Kế toán / Kiểm toán / Tài chính – Ngân hàng",
            description:
              "Quản lý dòng tiền, lập báo cáo tài chính, kiểm toán tuân thủ và phân tích hiệu quả chi phí giúp doanh nghiệp vận hành minh bạch.",
            mainTasks: [
              "Hạch toán, đối chiếu sổ sách kế toán và lập báo cáo tài chính định kỳ.",
              "Kiểm soát rủi ro tài chính, tuân thủ quy định thuế và tư vấn ngân sách."
            ],
            trainingPath: [
              "Rèn luyện nền tảng Toán học, Tin học văn phòng và tính kỷ luật cá nhân.",
              "Theo học ngành Kế toán / Kiểm toán / Tài chính – Ngân hàng và các chứng chỉ nghề (ACCA, CPA)."
            ],
            vietnamUniversities: ["ĐH Kinh tế – ĐH Đà Nẵng", "Học viện Tài chính", "ĐH Kinh tế TP.HCM"]
          },
          {
            id: "c-logistics",
            name: "Chuyên viên Logistics & Quản lý Chuỗi cung ứng",
            englishName: "Logistics & Supply Chain Specialist",
            hollandCode: "C • E • R",
            groupCode: "C1",
            groupName: "Tài chính – Kế toán – Kiểm toán & Quản trị Chuỗi cung ứng",
            riasecPrimary: "C",
            essentialCompetencies: ["Lập kế hoạch & điều phối tối ưu", "Quản lý chứng từ & xuất nhập khẩu"],
            additionalCompetencies: ["Tiếng Anh giao tiếp thương mại", "Xử lý tình huống phát sinh"],
            minEducation: "Đại học Logistics & Quản lý Chuỗi cung ứng",
            description:
              "Điều phối vận chuyển, quản lý kho bãi, thủ tục hải quan và tối ưu hóa dòng chảy hàng hóa từ nhà cung cấp đến khách hàng.",
            mainTasks: [
              "Lập lịch trình vận tải, kiểm soát tồn kho và theo dõi đơn hàng xuất nhập khẩu.",
              "Làm việc với hãng tàu, đối tác vận tải và tối ưu chi phí giao nhận."
            ],
            trainingPath: [
              "Tập trung Toán, Tiếng Anh, Địa lý kinh tế ở bậc THPT.",
              "Theo học ngành Logistics & Quản lý Chuỗi cung ứng."
            ],
            vietnamUniversities: ["ĐH Kinh tế – ĐH Đà Nẵng", "ĐH Giao thông Vận tải", "ĐH Hàng hải Việt Nam"]
          }
        ]
      }
    ]
  }
}
