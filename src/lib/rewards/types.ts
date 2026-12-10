export type RewardBatchStatus = "DRAFT" | "LOCKED" | "ARCHIVED"
export type RewardScopeType = "CAMPUS" | "SYSTEM"
export type RewardDeliveryStatus = "PENDING" | "AWARDED" | "ABSENT"
export type HonorLayoutMode = "individual" | "group"

export interface SnapshotBatchMetadata {
  id: string
  batchCode: string
  name: string
  academicYearId: string
  academicYearName: string
  eventDate: string | null
  scopeType: RewardScopeType
  campusId: string | null
  campusName: string | null
  description: string | null
  lockedVersion: number
  lockedAt: string | null
  lockedByName: string | null
}

export interface SnapshotCategory {
  id: string
  code: string
  name: string
  sortOrder: number
  presenterName: string | null
  presenterTitle: string | null
  description: string | null
}

export interface SnapshotEntry {
  id: string
  categoryId: string
  awardOrder: number
  /** Internal student identifier used ONLY for deduplication/grouping — never rendered on slides */
  studentId: string
  studentName: string
  className: string
  campusId: string | null
  campusName: string
  awardTitle: string
  examName: string | null
  examLevel: string | null
  presenterName: string | null
  presenterTitle: string | null
}

export interface LockedRewardSnapshot {
  version: number
  lockedAt: string
  lockedByName: string
  batch: SnapshotBatchMetadata
  categories: SnapshotCategory[]
  entries: SnapshotEntry[]
}

export interface HonorAwardDetail {
  awardTitle: string
  examName: string | null
  examLevel: string | null
}

export interface HonorStudentTurn {
  awardOrder: number
  studentName: string
  className: string
  campusName: string
  awards: HonorAwardDetail[]
}

export interface HonorCoverSlide {
  kind: "cover"
  slideNumber: number
  totalSlides: number
  batchName: string
  academicYearName: string
  eventDateLabel: string
  scopeLabel: string
  description: string | null
}

export interface HonorCategoryIntroSlide {
  kind: "category_intro"
  slideNumber: number
  totalSlides: number
  categoryId: string
  categoryIndex: number
  categoryName: string
  studentCount: number
  awardCount: number
}

export interface HonorIndividualSlide {
  kind: "individual"
  slideNumber: number
  totalSlides: number
  categoryId: string
  categoryName: string
  awardOrder: number
  studentName: string
  className: string
  campusName: string
  awards: HonorAwardDetail[]
  pageIndex: number
  pageTotal: number
}

export interface HonorGroupSlide {
  kind: "group"
  slideNumber: number
  totalSlides: number
  categoryId: string
  categoryName: string
  awardOrders: number[]
  items: HonorStudentTurn[]
  pageIndex: number
  pageTotal: number
}

export interface HonorCategoryPresenterSlide {
  kind: "category_presenter"
  slideNumber: number
  totalSlides: number
  categoryId: string
  categoryName: string
  presenterName: string
  presenterTitle: string | null
  isDefaultPresenter: boolean
  invitationText: string
}

export interface HonorClosingSlide {
  kind: "closing"
  slideNumber: number
  totalSlides: number
  batchName: string
  academicYearName: string
  scopeLabel: string
  message: string
}

export type HonorSlide =
  | HonorCoverSlide
  | HonorCategoryIntroSlide
  | HonorIndividualSlide
  | HonorGroupSlide
  | HonorCategoryPresenterSlide
  | HonorClosingSlide

export interface HonorDeckStats {
  uniqueStudents: number
  totalAwards: number
  totalCategories: number
  totalSlides: number
}

export interface HonorDeckResult {
  batchId: string
  batchCode: string
  batchName: string
  academicYearName: string
  scopeLabel: string
  lockedVersion: number
  lockedAt: string | null
  layoutMode: HonorLayoutMode
  categoryId: string | null
  stats: HonorDeckStats
  slides: HonorSlide[]
}
