import type {
  HonorAwardDetail,
  HonorCategoryIntroSlide,
  HonorCategoryPresenterSlide,
  HonorClosingSlide,
  HonorCoverSlide,
  HonorDeckResult,
  HonorGroupSlide,
  HonorIndividualSlide,
  HonorLayoutMode,
  HonorSlide,
  HonorStudentTurn,
  LockedRewardSnapshot,
  SnapshotCategory,
  SnapshotEntry,
} from "./types"

export interface BuildHonorDeckOptions {
  layoutMode: HonorLayoutMode
  categoryId?: string | null
}

const DEFAULT_PRESENTER_NAME = "Đại diện Ban Giám hiệu / Đại diện Nhà trường"
const DEFAULT_PRESENTER_TITLE = "Hệ thống Giáo dục Sky-Line"

export function formatEventDateVi(rawDate?: string | null): string {
  if (!rawDate) return "Theo lịch tổ chức của Nhà trường"
  const d = new Date(rawDate)
  if (Number.isNaN(d.getTime())) return String(rawDate)
  const day = String(d.getDate()).padStart(2, "0")
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const year = d.getFullYear()
  return `Ngày ${day}/${month}/${year}`
}

export function resolveScopeLabel(snapshot: LockedRewardSnapshot): string {
  if (snapshot.batch.scopeType === "SYSTEM") {
    return "Toàn hệ thống Giáo dục Sky-Line"
  }
  return snapshot.batch.campusName?.trim() || "Cơ sở Sky-Line"
}

export function formatAwardDetailLine(award: HonorAwardDetail): string {
  const parts: string[] = [award.awardTitle.trim()]
  const meta: string[] = []
  if (award.examName?.trim()) meta.push(award.examName.trim())
  if (award.examLevel?.trim()) meta.push(`Cấp ${award.examLevel.trim().replace(/^cấp\s+/i, "")}`)
  if (meta.length > 0) {
    parts.push(`(${meta.join(" • ")})`)
  }
  return parts.join(" ")
}

function estimateAwardWeight(award: HonorAwardDetail): number {
  const line = formatAwardDetailLine(award)
  const textLines = Math.max(1, Math.ceil(line.length / 54))
  return textLines
}

function estimateGroupCardWeight(turn: HonorStudentTurn): number {
  const nameWeight = Math.max(1, Math.ceil(turn.studentName.length / 26))
  const awardsWeight = turn.awards.reduce((sum, a) => sum + estimateAwardWeight(a), 0)
  return 1 + nameWeight * 0.6 + awardsWeight * 0.9
}

/**
 * Merges multiple awards for the same student within the SAME category and SAME awardOrder.
 * Students appearing in different categories or different awardOrder turns remain separate turns.
 */
function buildCategoryTurns(entries: SnapshotEntry[]): HonorStudentTurn[] {
  const sorted = [...entries].sort((a, b) => {
    if (a.awardOrder !== b.awardOrder) return a.awardOrder - b.awardOrder
    return a.id.localeCompare(b.id)
  })

  const turns: HonorStudentTurn[] = []
  const keyToTurn = new Map<string, HonorStudentTurn>()

  for (const entry of sorted) {
    const mergeKey = `${entry.awardOrder}::${entry.studentId}`
    const award: HonorAwardDetail = {
      awardTitle: entry.awardTitle.trim(),
      examName: entry.examName?.trim() || null,
      examLevel: entry.examLevel?.trim() || null,
    }

    const existing = keyToTurn.get(mergeKey)
    if (existing) {
      existing.awards.push(award)
    } else {
      const turn: HonorStudentTurn = {
        awardOrder: entry.awardOrder,
        studentName: entry.studentName.trim(),
        className: entry.className.trim(),
        campusName: entry.campusName.trim(),
        awards: [award],
      }
      keyToTurn.set(mergeKey, turn)
      turns.push(turn)
    }
  }

  return turns
}

/**
 * Auto-paginates awards for a single student turn on individual slides so long lists never overflow.
 */
