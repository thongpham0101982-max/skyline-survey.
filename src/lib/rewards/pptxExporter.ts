import PptxGenJS from "pptxgenjs"
import { formatAwardDetailLine } from "./slideBuilder"
import type {
  HonorCategoryIntroSlide,
  HonorCategoryPresenterSlide,
  HonorClosingSlide,
  HonorCoverSlide,
  HonorDeckResult,
  HonorGroupSlide,
  HonorIndividualSlide,
} from "./types"

// Sky-Line Ceremonial Academic Palette (derived from Sky-Line Deep Pine & Brand Teal)
const COLORS = {
  deepPine: "003B3A",
  deepPineDark: "002625",
  teal: "00A19A",
  tealSoft: "E6F6F5",
  gold: "C89B3C",
  goldLight: "F6E7C1",
  alabaster: "F8FAFC",
  white: "FFFFFF",
  ink: "0F172A",
  slate: "475569",
  border: "CBD5E1",
}

const FONT_FAMILY = "Arial"

export function buildHonorPptxFileName(batchCode: string, lockedVersion: number): string {
  const safeCode = String(batchCode || "DOT_KHEN_THUONG")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "_")
  const ver = Math.max(1, Number(lockedVersion || 1))
  return `Vinh_danh_${safeCode}_v${ver}.pptx`
}

function addFooterBar(slide: PptxGenJS.Slide, batchName: string, slideNumber: number, totalSlides: number, darkBg = false) {
  const textColor = darkBg ? "CCFBF1" : COLORS.slate
  slide.addText(`HỆ THỐNG GIÁO DỤC SKY-LINE  •  ${batchName}`, {
    x: 0.6,
    y: 7.02,
    w: 10.5,
    h: 0.3,
    fontFace: FONT_FAMILY,
    fontSize: 10,
    color: textColor,
    align: "left",
    valign: "middle",
  })
  slide.addText(`${slideNumber} / ${totalSlides}`, {
    x: 11.3,
    y: 7.02,
    w: 1.43,
    h: 0.3,
    fontFace: FONT_FAMILY,
    fontSize: 10,
    bold: true,
    color: darkBg ? COLORS.goldLight : COLORS.deepPine,
    align: "right",
    valign: "middle",
  })
}

function renderCoverSlide(pptx: PptxGenJS, s: HonorCoverSlide) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.deepPine }

  // Top gold accent ribbon & right decorative band
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.16,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0.16,
    w: 0.35,
    h: 7.34,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })

  slide.addText("HỆ THỐNG GIÁO DỤC SKY-LINE", {
    x: 0.9,
    y: 0.85,
    w: 11.5,
    h: 0.45,
    fontFace: FONT_FAMILY,
    fontSize: 16,
    bold: true,
    color: COLORS.goldLight,
    charSpacing: 2,
  })

  slide.addText("LỄ VINH DANH & KHEN THƯỞNG HỌC SINH", {
    x: 0.9,
    y: 1.38,
    w: 11.5,
    h: 0.55,
    fontFace: FONT_FAMILY,
    fontSize: 20,
    bold: true,
    color: "5EEAD4",
  })

  slide.addText(s.batchName, {
    x: 0.9,
    y: 2.15,
    w: 11.5,
    h: 1.85,
    fontFace: FONT_FAMILY,
    fontSize: 38,
    bold: true,
    color: COLORS.white,
    valign: "middle",
    wrap: true,
  })

  // Gold divider
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.9,
    y: 4.2,
    w: 2.8,
    h: 0.08,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })

  // Metadata card
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.9,
    y: 4.55,
    w: 11.5,
    h: 1.85,
    rectRadius: 0.12,
    fill: { color: COLORS.deepPineDark },
    line: { color: COLORS.teal, width: 1.2 },
  })

  slide.addText(
    [
      { text: "Năm học: ", options: { bold: true, color: "5EEAD4" } },
      { text: `${s.academicYearName}\n`, options: { color: COLORS.white } },
      { text: "Thời gian: ", options: { bold: true, color: "5EEAD4" } },
      { text: `${s.eventDateLabel}\n`, options: { color: COLORS.white } },
      { text: "Phạm vi: ", options: { bold: true, color: "5EEAD4" } },
      { text: s.scopeLabel, options: { color: COLORS.white } },
    ],
    {
      x: 1.25,
      y: 4.75,
      w: 10.8,
      h: 1.45,
      fontFace: FONT_FAMILY,
      fontSize: 18,
      lineSpacingMultiple: 1.35,
      valign: "middle",
    }
  )

  addFooterBar(slide, s.batchName, s.slideNumber, s.totalSlides, true)
}

