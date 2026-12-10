import { describe, it, expect, vi, beforeEach } from "vitest"
import JSZip from "jszip"
import { NextRequest } from "next/server"
import { APP_CATEGORIES } from "@/config/modules"
import { buildHonorDeck } from "@/lib/rewards/slideBuilder"
import {
  buildHonorPptxFileName,
  generateHonorPptxBuffer,
} from "@/lib/rewards/pptxExporter"
import { canAccessRewardBatch, type RewardAccessContext } from "@/lib/rewards/access"
import type { LockedRewardSnapshot } from "@/lib/rewards/types"

// Mock auth, DB, and audit for API handler tests (never touch live DB)
vi.mock("@/lib/auth", () => ({
  auth: vi.fn(),
}))

vi.mock("@/lib/db", () => ({
  prisma: {},
}))

const mockResolveAccess = vi.fn()
const mockResolveSnapshot = vi.fn()
const mockLogActivity = vi.fn()

vi.mock("@/lib/rewards/access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/rewards/access")>()
  return {
    ...actual,
    resolveRewardAccessContext: (...args: unknown[]) => mockResolveAccess(...args),
  }
})

vi.mock("@/lib/rewards/snapshotService", () => ({
  resolveActiveLockedSnapshot: (...args: unknown[]) => mockResolveSnapshot(...args),
}))

vi.mock("@/lib/audit", () => ({
  logActivity: (...args: unknown[]) => mockLogActivity(...args),
}))

function createSampleSnapshot(): LockedRewardSnapshot {
  return {
    version: 2,
    lockedAt: "2026-05-20T08:00:00.000Z",
    lockedByName: "Nguyễn Thị Lan (KT&ĐBCL)",
    batch: {
      id: "rb_test_001",
      batchCode: "KT-2025-2026-HK2",
      name: "Lễ Vinh danh Học sinh Tiêu biểu Học kỳ II",
      academicYearId: "ay_2025_2026",
      academicYearName: "2025–2026",
      eventDate: "2026-05-25T00:00:00.000Z",
      scopeType: "SYSTEM",
      campusId: null,
      campusName: null,
      description: "Vinh danh thành tích xuất sắc toàn hệ thống",
      lockedVersion: 2,
      lockedAt: "2026-05-20T08:00:00.000Z",
      lockedByName: "Nguyễn Thị Lan (KT&ĐBCL)",
    },
    categories: [
      {
        id: "cat_2",
        code: "HM_2",
        name: "Tài năng Nghệ thuật & Thể thao",
        sortOrder: 2,
        presenterName: null, // Should use default presenter
        presenterTitle: null,
        description: null,
      },
      {
        id: "cat_empty",
        code: "HM_EMPTY",
        name: "Hạng mục rỗng phải bỏ qua",
        sortOrder: 3,
        presenterName: null,
        presenterTitle: null,
        description: null,
      },
      {
        id: "cat_1",
        code: "HM_1",
        name: "Giải thưởng Học thuật Quốc gia & Quốc tế",
        sortOrder: 1,
        presenterName: "TS. Lê Quang Huy",
        presenterTitle: "Hiệu trưởng",
        description: null,
      },
    ],
    entries: [
      // Same student (stu_01), same category (cat_1), SAME awardOrder (1) -> MUST merge into 1 turn with 2 awards
      {
        id: "e_1",
        categoryId: "cat_1",
        awardOrder: 1,
        studentId: "INTERNAL_STU_01_SECRET",
        studentName: "Nguyễn Hoàng Minh Khôi",
        className: "9/1",
        campusId: "cs1",
        campusName: "Sky-Line Riverside",
        awardTitle: "Huy chương Vàng môn Toán học",
        examName: "Olympic Toán Quốc tế TIMO",
        examLevel: "Quốc tế",
        presenterName: null,
        presenterTitle: null,
      },
      {
        id: "e_2",
        categoryId: "cat_1",
        awardOrder: 1,
        studentId: "INTERNAL_STU_01_SECRET",
        studentName: "Nguyễn Hoàng Minh Khôi",
        className: "9/1",
        campusId: "cs1",
        campusName: "Sky-Line Riverside",
        awardTitle: "Giải Nhất Học sinh Giỏi Tin học",
        examName: "Kỳ thi HSG Thành phố Đà Nẵng",
        examLevel: "Thành phố",
        presenterName: null,
        presenterTitle: null,
      },
      // Same student (stu_01), same category (cat_1), DIFFERENT awardOrder (2) -> MUST remain a separate turn!
      {
        id: "e_3",
        categoryId: "cat_1",
        awardOrder: 2,
        studentId: "INTERNAL_STU_01_SECRET",
        studentName: "Nguyễn Hoàng Minh Khôi",
        className: "9/1",
        campusId: "cs1",
        campusName: "Sky-Line Riverside",
        awardTitle: "Danh hiệu Gương mặt Tiêu biểu Toàn diện",
        examName: null,
        examLevel: null,
        presenterName: null,
        presenterTitle: null,
      },
      // Very long Vietnamese name + another student in cat_1
      {
        id: "e_4",
        categoryId: "cat_1",
        awardOrder: 3,
        studentId: "INTERNAL_STU_02_SECRET",
        studentName: "Tôn Nữ Huyền Trân Công Tằng Bảo Khánh Quỳnh Anh",
        className: "11A2",
        campusId: "cs2",
        campusName: "Sky-Line International",
        awardTitle: "Giải Đặc biệt Cuộc thi Khoa học Kỹ thuật & Khởi nghiệp Sáng tạo Thanh thiếu niên",
        examName: "VISEF 2026",
        examLevel: "Quốc gia",
        presenterName: null,
        presenterTitle: null,
      },
      // Same student (stu_01) in DIFFERENT category (cat_2) -> MUST appear in cat_2 too!
      {
        id: "e_5",
        categoryId: "cat_2",
        awardOrder: 1,
        studentId: "INTERNAL_STU_01_SECRET",
        studentName: "Nguyễn Hoàng Minh Khôi",
        className: "9/1",
        campusId: "cs1",
        campusName: "Sky-Line Riverside",
        awardTitle: "Giải Nhì Độc tấu Piano cổ điển",
        examName: "Liên hoan Nghệ thuật Học sinh",
        examLevel: "Thành phố",
        presenterName: null,
        presenterTitle: null,
      },
    ],
  }
}

