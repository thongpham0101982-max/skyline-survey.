import { describe, it, expect, vi, beforeEach } from "vitest"

const mockAuth = vi.fn()

vi.mock("@/lib/auth", () => ({
  auth: () => mockAuth(),
}))

vi.mock("@/lib/db", () => ({
  prisma: {
    auditLog: { create: vi.fn().mockResolvedValue({}) },
  },
}))

import { getResolvedAuthContext } from "@/lib/security-guard"
import { campusFilter, type AdminSession } from "@/lib/session"
import { requireApiAccess } from "@/lib/rbac-utils"

describe("P0 Security & RBAC Hardening", () => {
  beforeEach(() => {
    mockAuth.mockReset()
  })

  it("getResolvedAuthContext resolves campusIds from session.user when allowedCampusIds is absent", async () => {
    mockAuth.mockResolvedValue({
      user: {
        id: "u_gdcs_1",
        email: "gdcs.cs1@skylineschool.edu.vn",
        role: "GDCS",
        campusIds: ["campus_cs1"],
      },
    })

    const ctx = await getResolvedAuthContext()
    expect(ctx).not.toBeNull()
    expect(ctx?.isGDCS).toBe(true)
    expect(ctx?.allowedCampusIds).toEqual(["campus_cs1"])
  })

  it("campusFilter fails closed for GĐCS with no assigned campuses and scopes properly when assigned", () => {
    const baseSession: AdminSession = {
      userId: "u_gdcs_1",
      role: "GDCS",
      positions: ["GĐCS"],
      isFullAccess: false,
      isSuperAdmin: false,
      isHeadOfAcademic: false,
      isTBP: false,
      isTTCM: false,
      isGDCS: true,
      allowedCampusIds: [],
      managedDivisions: [],
      managedDepartmentIds: [],
    }

    // Fail-closed when GĐCS has 0 assigned campuses
    expect(campusFilter("campusId", baseSession)).toEqual({
      campusId: { in: ["__NO_CAMPUS_ASSIGNED__"] },
    })

    // Scoped to assigned campus
    expect(
      campusFilter("campusId", { ...baseSession, allowedCampusIds: ["campus_cs1"] })
    ).toEqual({
      campusId: { in: ["campus_cs1"] },
    })

    // Full access bypasses campus filter
    expect(
      campusFilter("campusId", { ...baseSession, isFullAccess: true, isSuperAdmin: true })
    ).toEqual({})
  })

  it("requireApiAccess enforces 401 unauthenticated, 403 for PARENT on staffOnly, and 200 for allowed roles", async () => {
    // 1. Unauthenticated
    mockAuth.mockResolvedValue(null)
    const unauth = await requireApiAccess({ staffOnly: true })
    expect(unauth.ok).toBe(false)
    if (!unauth.ok) expect(unauth.response.status).toBe(401)

    // 2. Parent accessing staffOnly route
    mockAuth.mockResolvedValue({
      user: { id: "u_parent_1", role: "PARENT" },
    })
    const parentRes = await requireApiAccess({ staffOnly: true })
    expect(parentRes.ok).toBe(false)
    if (!parentRes.ok) expect(parentRes.response.status).toBe(403)

    // 3. Teacher allowed on staffOnly, denied on KTDBCL-only
    mockAuth.mockResolvedValue({
      user: { id: "u_teacher_1", role: "TEACHER" },
    })
    const staffOk = await requireApiAccess({ staffOnly: true })
    expect(staffOk.ok).toBe(true)

    const ktdbclDenied = await requireApiAccess({ allowKtdbcl: true })
    expect(ktdbclDenied.ok).toBe(false)
    if (!ktdbclDenied.ok) expect(ktdbclDenied.response.status).toBe(403)

    // 4. KT&ĐBCL allowed
    mockAuth.mockResolvedValue({
      user: { id: "u_kt_1", role: "KHAO_THI" },
    })
    const ktdbclOk = await requireApiAccess({ allowKtdbcl: true })
    expect(ktdbclOk.ok).toBe(true)
  })
})