function paginateIndividualAwards(awards: HonorAwardDetail[]): HonorAwardDetail[][] {
  const MAX_WEIGHT_PER_SLIDE = 7
  const MAX_AWARDS_PER_SLIDE = 4

  const pages: HonorAwardDetail[][] = []
  let current: HonorAwardDetail[] = []
  let currentWeight = 0

  for (const award of awards) {
    const w = estimateAwardWeight(award)
    if (
      current.length > 0 &&
      (current.length >= MAX_AWARDS_PER_SLIDE || currentWeight + w > MAX_WEIGHT_PER_SLIDE)
    ) {
      pages.push(current)
      current = []
      currentWeight = 0
    }
    current.push(award)
    currentWeight += w
  }

  if (current.length > 0) {
    pages.push(current)
  }

  return pages
}

/**
 * Auto-paginates group turns into stage-readable slides based on item count and text weight.
 */
function paginateGroupTurns(turns: HonorStudentTurn[]): HonorStudentTurn[][] {
  const MAX_ITEMS_PER_SLIDE = 6
  const MAX_WEIGHT_PER_SLIDE = 14

  const pages: HonorStudentTurn[][] = []
  let current: HonorStudentTurn[] = []
  let currentWeight = 0

  for (const turn of turns) {
    const w = estimateGroupCardWeight(turn)
    if (
      current.length > 0 &&
      (current.length >= MAX_ITEMS_PER_SLIDE || currentWeight + w > MAX_WEIGHT_PER_SLIDE)
    ) {
      pages.push(current)
      current = []
      currentWeight = 0
    }
    current.push(turn)
    currentWeight += w
  }

  if (current.length > 0) {
    pages.push(current)
  }

  return pages
}

function resolveCategoryPresenter(
  category: SnapshotCategory,
  categoryEntries: SnapshotEntry[]
): { presenterName: string; presenterTitle: string | null; isDefaultPresenter: boolean } {
  const catPresenter = category.presenterName?.trim()
  if (catPresenter) {
    return {
      presenterName: catPresenter,
      presenterTitle: category.presenterTitle?.trim() || null,
      isDefaultPresenter: false,
    }
  }

  const entryWithPresenter = categoryEntries.find((e) => e.presenterName?.trim())
  if (entryWithPresenter?.presenterName?.trim()) {
    return {
      presenterName: entryWithPresenter.presenterName.trim(),
      presenterTitle: entryWithPresenter.presenterTitle?.trim() || null,
      isDefaultPresenter: false,
    }
  }

  return {
    presenterName: DEFAULT_PRESENTER_NAME,
    presenterTitle: DEFAULT_PRESENTER_TITLE,
    isDefaultPresenter: true,
  }
}

/**
 * Shared Single-Source-of-Truth slide builder used by BOTH Preview and PowerPoint Export.
 * Strictly strips all internal student codes/IDs from generated slide objects.
 */
