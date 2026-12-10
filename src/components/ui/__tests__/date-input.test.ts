import { describe, it, expect } from "vitest"
import {
  isValidCalendarDate,
  isoToDisplayDate,
  displayToIsoDate,
  formatDateTyping,
  isoToDisplayDateTime,
  displayToIsoDateTime,
  formatDateTimeTyping,
  splitWrapperClasses,
} from "../date-input"

describe("date-input pure helpers (dd/mm/yyyy)", () => {
  describe("isValidCalendarDate", () => {
    it("accepts valid dates including leap years", () => {
      expect(isValidCalendarDate(9, 12, 2026)).toBe(true)
      expect(isValidCalendarDate(29, 2, 2024)).toBe(true)
      expect(isValidCalendarDate(31, 12, 2026)).toBe(true)
    })

    it("rejects impossible calendar dates", () => {
      expect(isValidCalendarDate(29, 2, 2026)).toBe(false)
      expect(isValidCalendarDate(31, 4, 2026)).toBe(false)
      expect(isValidCalendarDate(32, 1, 2026)).toBe(false)
      expect(isValidCalendarDate(1, 13, 2026)).toBe(false)
      expect(isValidCalendarDate(0, 5, 2026)).toBe(false)
    })
  })

  describe("isoToDisplayDate / displayToIsoDate", () => {
    it("converts ISO YYYY-MM-DD to dd/mm/yyyy", () => {
      expect(isoToDisplayDate("2026-12-09")).toBe("09/12/2026")
      expect(isoToDisplayDate("2027-01-04")).toBe("04/01/2027")
      expect(isoToDisplayDate("2026-12-31T10:30:00Z")).toBe("31/12/2026")
      expect(isoToDisplayDate("")).toBe("")
      expect(isoToDisplayDate(null)).toBe("")
    })

    it("parses dd/mm/yyyy (and flexible separators / pasted ISO) to YYYY-MM-DD", () => {
      expect(displayToIsoDate("09/12/2026")).toBe("2026-12-09")
      expect(displayToIsoDate("9/12/2026")).toBe("2026-12-09")
      expect(displayToIsoDate("04-01-2027")).toBe("2027-01-04")
      expect(displayToIsoDate("04.01.2027")).toBe("2027-01-04")
      expect(displayToIsoDate("2026-12-09")).toBe("2026-12-09")
      expect(displayToIsoDate("")).toBe("")
    })

    it("returns null for invalid or incomplete date strings", () => {
      expect(displayToIsoDate("31/02/2026")).toBeNull()
      expect(displayToIsoDate("09/13/2026")).toBeNull()
      expect(displayToIsoDate("09/12")).toBeNull()
      expect(displayToIsoDate("abc")).toBeNull()
    })
  })

  describe("formatDateTyping", () => {
    it("auto-inserts slashes while typing digits", () => {
      expect(formatDateTyping("0", "")).toBe("0")
      expect(formatDateTyping("09", "0")).toBe("09/")
      expect(formatDateTyping("09/12", "09/1")).toBe("09/12/")
      expect(formatDateTyping("09122026", "")).toBe("09/12/2026")
    })

    it("pads single-digit day/month when user presses slash", () => {
      expect(formatDateTyping("9/", "9")).toBe("09/")
      expect(formatDateTyping("09/5/", "09/5")).toBe("09/05/")
    })

    it("supports backspacing over a trailing slash", () => {
      expect(formatDateTyping("09", "09/")).toBe("09")
      expect(formatDateTyping("09/12", "09/12/")).toBe("09/12")
    })

    it("converts pasted ISO YYYY-MM-DD immediately to dd/mm/yyyy", () => {
      expect(formatDateTyping("2026-12-09", "")).toBe("09/12/2026")
    })
  })

  describe("isoToDisplayDateTime / displayToIsoDateTime / formatDateTimeTyping", () => {
    it("converts ISO datetime to dd/mm/yyyy HH:mm and back", () => {
      expect(isoToDisplayDateTime("2026-12-09T14:30")).toBe("09/12/2026 14:30")
      expect(displayToIsoDateTime("09/12/2026 14:30")).toBe("2026-12-09T14:30")
      expect(displayToIsoDateTime("9/12/2026 8:05")).toBe("2026-12-09T08:05")
      expect(displayToIsoDateTime("2026-12-09T14:30")).toBe("2026-12-09T14:30")
      expect(displayToIsoDateTime("09/12/2026 25:00")).toBeNull()
    })

    it("auto-formats datetime digits while typing", () => {
      expect(formatDateTimeTyping("091220261430", "")).toBe("09/12/2026 14:30")
      expect(formatDateTimeTyping("2026-12-09T08:45", "")).toBe("09/12/2026 08:45")
    })
  })

  describe("splitWrapperClasses", () => {
    it("moves width/flex/margin classes to wrapper and keeps visual classes on input", () => {
      const res = splitWrapperClasses("w-36 sm:w-44 mt-1 px-2 py-1.5 rounded-lg border border-slate-300 text-xs")
      expect(res.wrapperClasses).toBe("w-36 sm:w-44 mt-1")
      expect(res.inputClasses).toBe("px-2 py-1.5 rounded-lg border border-slate-300 text-xs")
    })

    it("defaults wrapper to w-full when no width class is provided", () => {
      const res = splitWrapperClasses("px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white")
      expect(res.wrapperClasses).toBe("w-full")
      expect(res.inputClasses).toBe("px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white")
    })
  })
})
