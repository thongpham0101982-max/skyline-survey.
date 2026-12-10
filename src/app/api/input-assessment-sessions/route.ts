import { NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { formatStandardBatchName } from "@/lib/batchNaming"
import { assertActiveUsers } from "@/lib/active-teacher-guard"

export async function GET(req: Request) {
  try {
    const session = await auth()
    const user = session?.user as any
    const isGDCS = user?.role === "GDCS"
    const allowedCampusIds: string[] = user?.campusIds || []

    const { searchParams } = new URL(req.url)
    const academicYearId = searchParams.get("academicYearId")
    const campusId = searchParams.get("campusId")
    const periodId = searchParams.get("periodId")
    const batchId = searchParams.get("batchId")
    const sessionType = searchParams.get("sessionType")
    const status = searchParams.get("status")
    const date = searchParams.get("date") // YYYY-MM-DD

    const where: any = {}

    if (academicYearId) {
      where.academicYearId = academicYearId
    }

    if (isGDCS && allowedCampusIds.length > 0) {
      if (campusId && allowedCampusIds.includes(campusId)) {
        where.campusId = campusId
      } else {
        where.campusId = { in: allowedCampusIds }
      }
    } else if (campusId && campusId !== "all") {
      where.campusId = campusId
    }

    if (periodId && periodId !== "all") {
      where.periodId = periodId
    }

    if (batchId && batchId !== "all") {
      if (batchId === "null") {
        where.batchId = null
      } else {
        where.batchId = batchId
      }
    }

    if (sessionType && sessionType !== "all") {
      where.sessionType = sessionType
    }

    if (status && status !== "all") {
      where.status = status
    }

    if (date) {
      const startOfDay = new Date(`${date}T00:00:00.000Z`)
      const endOfDay = new Date(`${date}T23:59:59.999Z`)
      where.sessionDate = {
        gte: startOfDay,
        lte: endOfDay,
      }
    }

    const sessions = await (prisma as any).inputAssessmentSession.findMany({
      where,
      include: {
        campus: {
          select: { id: true, campusCode: true, campusName: true }
        },
        academicYear: {
          select: { id: true, name: true }
        },
        period: {
          select: { id: true, code: true, name: true }
        },
        batch: {
          select: {
            id: true,
            batchNumber: true,
            name: true,
            status: true,
            InputAssessmentTeacherAssignment: {
              include: {
                user: { select: { id: true, fullName: true, email: true } },
                subject: { select: { id: true, code: true, name: true } }
              }
            }
          }
        },
        examiners: {
          include: {
            user: {
              select: { id: true, fullName: true, email: true, role: true }
            }
          }
        },
        studentSessions: {
          include: {
            student: {
              select: {
                id: true,
                studentCode: true,
                fullName: true,
                gender: true,
                dateOfBirth: true,
                className: true,
                grade: true,
                admissionCriteria: true,
                surveySystem: true,
                surveyFormType: true,
                oldSchoolName: true,
                oldSchoolType: true,
                targetType: true,
                kqHocTap: true,
                kqRenLuyen: true,
                periodId: true,
                batchId: true,
                admissionCampus: true,
                registeredCampus: true,
                admissionResult: true,
                isAbsent: true,
                scores: {
                  select: { id: true, subjectId: true, scores: true }
                }
              }
            }
          }
        }
      },
      orderBy: [
        { sessionDate: "desc" },
        { startTime: "asc" }
      ]
    })

    // Đồng bộ tự động các Phiên / Lịch ca thi cũ khi Đợt khảo sát (hoặc toàn bộ kỳ Khảo sát lẻ) đã chuyển sang Hoàn thành
    try {
      const scheduledLeSessions = sessions.filter((s: any) => s.status === "SCHEDULED" && (s.sessionType === "LE" || s.batch?.status === "COMPLETED"))
      if (scheduledLeSessions.length > 0) {
        const yearIds = Array.from(new Set(scheduledLeSessions.map((s: any) => s.academicYearId).filter(Boolean))) as string[]
        const kslPeriods = yearIds.length > 0
          ? await prisma.inputAssessmentPeriod.findMany({
              where: {
                academicYearId: { in: yearIds },
                OR: [{ name: { contains: "Khảo sát lẻ" } }, { name: { contains: "lẻ" } }]
              },
              include: {
                batches: { select: { id: true, name: true, status: true } }
              }
            })
          : []

        const idsToComplete: string[] = []
        for (const s of scheduledLeSessions) {
          if (s.batch?.status === "COMPLETED") {
            s.status = "COMPLETED"
            idsToComplete.push(s.id)
            continue
          }
          const kslP = kslPeriods.find((p: any) => p.academicYearId === s.academicYearId)
          if (kslP && Array.isArray(kslP.batches) && kslP.batches.length > 0) {
            const matchedBatch = kslP.batches.find((b: any) => b.name && s.name && (b.name.includes(s.name) || s.name.includes(b.name)))
            const allCompleted = kslP.batches.every((b: any) => b.status === "COMPLETED")
            if (matchedBatch) {
              if (!s.batchId) {
                await (prisma as any).inputAssessmentSession.update({
                  where: { id: s.id },
                  data: { batchId: matchedBatch.id, periodId: kslP.id, ...(matchedBatch.status === "COMPLETED" ? { status: "COMPLETED" } : {}) }
                })
                s.batchId = matchedBatch.id
                s.periodId = kslP.id
              }
              if (matchedBatch.status === "COMPLETED") {
                s.status = "COMPLETED"
              }
            } else if (allCompleted && s.sessionType === "LE") {
              s.status = "COMPLETED"
              idsToComplete.push(s.id)
            }
          }
        }
        if (idsToComplete.length > 0) {
          await (prisma as any).inputAssessmentSession.updateMany({
            where: { id: { in: idsToComplete } },
            data: { status: "COMPLETED" }
          })
        }
      }
    } catch (syncErr) {
      console.error("Reconcile session status error:", syncErr)
    }

    return NextResponse.json(sessions)
  } catch (error: any) {
    console.error("GET /api/input-assessment-sessions error:", error)
    return NextResponse.json({ error: error.message || "Lỗi máy chủ" }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth()
    const user = session?.user as any
    const body = await req.json()

    const {
      sessionCode,
      name,
      sessionDate,
      startTime,
      endTime,
      room,
      campusId,
      academicYearId,
      periodId,
      batchId,
      maxCapacity = 30,
      sessionType = "LE",
      status = "SCHEDULED",
      notes,
      examinerUserIds = [], // string[] or { userId, role, subjectCode }[]
      studentIds = [] // string[]
    } = body

    if (!name || !sessionDate || !campusId || !academicYearId) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ Tên phiên, Ngày khảo sát, Cơ sở và Năm học." },
        { status: 400 }
      )
    }

    if (Array.isArray(examinerUserIds) && examinerUserIds.length > 0) {
      const ids = examinerUserIds.map((e: any) => (typeof e === "string" ? e : e?.userId))
      const activeCheck = await assertActiveUsers(ids)
      if (!activeCheck.ok) {
        return NextResponse.json({ error: activeCheck.error }, { status: 400 })
      }
    }

    // Auto-generate sessionCode if missing
    let finalCode = sessionCode
    if (!finalCode) {
      const dateStr = new Date(sessionDate).toISOString().slice(0, 10).replace(/-/g, "")
      const randSuffix = Math.floor(1000 + Math.random() * 9000)
      finalCode = `SES-${dateStr}-${randSuffix}`
    }

    // Auto-create Batch if batchId === "AUTO_CREATE" and periodId is provided
    let effectiveBatchId = batchId && batchId !== "AUTO_CREATE" ? batchId : null
    if (batchId === "AUTO_CREATE" && periodId) {
      const [periodObj, campusObj] = await Promise.all([
        (prisma as any).inputAssessmentPeriod.findUnique({
          where: { id: periodId },
          include: { batches: { select: { batchNumber: true } } }
        }),
        (prisma as any).campus.findUnique({
          where: { id: campusId },
          select: { campusCode: true, campusName: true }
        })
      ])
      if (periodObj) {
        const nums = (periodObj.batches || [])
          .map((b: any) => Number(b.batchNumber))
          .filter((n: number) => !isNaN(n) && n > 0)
        const nextBatchNumber = nums.length > 0 ? Math.max(...nums) + 1 : 1
        const dObj = new Date(sessionDate)
        const scientificBatchName = formatStandardBatchName({
          campusCode: campusObj?.campusCode,
          campusName: campusObj?.campusName || "CS1",
          periodName: periodObj.name,
          periodCode: periodObj.code,
          batchNumber: nextBatchNumber,
          startDate: dObj,
          endDate: dObj,
          note: name
        })
        const createdBatch = await (prisma as any).inputAssessmentBatch.create({
          data: {
            periodId,
            batchNumber: nextBatchNumber,
            name: scientificBatchName,
            startDate: dObj,
            endDate: dObj,
            campusId,
            assignedUserId: user?.id || null,
            status: "ACTIVE"
          }
        })
        effectiveBatchId = createdBatch.id
      }
    }

    const createdSession = await (prisma as any).inputAssessmentSession.create({
      data: {
        sessionCode: finalCode,
        name,
        sessionDate: new Date(sessionDate),
        startTime: startTime || null,
        endTime: endTime || null,
        room: room || null,
        campusId,
        academicYearId,
        periodId: periodId || null,
        batchId: effectiveBatchId || null,
        maxCapacity: parseInt(maxCapacity, 10) || 30,
        sessionType,
        status,
        notes: notes || null,
        createdById: user?.id || null,
        examiners: {
          create: examinerUserIds.map((item: any) => {
            if (typeof item === "string") {
              return { userId: item, role: "EXAMINER" }
            }
            return {
              userId: item.userId,
              role: item.role || "EXAMINER",
              subjectCode: item.subjectCode || null
            }
          })
        },
        studentSessions: {
          create: studentIds.map((stId: string, idx: number) => ({
            studentId: stId,
            seatNumber: `SBD-${(idx + 1).toString().padStart(2, "0")}`,
            status: "ASSIGNED"
          }))
        }
      },
      include: {
        campus: true,
        academicYear: true,
        examiners: { include: { user: true } },
        studentSessions: { include: { student: true } }
      }
    })

    return NextResponse.json(createdSession, { status: 201 })
  } catch (error: any) {
    console.error("POST /api/input-assessment-sessions error:", error)
    if (error.code === "P2002") {
      return NextResponse.json({ error: "Mã phiên khảo sát đã tồn tại." }, { status: 409 })
    }
    return NextResponse.json({ error: error.message || "Lỗi tạo phiên khảo sát." }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  try {
    const session = await auth()
    const user = session?.user as any
    const body = await req.json()
    const { id, data, addStudentIds = [], removeStudentIds = [], examiners = null } = body

    if (!id) {
      return NextResponse.json({ error: "Thiếu ID phiên khảo sát." }, { status: 400 })
    }

    const updateData: any = {}
    if (data) {
      if (data.name !== undefined) updateData.name = data.name
      if (data.sessionDate !== undefined) updateData.sessionDate = new Date(data.sessionDate)
      if (data.startTime !== undefined) updateData.startTime = data.startTime
      if (data.endTime !== undefined) updateData.endTime = data.endTime
      if (data.room !== undefined) updateData.room = data.room
      if (data.campusId !== undefined) updateData.campusId = data.campusId
      if (data.academicYearId !== undefined) updateData.academicYearId = data.academicYearId
      if (data.periodId !== undefined) updateData.periodId = data.periodId || null
      if (data.batchId !== undefined) updateData.batchId = data.batchId || null
      if (data.maxCapacity !== undefined) updateData.maxCapacity = parseInt(data.maxCapacity, 10)
      if (data.sessionType !== undefined) updateData.sessionType = data.sessionType
      if (data.status !== undefined) updateData.status = data.status
      if (data.notes !== undefined) updateData.notes = data.notes
    }

    // Process update in transaction
    await (prisma as any).$transaction(async (tx: any) => {
      if (Object.keys(updateData).length > 0) {
        await tx.inputAssessmentSession.update({
          where: { id },
          data: updateData
        })
      }

      // Add students
      if (addStudentIds.length > 0) {
        const targetSess = await tx.inputAssessmentSession.findUnique({
          where: { id },
          select: { periodId: true, batchId: true }
        })
        for (const stId of addStudentIds) {
          await tx.inputAssessmentStudentSession.upsert({
            where: {
              sessionId_studentId: {
                sessionId: id,
                studentId: stId
              }
            },
            create: {
              sessionId: id,
              studentId: stId,
              status: "ASSIGNED"
            },
            update: {}
          })
          if (targetSess?.periodId || targetSess?.batchId) {
            const stUpdate: any = {}
            if (targetSess.periodId) stUpdate.periodId = targetSess.periodId
            if (targetSess.batchId) stUpdate.batchId = targetSess.batchId
            await tx.inputAssessmentStudent.update({
              where: { id: stId },
              data: stUpdate
            })
          }
        }
      }

      // Remove students
      if (removeStudentIds.length > 0) {
        await tx.inputAssessmentStudentSession.deleteMany({
          where: {
            sessionId: id,
            studentId: { in: removeStudentIds }
          }
        })
      }

      // Replace examiners if provided
      if (Array.isArray(examiners)) {
        if (examiners.length > 0) {
          const ids = examiners.map((e: any) => (typeof e === "string" ? e : e?.userId))
          const activeCheck = await assertActiveUsers(ids)
          if (!activeCheck.ok) {
            throw new Error(activeCheck.error)
          }
        }
        await tx.inputAssessmentSessionExaminer.deleteMany({
          where: { sessionId: id }
        })
        if (examiners.length > 0) {
          await tx.inputAssessmentSessionExaminer.createMany({
            data: examiners.map((e: any) => ({
              sessionId: id,
              userId: typeof e === "string" ? e : e.userId,
              role: typeof e === "string" ? "EXAMINER" : (e.role || "EXAMINER"),
              subjectCode: typeof e === "string" ? null : (e.subjectCode || null)
            }))
          })
        }
      }
    })

    const updated = await (prisma as any).inputAssessmentSession.findUnique({
      where: { id },
      include: {
        campus: true,
        academicYear: true,
        period: true,
        batch: true,
        examiners: { include: { user: true } },
        studentSessions: {
          include: {
            student: {
              include: {
                scores: true
              }
            }
          }
        }
      }
    })

    return NextResponse.json(updated)
  } catch (error: any) {
    console.error("PUT /api/input-assessment-sessions error:", error)
    return NextResponse.json({ error: error.message || "Lỗi cập nhật phiên khảo sát." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  try {
    const authSession = await auth()
    if (!authSession?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const role = String((authSession.user as any)?.role || "").toUpperCase().trim()
    if (["PARENT", "STUDENT"].includes(role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const { searchParams } = new URL(req.url)
    const id = searchParams.get("id")

    if (!id) {
      return NextResponse.json({ error: "Thiếu ID phiên khảo sát." }, { status: 400 })
    }

    // Check if session has students with scores
    const session = await (prisma as any).inputAssessmentSession.findUnique({
      where: { id },
      include: {
        studentSessions: {
          include: {
            student: {
              include: { scores: true }
            }
          }
        }
      }
    })

    if (!session) {
      return NextResponse.json({ error: "Phiên khảo sát không tồn tại." }, { status: 404 })
    }

    const hasScores = session.studentSessions.some((ss: any) => ss.student?.scores?.length > 0)
    if (hasScores) {
      return NextResponse.json(
        { error: "Phiên khảo sát này đã có học sinh nhập điểm. Không thể xóa để bảo toàn dữ liệu." },
        { status: 400 }
      )
    }

    await (prisma as any).inputAssessmentSession.delete({
      where: { id }
    })

    return NextResponse.json({ success: true, message: "Đã xóa phiên khảo sát thành công." })
  } catch (error: any) {
    console.error("DELETE /api/input-assessment-sessions error:", error)
    return NextResponse.json({ error: error.message || "Lỗi xóa phiên khảo sát." }, { status: 500 })
  }
}