export function buildHonorDeck(
  snapshot: LockedRewardSnapshot,
  options: BuildHonorDeckOptions
): HonorDeckResult {
  const layoutMode: HonorLayoutMode = options.layoutMode === "group" ? "group" : "individual"
  const requestedCategoryId = options.categoryId?.trim() || null

  const sortedCategories = [...snapshot.categories].sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder
    return a.name.localeCompare(b.name, "vi")
  })

  const scopedCategories = requestedCategoryId
    ? sortedCategories.filter((c) => c.id === requestedCategoryId)
    : sortedCategories

  const entriesByCategory = new Map<string, SnapshotEntry[]>()
  for (const entry of snapshot.entries) {
    const list = entriesByCategory.get(entry.categoryId) || []
    list.push(entry)
    entriesByCategory.set(entry.categoryId, list)
  }

  // Skip empty categories
  const nonEmptyCategories = scopedCategories.filter(
    (cat) => (entriesByCategory.get(cat.id)?.length || 0) > 0
  )

  const scopedEntries = nonEmptyCategories.flatMap((cat) => entriesByCategory.get(cat.id) || [])
  const uniqueStudentIds = new Set(scopedEntries.map((e) => e.studentId))

  const scopeLabel = resolveScopeLabel(snapshot)
  const eventDateLabel = formatEventDateVi(snapshot.batch.eventDate)

  const rawSlides: Array<Omit<HonorSlide, "slideNumber" | "totalSlides">> = []

  if (nonEmptyCategories.length > 0) {
    // 1. Cover slide
    const coverSlide: Omit<HonorCoverSlide, "slideNumber" | "totalSlides"> = {
      kind: "cover",
      batchName: snapshot.batch.name.trim(),
      academicYearName: snapshot.batch.academicYearName.trim(),
      eventDateLabel,
      scopeLabel,
      description: snapshot.batch.description?.trim() || null,
    }
    rawSlides.push(coverSlide)

    // 2. Category sections
    nonEmptyCategories.forEach((cat, idx) => {
      const catEntries = entriesByCategory.get(cat.id) || []
      const catUniqueStudents = new Set(catEntries.map((e) => e.studentId)).size

      const introSlide: Omit<HonorCategoryIntroSlide, "slideNumber" | "totalSlides"> = {
        kind: "category_intro",
        categoryId: cat.id,
        categoryIndex: idx + 1,
        categoryName: cat.name.trim(),
        studentCount: catUniqueStudents,
        awardCount: catEntries.length,
      }
      rawSlides.push(introSlide)

      const turns = buildCategoryTurns(catEntries)

      if (layoutMode === "individual") {
        for (const turn of turns) {
          const awardPages = paginateIndividualAwards(turn.awards)
          awardPages.forEach((awardsPage, pageIdx) => {
            const indSlide: Omit<HonorIndividualSlide, "slideNumber" | "totalSlides"> = {
              kind: "individual",
              categoryId: cat.id,
              categoryName: cat.name.trim(),
              awardOrder: turn.awardOrder,
              studentName: turn.studentName,
              className: turn.className,
              campusName: turn.campusName,
              awards: awardsPage,
              pageIndex: pageIdx + 1,
              pageTotal: awardPages.length,
            }
            rawSlides.push(indSlide)
          })
        }
      } else {
        const groupPages = paginateGroupTurns(turns)
        groupPages.forEach((itemsPage, pageIdx) => {
          const awardOrders = Array.from(new Set(itemsPage.map((i) => i.awardOrder))).sort(
            (a, b) => a - b
          )
          const grpSlide: Omit<HonorGroupSlide, "slideNumber" | "totalSlides"> = {
            kind: "group",
            categoryId: cat.id,
            categoryName: cat.name.trim(),
            awardOrders,
            items: itemsPage,
            pageIndex: pageIdx + 1,
            pageTotal: groupPages.length,
          }
          rawSlides.push(grpSlide)
        })
      }

      const presenter = resolveCategoryPresenter(cat, catEntries)
      const presenterSlide: Omit<HonorCategoryPresenterSlide, "slideNumber" | "totalSlides"> = {
        kind: "category_presenter",
        categoryId: cat.id,
        categoryName: cat.name.trim(),
        presenterName: presenter.presenterName,
        presenterTitle: presenter.presenterTitle,
        isDefaultPresenter: presenter.isDefaultPresenter,
        invitationText: presenter.isDefaultPresenter
          ? "Trân trọng kính mời Đại diện Nhà trường lên sân khấu trao thưởng và chụp ảnh lưu niệm cùng các em học sinh."
          : `Trân trọng kính mời ${presenter.presenterTitle ? `${presenter.presenterTitle} ` : ""}${presenter.presenterName} lên sân khấu trao thưởng và chụp ảnh lưu niệm cùng các em học sinh.`,
      }
      rawSlides.push(presenterSlide)
    })

    // 3. Closing slide
    const closingSlide: Omit<HonorClosingSlide, "slideNumber" | "totalSlides"> = {
      kind: "closing",
      batchName: snapshot.batch.name.trim(),
      academicYearName: snapshot.batch.academicYearName.trim(),
      scopeLabel,
      message:
        "Chúc mừng tất cả các em học sinh đã nỗ lực không ngừng và tỏa sáng cùng Hệ thống Giáo dục Sky-Line!",
    }
    rawSlides.push(closingSlide)
  }

  const totalSlides = rawSlides.length
  const slides: HonorSlide[] = rawSlides.map((s, index) => ({
    ...s,
    slideNumber: index + 1,
    totalSlides,
  })) as HonorSlide[]

  return {
    batchId: snapshot.batch.id,
    batchCode: snapshot.batch.batchCode,
    batchName: snapshot.batch.name,
    academicYearName: snapshot.batch.academicYearName,
    scopeLabel,
    lockedVersion: snapshot.version,
    lockedAt: snapshot.lockedAt,
    layoutMode,
    categoryId: requestedCategoryId,
    stats: {
      uniqueStudents: uniqueStudentIds.size,
      totalAwards: scopedEntries.length,
      totalCategories: nonEmptyCategories.length,
      totalSlides,
    },
    slides,
  }
}