describe("Phân hệ Quản lý khen thưởng & Vinh danh học sinh", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("1. Cấu trúc Menu Sidebar & Xóa danh mục Tra cứu Học sinh", () => {
    it("Xóa hẳn danh mục Tra cứu Học sinh và đưa Vinh danh học sinh vào Học sinh", () => {
      expect(APP_CATEGORIES.find((c) => c.id === "STUDENT_LOOKUP")).toBeUndefined()
      const studentsCat = APP_CATEGORIES.find((c) => c.id === "STUDENTS")
      expect(studentsCat).toBeDefined()
      expect(studentsCat?.name).toBe("Học sinh")

      const rewardsMod = studentsCat?.modules.find((m) => m.code === "STUDENT_REWARDS")
      const honorsMod = studentsCat?.modules.find((m) => m.code === "STUDENT_HONORS")
      expect(rewardsMod?.href).toBe("/admin/khen-thuong")
      expect(honorsMod?.href).toBe("/admin/vinh-danh-hoc-sinh")
      expect(honorsMod?.name).toBe("Vinh danh học sinh")
    })
  })

  describe("2. Logic dựng slide dùng chung (buildHonorDeck)", () => {
    it("Sinh đúng thứ tự slide, bỏ qua hạng mục rỗng, gộp nhiều giải cùng lượt và giữ riêng lượt/hạng mục khác", () => {
      const snapshot = createSampleSnapshot()
      const deck = buildHonorDeck(snapshot, { layoutMode: "individual" })

      // Unique students = 2 (stu_01, stu_02), total awards = 5, non-empty categories = 2
      expect(deck.stats.uniqueStudents).toBe(2)
      expect(deck.stats.totalAwards).toBe(5)
      expect(deck.stats.totalCategories).toBe(2)

      // Expected slide sequence:
      // 1. cover
      // 2. category_intro (cat_1 - sortOrder 1)
      // 3. individual (stu_01, awardOrder 1 -> merged 2 awards!)
      // 4. individual (stu_01, awardOrder 2 -> separate turn!)
      // 5. individual (stu_02, awardOrder 3)
      // 6. category_presenter (cat_1 - custom presenter TS. Lê Quang Huy)
      // 7. category_intro (cat_2 - sortOrder 2)
      // 8. individual (stu_01 in cat_2)
      // 9. category_presenter (cat_2 - default presenter Đại diện Nhà trường)
      // 10. closing
      expect(deck.slides.map((s) => s.kind)).toEqual([
        "cover",
        "category_intro",
        "individual",
        "individual",
        "individual",
        "category_presenter",
        "category_intro",
        "individual",
        "category_presenter",
        "closing",
      ])

      const mergedSlide = deck.slides[2]
      expect(mergedSlide.kind).toBe("individual")
      if (mergedSlide.kind === "individual") {
        expect(mergedSlide.studentName).toBe("Nguyễn Hoàng Minh Khôi")
        expect(mergedSlide.awards).toHaveLength(2)
        expect(mergedSlide.awards[0].examName).toBe("Olympic Toán Quốc tế TIMO")
        expect(mergedSlide.awards[1].examLevel).toBe("Thành phố")
      }

      const customPresenter = deck.slides[5]
      expect(customPresenter.kind).toBe("category_presenter")
      if (customPresenter.kind === "category_presenter") {
        expect(customPresenter.isDefaultPresenter).toBe(false)
        expect(customPresenter.presenterName).toBe("TS. Lê Quang Huy")
      }

      const defaultPresenter = deck.slides[8]
      expect(defaultPresenter.kind).toBe("category_presenter")
      if (defaultPresenter.kind === "category_presenter") {
        expect(defaultPresenter.isDefaultPresenter).toBe(true)
        expect(defaultPresenter.invitationText).toContain("Đại diện Nhà trường")
      }

      // Security/Privacy: internal studentId must NEVER appear anywhere in slide JSON
      const serialized = JSON.stringify(deck.slides)
      expect(serialized).not.toContain("INTERNAL_STU_01_SECRET")
      expect(serialized).not.toContain("INTERNAL_STU_02_SECRET")
    })

    it("Hỗ trợ bố cục Theo nhóm và tự động chia trang khi vượt ngưỡng hiển thị", () => {
      const snapshot = createSampleSnapshot()
      // Add 8 students to cat_1 to force multi-page group pagination
      for (let i = 10; i < 18; i++) {
        snapshot.entries.push({
          id: `e_bulk_${i}`,
          categoryId: "cat_1",
          awardOrder: i,
          studentId: `INTERNAL_BULK_${i}`,
          studentName: `Học sinh Xuất sắc Thứ ${i} Hệ thống Sky-Line`,
          className: `8/${(i % 4) + 1}`,
          campusId: "cs1",
          campusName: "Sky-Line Riverside",
          awardTitle: "Giải Nhất Kỳ thi Sáng tạo Khoa học Công nghệ và Robotics",
          examName: "Sky-Line Robotics Cup",
          examLevel: "Hệ thống",
          presenterName: null,
          presenterTitle: null,
        })
      }

      const deck = buildHonorDeck(snapshot, { layoutMode: "group", categoryId: "cat_1" })
      const groupSlides = deck.slides.filter((s) => s.kind === "group")
      expect(groupSlides.length).toBeGreaterThanOrEqual(2)
      if (groupSlides[0].kind === "group") {
        expect(groupSlides[0].pageIndex).toBe(1)
        expect(groupSlides[0].pageTotal).toBe(groupSlides.length)
      }
      expect(JSON.stringify(deck.slides)).not.toContain("INTERNAL_BULK_")
    })
  })

  describe("3. Xuất PowerPoint .pptx (16:9, tiếng Việt chỉnh sửa được, đúng thứ tự)", () => {
    it("Tạo tệp .pptx hợp lệ cho cả 2 bố cục, mở được bằng JSZip và giữ nguyên chữ tiếng Việt chỉnh sửa được", async () => {
      const snapshot = createSampleSnapshot()

      for (const layoutMode of ["individual", "group"] as const) {
        const deck = buildHonorDeck(snapshot, { layoutMode })
        const buffer = await generateHonorPptxBuffer(deck)
        expect(buffer.byteLength).toBeGreaterThan(10_000)

        const zip = await JSZip.loadAsync(buffer)
        const presentationXml = await zip.file("ppt/presentation.xml")?.async("string")
        expect(presentationXml).toBeDefined()
        // 16:9 widescreen dimensions in EMU (12192000 x 6858000 for 13.333 x 7.5 in)
        expect(presentationXml).toContain('cx="12192000"')
        expect(presentationXml).toContain('cy="6858000"')

        const slideFiles = Object.keys(zip.files).filter((f) =>
          /^ppt\/slides\/slide\d+\.xml$/.test(f)
        )
        expect(slideFiles.length).toBe(deck.slides.length)

        // Read all slide XMLs and verify Vietnamese editable text + zero internal ID leakage
        const allXml = (
          await Promise.all(slideFiles.map((f) => zip.file(f)!.async("string")))
        ).join("\n")

        expect(allXml).toContain("Lễ Vinh danh Học sinh Tiêu biểu Học kỳ II")
        expect(allXml).toContain("Nguyễn Hoàng Minh Khôi")
        expect(allXml).toContain("Tôn Nữ Huyền Trân Công Tằng Bảo Khánh Quỳnh Anh")
        expect(allXml).toContain("Olympic Toán Quốc tế TIMO")
        expect(allXml).not.toContain("INTERNAL_STU_01_SECRET")
      }

      expect(buildHonorPptxFileName("KT-2025-2026-HK2", 2)).toBe(
        "Vinh_danh_KT-2025-2026-HK2_v2.pptx"
      )
    })
  })

  describe("4. Phân quyền theo cơ sở / KT&ĐBCL, kiểm tra phiên bản chốt và ghi nhật ký xuất", () => {
    const campusUserCtx: RewardAccessContext = {
      userId: "u_cs1",
      userEmail: "gdcs1@skylineschool.edu.vn",
      userName: "GĐCS Cơ sở 1",
      role: "GDCS",
      isAdmin: false,
      isKtdbcl: false,
      canAccessSystemScope: false,
      canReadRewards: true,
      canManageRewards: true,
      canReadHonors: true,
      canExportHonors: true,
      allowedCampusIds: ["cs1"],
    }

    const ktdbclCtx: RewardAccessContext = {
      userId: "u_ktdbcl",
      userEmail: "ktdbcl@skylineschool.edu.vn",
      userName: "Chuyên viên KT&ĐBCL",
      role: "KHAO_THI",
      isAdmin: false,
      isKtdbcl: true,
      canAccessSystemScope: true,
      canReadRewards: true,
      canManageRewards: true,
      canReadHonors: true,
      canExportHonors: true,
      allowedCampusIds: [],
    }

    it("Chặn tài khoản cơ sở truy cập đợt cơ sở khác hoặc đợt toàn hệ thống; cho phép KT&ĐBCL", () => {
      expect(canAccessRewardBatch(campusUserCtx, { scopeType: "CAMPUS", campusId: "cs1" })).toBe(true)
      expect(canAccessRewardBatch(campusUserCtx, { scopeType: "CAMPUS", campusId: "cs2" })).toBe(false)
      expect(canAccessRewardBatch(campusUserCtx, { scopeType: "SYSTEM", campusId: null })).toBe(false)
      expect(canAccessRewardBatch(ktdbclCtx, { scopeType: "SYSTEM", campusId: null })).toBe(true)
      expect(canAccessRewardBatch(ktdbclCtx, { scopeType: "CAMPUS", campusId: "cs2" })).toBe(true)
    })

    it("Preview API: trả về ready=false với đợt nháp và 403 với tài khoản khác cơ sở", async () => {
      const { GET } = await import("@/app/api/admin/honors/preview/route")

      // Draft batch
      mockResolveAccess.mockResolvedValueOnce(ktdbclCtx)
      mockResolveSnapshot.mockResolvedValueOnce({
        ok: false,
        reason: "NOT_LOCKED",
        message: "Đợt khen thưởng đang ở trạng thái nháp.",
        batch: {
          id: "rb_draft",
          batchCode: "KT-DRAFT",
          name: "Đợt nháp",
          academicYearId: "ay1",
          academicYearName: "2025-2026",
          scopeType: "CAMPUS",
          campusId: "cs1",
          campusName: "CS1",
          status: "DRAFT",
          lockedVersion: 0,
          lockedAt: null,
          lockedByName: null,
        },
      })
      const draftRes = await GET(
        new NextRequest("http://localhost/api/admin/honors/preview?batchCode=KT-DRAFT")
      )
      expect(draftRes.status).toBe(200)
      const draftJson = await draftRes.json()
      expect(draftJson.ready).toBe(false)
      expect(draftJson.reason).toBe("NOT_LOCKED")

      // Cross-campus forbidden
      mockResolveAccess.mockResolvedValueOnce(campusUserCtx)
      mockResolveSnapshot.mockResolvedValueOnce({
        ok: true,
        batch: { id: "rb_cs2", scopeType: "CAMPUS", campusId: "cs2", status: "LOCKED" },
        snapshot: createSampleSnapshot(),
      })
      const forbiddenRes = await GET(
        new NextRequest("http://localhost/api/admin/honors/preview?batchCode=KT-CS2")
      )
      expect(forbiddenRes.status).toBe(403)
    })

    it("Export API: chặn 409 khi phiên bản chốt thay đổi và ghi AuditLog khi xuất thành công", async () => {
      const { POST } = await import("@/app/api/admin/honors/export/route")
      const snapshot = createSampleSnapshot() // version = 2

      // 1. Stale version (client previewed v1, server now has v2) -> 409 Conflict
      mockResolveAccess.mockResolvedValueOnce(ktdbclCtx)
      mockResolveSnapshot.mockResolvedValueOnce({
        ok: true,
        batch: { id: snapshot.batch.id, scopeType: "SYSTEM", campusId: null, status: "LOCKED" },
        snapshot,
      })

      const conflictRes = await POST(
        new NextRequest("http://localhost/api/admin/honors/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batchId: snapshot.batch.id,
            expectedVersion: 1,
            layoutMode: "individual",
          }),
        })
      )
      expect(conflictRes.status).toBe(409)
      const conflictJson = await conflictRes.json()
      expect(conflictJson.code).toBe("VERSION_MISMATCH")
      expect(conflictJson.currentVersion).toBe(2)
      expect(mockLogActivity).not.toHaveBeenCalled()

      // 2. Valid export (expectedVersion === 2) -> 200 PPTX + AuditLog written
      mockResolveAccess.mockResolvedValueOnce(ktdbclCtx)
      mockResolveSnapshot.mockResolvedValueOnce({
        ok: true,
        batch: { id: snapshot.batch.id, scopeType: "SYSTEM", campusId: null, status: "LOCKED" },
        snapshot,
      })

      const okRes = await POST(
        new NextRequest("http://localhost/api/admin/honors/export", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            batchId: snapshot.batch.id,
            expectedVersion: 2,
            layoutMode: "group",
            categoryId: "cat_1",
          }),
        })
      )
      expect(okRes.status).toBe(200)
      expect(okRes.headers.get("Content-Type")).toContain(
        "application/vnd.openxmlformats-officedocument.presentationml.presentation"
      )
      expect(okRes.headers.get("Content-Disposition")).toContain(
        "Vinh_danh_KT-2025-2026-HK2_v2.pptx"
      )
      expect(mockLogActivity).toHaveBeenCalledTimes(1)
      expect(mockLogActivity).toHaveBeenCalledWith(
        "u_ktdbcl",
        "ktdbcl@skylineschool.edu.vn",
        "HONORS_PPTX_EXPORT",
        "RewardBatch",
        "rb_test_001",
        null,
        expect.objectContaining({
          batchCode: "KT-2025-2026-HK2",
          lockedVersion: 2,
          layoutMode: "group",
          categoryId: "cat_1",
        })
      )
    })
  })
})
