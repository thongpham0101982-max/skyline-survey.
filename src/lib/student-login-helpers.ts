/**
 * Pure helper functions for student login lookup & password matching.
 */

export function buildStudentCodeCandidates(rawCode: string): string[] {
  const trimmed = String(rawCode || '').trim()
  if (!trimmed) return []
  const set = new Set<string>([trimmed, trimmed.toUpperCase(), trimmed.toLowerCase()])
  // Many Sky-Line student codes start with "0" (e.g. 0601012440). Support input missing leading 0.
  if (/^\d{8,9}$/.test(trimmed) && !trimmed.startsWith('0')) {
    set.add(`0${trimmed}`)
  }
  return Array.from(set)
}

export function selectBestStudentRecord<
  T extends {
    status?: string | null
    academicYearId?: string | null
    academicYear?: { startDate?: Date | string | null; status?: string | null } | null
  }
>(candidates: T[], defaultYearId?: string | null): T | null {
  if (!candidates || candidates.length === 0) return null
  const sorted = [...candidates].sort((a, b) => {
    const aActive = !a.status || a.status === 'ACTIVE' ? 1 : 0
    const bActive = !b.status || b.status === 'ACTIVE' ? 1 : 0
    if (aActive !== bActive) return bActive - aActive

    const aDefault = defaultYearId && a.academicYearId === defaultYearId ? 1 : 0
    const bDefault = defaultYearId && b.academicYearId === defaultYearId ? 1 : 0
    if (aDefault !== bDefault) return bDefault - aDefault

    const aYearActive = a.academicYear?.status === 'ACTIVE' ? 1 : 0
    const bYearActive = b.academicYear?.status === 'ACTIVE' ? 1 : 0
    if (aYearActive !== bYearActive) return bYearActive - aYearActive

    const aTime = a.academicYear?.startDate ? new Date(a.academicYear.startDate).getTime() : 0
    const bTime = b.academicYear?.startDate ? new Date(b.academicYear.startDate).getTime() : 0
    return bTime - aTime
  })
  return sorted[0] || null
}

export function matchesDateOfBirthPassword(rawPassword: string, dateOfBirth?: Date | string | null): boolean {
  if (!dateOfBirth || !rawPassword) return false
  const d = new Date(dateOfBirth)
  if (Number.isNaN(d.getTime())) return false

  const formats = new Set<string>()
  const addFormats = (day: number, month: number, year: number) => {
    const dd = String(day).padStart(2, '0')
    const mm = String(month).padStart(2, '0')
    const yyyy = String(year)
    formats.add(`${dd}${mm}${yyyy}`)
    formats.add(`${dd}-${mm}-${yyyy}`)
    formats.add(`${dd}/${mm}/${yyyy}`)
  }

  // UTC calendar date
  addFormats(d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCFullYear())

  // Vietnam timezone (+07:00) calendar date
  const vnTime = new Date(d.getTime() + 7 * 60 * 60 * 1000)
  addFormats(vnTime.getUTCDate(), vnTime.getUTCMonth() + 1, vnTime.getUTCFullYear())

  return formats.has(rawPassword)
}