function renderCategoryIntroSlide(pptx: PptxGenJS, s: HonorCategoryIntroSlide, batchName: string) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.deepPine }

  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.14,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 5.15,
    y: 1.5,
    w: 3.03,
    h: 0.56,
    rectRadius: 0.28,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })
  slide.addText(`HẠNG MỤC ${s.categoryIndex}`, {
    x: 5.15,
    y: 1.5,
    w: 3.03,
    h: 0.56,
    fontFace: FONT_FAMILY,
    fontSize: 15,
    bold: true,
    color: COLORS.deepPineDark,
    align: "center",
    valign: "middle",
  })

  slide.addText(s.categoryName, {
    x: 1.0,
    y: 2.35,
    w: 11.33,
    h: 2.1,
    fontFace: FONT_FAMILY,
    fontSize: 36,
    bold: true,
    color: COLORS.white,
    align: "center",
    valign: "middle",
    wrap: true,
  })

  slide.addShape(pptx.ShapeType.rect, {
    x: 5.66,
    y: 4.65,
    w: 2.0,
    h: 0.06,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })

  slide.addText(
    `${s.studentCount} học sinh tiêu biểu  •  ${s.awardCount} lượt khen thưởng`,
    {
      x: 1.5,
      y: 4.95,
      w: 10.33,
      h: 0.6,
      fontFace: FONT_FAMILY,
      fontSize: 20,
      color: "CCFBF1",
      align: "center",
      valign: "middle",
    }
  )

  addFooterBar(slide, batchName, s.slideNumber, s.totalSlides, true)
}

function renderIndividualSlide(pptx: PptxGenJS, s: HonorIndividualSlide, batchName: string) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.alabaster }

  // Header band
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 1.15,
    fill: { color: COLORS.deepPine },
    line: { color: COLORS.deepPine, width: 0 },
  })
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 1.15,
    w: 13.333,
    h: 0.08,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })

  slide.addText(s.categoryName, {
    x: 0.65,
    y: 0.2,
    w: 9.8,
    h: 0.75,
    fontFace: FONT_FAMILY,
    fontSize: 20,
    bold: true,
    color: COLORS.white,
    valign: "middle",
    wrap: true,
  })

  const badgeLabel =
    s.pageTotal > 1
      ? `Lượt ${s.awardOrder} • Trang ${s.pageIndex}/${s.pageTotal}`
      : `Lượt trao #${s.awardOrder}`
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 10.65,
    y: 0.3,
    w: 2.1,
    h: 0.54,
    rectRadius: 0.15,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })
  slide.addText(badgeLabel, {
    x: 10.65,
    y: 0.3,
    w: 2.1,
    h: 0.54,
    fontFace: FONT_FAMILY,
    fontSize: 13,
    bold: true,
    color: COLORS.white,
    align: "center",
    valign: "middle",
  })

  // Main certificate card
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 0.65,
    y: 1.55,
    w: 12.03,
    h: 5.2,
    rectRadius: 0.16,
    fill: { color: COLORS.white },
    line: { color: COLORS.border, width: 1.2 },
  })

  // Left vertical accent inside card
  slide.addShape(pptx.ShapeType.rect, {
    x: 0.65,
    y: 1.55,
    w: 0.16,
    h: 5.2,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })

  slide.addText("VINH DANH HỌC SINH", {
    x: 1.1,
    y: 1.8,
    w: 11.2,
    h: 0.4,
    fontFace: FONT_FAMILY,
    fontSize: 13,
    bold: true,
    color: COLORS.gold,
    charSpacing: 2,
  })

  slide.addText(s.studentName, {
    x: 1.1,
    y: 2.2,
    w: 11.2,
    h: 0.95,
    fontFace: FONT_FAMILY,
    fontSize: s.studentName.length > 30 ? 30 : 36,
    bold: true,
    color: COLORS.deepPine,
    valign: "middle",
    wrap: true,
  })

  slide.addText(`Lớp: ${s.className}   •   Cơ sở: ${s.campusName}`, {
    x: 1.1,
    y: 3.18,
    w: 11.2,
    h: 0.45,
    fontFace: FONT_FAMILY,
    fontSize: 18,
    bold: true,
    color: COLORS.slate,
  })

  // Divider
  slide.addShape(pptx.ShapeType.rect, {
    x: 1.1,
    y: 3.74,
    w: 11.1,
    h: 0.03,
    fill: { color: COLORS.border },
    line: { color: COLORS.border, width: 0 },
  })

  // Awards list (editable bullet-style text box)
  const awardRuns: PptxGenJS.TextProps[] = []
  s.awards.forEach((a, idx) => {
    const line = formatAwardDetailLine(a)
    awardRuns.push({
      text: `${s.awards.length > 1 ? "• " : ""}${line}${idx < s.awards.length - 1 ? "\n" : ""}`,
      options: {
        bold: true,
        color: COLORS.ink,
      },
    })
  })

  slide.addText(awardRuns, {
    x: 1.1,
    y: 3.92,
    w: 11.15,
    h: 2.55,
    fontFace: FONT_FAMILY,
    fontSize: s.awards.length >= 3 ? 18 : 22,
    lineSpacingMultiple: 1.35,
    valign: "top",
    wrap: true,
  })

  addFooterBar(slide, batchName, s.slideNumber, s.totalSlides, false)
}

