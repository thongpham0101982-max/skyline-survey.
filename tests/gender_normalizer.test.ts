import { describe, it, expect } from "vitest"
import {
  normalizeGenderValue,
  extractGenderFromRow,
  parseExcelDateToIso,
} from "@/lib/genderNormalizer"

describe("genderNormalizer — chuẩn hóa giới tính và ngày sinh khi import Excel", () => {
  describe("normalizeGenderValue", () => {
    it("chuẩn hóa đúng các biến thể Nữ", () => {
      expect(normalizeGenderValue("Nữ")).toBe("Nữ")
      expect(normalizeGenderValue("nữ")).toBe("Nữ")
      expect(normalizeGenderValue("Nu")).toBe("Nữ")
      expect(normalizeGenderValue("NU")).toBe("Nữ")
      expect(normalizeGenderValue("Female")).toBe("Nữ")
      expect(normalizeGenderValue("F")).toBe("Nữ")
      expect(normalizeGenderValue("Bé gái")).toBe("Nữ")
    })

    it("chuẩn hóa đúng các biến thể Nam và Khác", () => {
      expect(normalizeGenderValue("Nam")).toBe("Nam")
      expect(normalizeGenderValue("nam")).toBe("Nam")
      expect(normalizeGenderValue("Male")).toBe("Nam")
      expect(normalizeGenderValue("M")).toBe("Nam")
      expect(normalizeGenderValue("Bé trai")).toBe("Nam")
      expect(normalizeGenderValue("Khác")).toBe("Khác")
      expect(normalizeGenderValue("other")).toBe("Khác")
    })

    it("trả về null khi trống hoặc không xác định (tuyệt đối không ép thành Nam)", () => {
      expect(normalizeGenderValue("")).toBeNull()
      expect(normalizeGenderValue("   ")).toBeNull()
      expect(normalizeGenderValue(null)).toBeNull()
      expect(normalizeGenderValue(undefined)).toBeNull()
      expect(normalizeGenderValue("—")).toBeNull()
      expect(normalizeGenderValue("-")).toBeNull()
      expect(normalizeGenderValue("Chưa cập nhật")).toBeNull()
    })
  })

  describe("extractGenderFromRow", () => {
    it("nhận diện các cột tường minh: Giới tính, GT, Phái, Giới, Gender", () => {
      expect(extractGenderFromRow({ "Giới tính": "Nữ" })).toBe("Nữ")
      expect(extractGenderFromRow({ "GT": "Nữ" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Phái": "Nu" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Giới": "Nam" })).toBe("Nam")
      expect(extractGenderFromRow({ "Gender": "Female" })).toBe("Nữ")
    })

    it("trả về null nếu cột Giới tính trống hoặc không có cột giới tính", () => {
      expect(extractGenderFromRow({ "Mã HS": "0601050463", "Họ và tên": "Nguyễn Thục Anh" })).toBeNull()
      expect(extractGenderFromRow({ "Giới tính": "" })).toBeNull()
      expect(extractGenderFromRow({ "GT": "   " })).toBeNull()
    })

    it("nhận diện định dạng VNEdu có cột Nữ đánh dấu x / X / ✓ / 1", () => {
      expect(extractGenderFromRow({ "Họ và tên": "Nguyễn Thục Anh", "Nữ": "x" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Họ và tên": "Huỳnh Hà My", "Nữ": "X" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Họ và tên": "Bùi Tuệ Nhi", "Nữ": "✓" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Họ và tên": "Phan Bảo Hân", "Nữ": "✔" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Họ và tên": "Ngô Gia Linh", "Nữ": 1 })).toBe("Nữ")
      expect(extractGenderFromRow({ "Họ và tên": "Đỗ Nistor Castiel", "Nữ": "" })).toBe("Nam")
    })

    it("xử lý an toàn khi file có đồng thời cả 2 cột checkbox Nam và Nữ", () => {
      expect(extractGenderFromRow({ "Nam": "", "Nữ": "x" })).toBe("Nữ")
      expect(extractGenderFromRow({ "Nam": "x", "Nữ": "" })).toBe("Nam")
      expect(extractGenderFromRow({ "Nam": "", "Nữ": "" })).toBeNull()
    })
  })

  describe("parseExcelDateToIso", () => {
    it("chuyển đổi ngày DD/MM/YYYY, YYYY-MM-DD và số serial Excel sang UTC midnight ISO", () => {
      expect(parseExcelDateToIso("18/11/2019")).toBe("2019-11-18T00:00:00.000Z")
      expect(parseExcelDateToIso("5/4/2019")).toBe("2019-04-05T00:00:00.000Z")
      expect(parseExcelDateToIso("2019-11-18")).toBe("2019-11-18T00:00:00.000Z")
      expect(parseExcelDateToIso(43787)).toBe("2019-11-18T00:00:00.000Z")
      expect(parseExcelDateToIso("")).toBeNull()
      expect(parseExcelDateToIso("—")).toBeNull()
    })
  })
})