function renderGroupSlide(pptx: PptxGenJS, s: HonorGroupSlide, batchName: string) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.alabaster }

  // Header band
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 1.05,
    fill: { color: COLORS.deepPine },
    line: { color: COLORS.deepPine, width: 0 },
  })
  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 1.05,
    w: 13.333,
    h: 0.07,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })

  slide.addText(s.categoryName, {
    x: 0.6,
    y: 0.16,
    w: 9.8,
    h: 0.72,
    fontFace: FONT_FAMILY,
    fontSize: 20,
    bold: true,
    color: COLORS.white,
    valign: "middle",
    wrap: true,
  })

  const pageBadge = s.pageTotal > 1 ? `Trang ${s.pageIndex}/${s.pageTotal}` : `Nhóm vinh danh`
  slide.addShape(pptx.ShapeType.roundRect, {
    x: 10.75,
    y: 0.25,
    w: 2.0,
    h: 0.52,
    rectRadius: 0.14,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })
  slide.addText(pageBadge, {
    x: 10.75,
    y: 0.25,
    w: 2.0,
    h: 0.52,
    fontFace: FONT_FAMILY,
    fontSize: 13,
    bold: true,
    color: COLORS.white,
    align: "center",
    valign: "middle",
  })

  // 2-column responsive grid (up to 6 cards)
  const count = s.items.length
  const cols = count === 1 ? 1 : 2
  const rows = Math.ceil(count / cols)
  const gapX = 0.35
  const gapY = 0.26
  const startX = 0.6
  const startY = 1.35
  const usableW = 12.133
  const usableH = 5.45
  const cardW = (usableW - gapX * (cols - 1)) / cols
  const cardH = Math.min(2.55, (usableH - gapY * (rows - 1)) / rows)

  s.items.forEach((item, idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const x = startX + col * (cardW + gapX)
    const y = startY + row * (cardH + gapY)

    slide.addShape(pptx.ShapeType.roundRect, {
      x,
      y,
      w: cardW,
      h: cardH,
      rectRadius: 0.12,
      fill: { color: COLORS.white },
      line: { color: COLORS.border, width: 1 },
    })

    slide.addShape(pptx.ShapeType.rect, {
      x,
      y,
      w: 0.1,
      h: cardH,
      fill: { color: COLORS.teal },
      line: { color: COLORS.teal, width: 0 },
    })

    slide.addText(item.studentName, {
      x: x + 0.22,
      y: y + 0.12,
      w: cardW - 0.35,
      h: 0.42,
      fontFace: FONT_FAMILY,
      fontSize: rows >= 3 ? 16 : 19,
      bold: true,
      color: COLORS.deepPine,
      valign: "middle",
      wrap: true,
    })

    slide.addText(`${item.className}  •  ${item.campusName}`, {
      x: x + 0.22,
      y: y + 0.52,
      w: cardW - 0.35,
      h: 0.3,
      fontFace: FONT_FAMILY,
      fontSize: 12,
      bold: true,
      color: COLORS.slate,
      valign: "middle",
    })

    const awardsText = item.awards.map((a) => formatAwardDetailLine(a)).join(" • ")
    slide.addText(awardsText, {
      x: x + 0.22,
      y: y + 0.84,
      w: cardW - 0.35,
      h: Math.max(0.5, cardH - 0.94),
      fontFace: FONT_FAMILY,
      fontSize: rows >= 3 ? 12.5 : 14,
      color: COLORS.ink,
      valign: "top",
      wrap: true,
    })
  })

  addFooterBar(slide, batchName, s.slideNumber, s.totalSlides, false)
}

function renderPresenterSlide(pptx: PptxGenJS, s: HonorCategoryPresenterSlide, batchName: string) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.tealSoft }

  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.14,
    fill: { color: COLORS.deepPine },
    line: { color: COLORS.deepPine, width: 0 },
  })

  slide.addShape(pptx.ShapeType.roundRect, {
    x: 1.0,
    y: 1.15,
    w: 11.33,
    h: 5.3,
    rectRadius: 0.18,
    fill: { color: COLORS.white },
    line: { color: COLORS.gold, width: 2 },
  })

  slide.addText("TRAO THƯỞNG & CHỤP ẢNH LƯU NIỆM", {
    x: 1.4,
    y: 1.55,
    w: 10.53,
    h: 0.5,
    fontFace: FONT_FAMILY,
    fontSize: 16,
    bold: true,
    color: COLORS.gold,
    align: "center",
    charSpacing: 2,
  })

  slide.addText(s.categoryName, {
    x: 1.4,
    y: 2.15,
    w: 10.53,
    h: 0.85,
    fontFace: FONT_FAMILY,
    fontSize: 26,
    bold: true,
    color: COLORS.deepPine,
    align: "center",
    valign: "middle",
    wrap: true,
  })

  slide.addText(s.presenterName, {
    x: 1.4,
    y: 3.15,
    w: 10.53,
    h: 0.75,
    fontFace: FONT_FAMILY,
    fontSize: 28,
    bold: true,
    color: COLORS.teal,
    align: "center",
    valign: "middle",
  })

  if (s.presenterTitle) {
    slide.addText(s.presenterTitle, {
      x: 1.4,
      y: 3.9,
      w: 10.53,
      h: 0.45,
      fontFace: FONT_FAMILY,
      fontSize: 16,
      bold: true,
      color: COLORS.slate,
      align: "center",
    })
  }

  slide.addText(s.invitationText, {
    x: 1.8,
    y: 4.55,
    w: 9.73,
    h: 1.4,
    fontFace: FONT_FAMILY,
    fontSize: 18,
    color: COLORS.ink,
    align: "center",
    valign: "middle",
    wrap: true,
  })

  addFooterBar(slide, batchName, s.slideNumber, s.totalSlides, false)
}

function renderClosingSlide(pptx: PptxGenJS, s: HonorClosingSlide) {
  const slide = pptx.addSlide()
  slide.background = { color: COLORS.deepPine }

  slide.addShape(pptx.ShapeType.rect, {
    x: 0,
    y: 0,
    w: 13.333,
    h: 0.16,
    fill: { color: COLORS.gold },
    line: { color: COLORS.gold, width: 0 },
  })

  slide.addText("CHÚC MỪNG CÁC EM HỌC SINH", {
    x: 1.0,
    y: 1.75,
    w: 11.33,
    h: 1.1,
    fontFace: FONT_FAMILY,
    fontSize: 40,
    bold: true,
    color: COLORS.goldLight,
    align: "center",
    valign: "middle",
  })

  slide.addShape(pptx.ShapeType.rect, {
    x: 5.4,
    y: 3.05,
    w: 2.53,
    h: 0.07,
    fill: { color: COLORS.teal },
    line: { color: COLORS.teal, width: 0 },
  })

  slide.addText(s.message, {
    x: 1.4,
    y: 3.4,
    w: 10.53,
    h: 1.6,
    fontFace: FONT_FAMILY,
    fontSize: 22,
    color: COLORS.white,
    align: "center",
    valign: "middle",
    wrap: true,
    lineSpacingMultiple: 1.35,
  })

  slide.addText(`${s.batchName}  •  ${s.academicYearName}  •  ${s.scopeLabel}`, {
    x: 1.0,
    y: 5.35,
    w: 11.33,
    h: 0.6,
    fontFace: FONT_FAMILY,
    fontSize: 15,
    color: "5EEAD4",
    align: "center",
    valign: "middle",
  })

  addFooterBar(slide, s.batchName, s.slideNumber, s.totalSlides, true)
}

/**
 * Generates an editable 16:9 PowerPoint (.pptx) Buffer from a built HonorDeckResult.
 */
export async function generateHonorPptxBuffer(deck: HonorDeckResult): Promise<Buffer> {
  const pptx = new PptxGenJS()
  pptx.layout = "LAYOUT_WIDE" // 13.333 x 7.5 inches (16:9)
  pptx.author = "Hệ thống SSM Sky-Line"
  pptx.company = "Hệ thống Giáo dục Sky-Line"
  pptx.subject = `${deck.batchName} (v${deck.lockedVersion})`
  pptx.title = `Vinh danh học sinh - ${deck.batchName}`

  for (const slide of deck.slides) {
    switch (slide.kind) {
      case "cover":
        renderCoverSlide(pptx, slide)
        break
      case "category_intro":
        renderCategoryIntroSlide(pptx, slide, deck.batchName)
        break
      case "individual":
        renderIndividualSlide(pptx, slide, deck.batchName)
        break
      case "group":
        renderGroupSlide(pptx, slide, deck.batchName)
        break
      case "category_presenter":
        renderPresenterSlide(pptx, slide, deck.batchName)
        break
      case "closing":
        renderClosingSlide(pptx, slide)
        break
    }
  }

  const output = await pptx.write({ outputType: "nodebuffer" })
  return Buffer.isBuffer(output) ? output : Buffer.from(output as Uint8Array)
}
