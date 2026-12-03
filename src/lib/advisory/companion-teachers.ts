import { prisma } from "@/lib/db"

export interface ClassSubjectTeacherOption {
  optionKey: string
  teacherId: string
  teacherCode: string
  teacherName: string
  teacherEmail: string
  subjectId: string
  subjectCode: string
  subjectName: string
  source: "MOET" | "SPECIAL" | "CTQT" | "CLASS_ASSIGN" | "CAMPUS_FALLBACK"
  companionType: "GVBM"
}

export interface TlhnTeacherOption {
  id: string
  teacherId: string
  teacherCode: string
  name: string
  teacherName: string
  email: string
  teacherEmail: string
  roleLabel: string
  departmentName: string
  isTlhnSpecialist: boolean
}

const CTQT_SUBJECT_LABELS: Record<string, string> = {
  ENG: "Tiếng Anh CTQT (ENG)",
  MATH: "Toán CTQT (MATH)",
  SCI: "Khoa học CTQT (SCI)",
  GLOBAL_STUDIES: "Global Studies",
  AE: "Academic English (AE)",
  IELTS: "IELTS",
  AR: "Accelerated Reader (AR)",
  CORE_COMP: "Năng lực cốt lõi (Core Comp)"
}

/**
 * Lấy danh sách GVBM theo phân công giảng dạy của lớp
 * (Tổng hợp từ TeachingAssignment [MOET], SpecialTeachingAssignment [Môn đặc thù],
 * CtqtTeachingAssignment [CTQT]; fallback sang TeacherClassAssignment / GV cơ sở nếu lớp chưa nhập PCGD).
 */
export async function getClassSubjectTeachers(classId: string): Promise<ClassSubjectTeacherOption[]> {
  if (!classId) return []

  const pAny = prisma as any
  const [moetAssigns, specialAssigns, ctqtAssigns] = await Promise.all([
    prisma.teachingAssignment
      .findMany({
        where: { classId },
        include: {
          teacher: {
            select: {
              id: true,
              teacherCode: true,
              teacherName: true,
              email: true,
              status: true,
              user: { select: { email: true } }
            }
          },
          subject: {
            select: {
              id: true,
              subjectCode: true,
              subjectName: true
            }
          }
        }
      })
      .catch(() => []),
    pAny.specialTeachingAssignment
      ?.findMany({
        where: { classId, status: "ACTIVE" },
        include: {
          teacher: {
            select: {
              id: true,
              teacherCode: true,
              teacherName: true,
              email: true,
              status: true,
              user: { select: { email: true } }
            }
          },
          subject: {
            select: {
              id: true,
              code: true,
              name: true
            }
          }
        }
      })
      .catch(() => []) || [],
    pAny.ctqtTeachingAssignment
      ?.findMany({
        where: { classId, status: "ACTIVE" },
        include: {
          primaryTeacher: {
            select: {
              id: true,
              teacherCode: true,
              teacherName: true,
              email: true,
              status: true,
              user: { select: { email: true } }
            }
          },
          delegatedTeacher: {
            select: {
              id: true,
              teacherCode: true,
              teacherName: true,
              email: true,
              status: true,
              user: { select: { email: true } }
            }
          }
        }
      })
      .catch(() => []) || []
  ])

  const result: ClassSubjectTeacherOption[] = []
  const seen = new Set<string>()

  const pushTeacher = (
    teacher: any,
    subjectId: string,
    subjectCode: string,
    subjectName: string,
    source: ClassSubjectTeacherOption["source"]
  ) => {
    if (!teacher || !teacher.id) return
    if (teacher.status && String(teacher.status).toUpperCase() === "INACTIVE") return
    const subKey = subjectId || subjectCode || subjectName || "GENERAL"
    const optionKey = `${teacher.id}__${subKey}`
    if (seen.has(optionKey)) return
    seen.add(optionKey)

    result.push({
      optionKey,
      teacherId: teacher.id,
      teacherCode: teacher.teacherCode || "",
      teacherName: teacher.teacherName || "Giáo viên",
      teacherEmail: teacher.email || teacher.user?.email || "",
      subjectId: subjectId || "",
      subjectCode: subjectCode || "",
      subjectName: subjectName || "Bộ môn giảng dạy",
      source,
      companionType: "GVBM"
    })
  }

  for (const a of moetAssigns) {
    pushTeacher(
      a.teacher,
      a.subject?.id || a.subjectId || "",
      a.subject?.subjectCode || "",
      a.subject?.subjectName || "Bộ môn giảng dạy",
      "MOET"
    )
  }

  for (const a of specialAssigns) {
    pushTeacher(
      a.teacher,
      a.subject?.id || a.subjectId || "",
      a.subject?.code || "",
      a.subject?.name || "Môn đặc thù Sky-Line",
      "SPECIAL"
    )
  }

  for (const a of ctqtAssigns) {
    const code = String(a.subjectCode || "").toUpperCase()
    const label = CTQT_SUBJECT_LABELS[code] || `CTQT (${code || "Quốc tế"})`
    if (a.primaryTeacher) {
      pushTeacher(a.primaryTeacher, `CTQT_${code}`, code, label, "CTQT")
    }
    if (a.delegatedTeacher) {
      pushTeacher(a.delegatedTeacher, `CTQT_${code}`, code, `${label} — GVTA`, "CTQT")
    }
  }

  // Fallback 1: TeacherClassAssignment nếu lớp chưa nhập phân công giảng dạy bộ môn
  if (result.length === 0) {
    const classAssigns = await prisma.teacherClassAssignment
      .findMany({
        where: { classId, status: "ACTIVE" },
        include: {
          teacher: {
            select: {
              id: true,
              teacherCode: true,
              teacherName: true,
              email: true,
              status: true,
              mainSubjectRel: { select: { id: true, subjectCode: true, subjectName: true } },
              user: { select: { email: true } }
            }
          }
        }
      })
      .catch(() => [])

    for (const a of classAssigns) {
      pushTeacher(
        a.teacher,
        a.teacher?.mainSubjectRel?.id || "",
        a.teacher?.mainSubjectRel?.subjectCode || "",
        a.teacher?.mainSubjectRel?.subjectName || a.roleInClass || "Giáo viên phụ trách lớp",
        "CLASS_ASSIGN"
      )
    }
  }

  // Fallback 2: Nếu vẫn trống (năm học mới chưa nhập PCGD), lấy danh sách GV đang hoạt động cùng cơ sở
  if (result.length === 0) {
    const cls = await prisma.class
      .findUnique({ where: { id: classId }, select: { campusId: true } })
      .catch(() => null)
    if (cls?.campusId) {
      const campusTeachers = await prisma.teacher
        .findMany({
          where: { campusId: cls.campusId, status: "ACTIVE" },
          include: {
            mainSubjectRel: { select: { id: true, subjectCode: true, subjectName: true } },
            departmentRel: { select: { name: true } },
            user: { select: { email: true } }
          },
          orderBy: { teacherName: "asc" },
          take: 200
        })
        .catch(() => [])

      for (const t of campusTeachers) {
        pushTeacher(
          t,
          t.mainSubjectRel?.id || "",
          t.mainSubjectRel?.subjectCode || "",
          t.mainSubjectRel?.subjectName || t.departmentRel?.name || "Giáo viên bộ môn",
          "CAMPUS_FALLBACK"
        )
      }
    }
  }

  return result.sort((a, b) => {
    const subCmp = a.subjectName.localeCompare(b.subjectName, "vi")
    if (subCmp !== 0) return subCmp
    return a.teacherName.localeCompare(b.teacherName, "vi")
  })
}

/**
 * Lấy danh sách Giáo viên thuộc Tổ Tâm lý – Hướng nghiệp (TO_TLHN) đang hoạt động.
 * Kiểm tra đồng thời departmentRel (tổ chính), departmentAssignments (tổ kiêm nhiệm) và position/positions.
 */
export async function getTlhnTeachers(): Promise<TlhnTeacherOption[]> {
  const tlhnDeptFilter = {
    OR: [
      { code: "TO_TLHN" },
      { code: { contains: "TLHN" } },
      { name: { contains: "TLHN" } },
      { name: { contains: "Tâm lý" } },
      { name: { contains: "tâm lý" } },
      { name: { contains: "Hướng nghiệp" } },
      { name: { contains: "hướng nghiệp" } }
    ]
  }

  const teachers = await prisma.teacher
    .findMany({
      where: {
        status: "ACTIVE",
        OR: [
          { departmentRel: tlhnDeptFilter },
          { departmentAssignments: { some: { department: tlhnDeptFilter } } },
          { position: { contains: "TLHN" } },
          { positions: { contains: "TLHN" } },
          { position: { contains: "Tâm lý" } },
          { positions: { contains: "Tâm lý" } }
        ]
      },
      include: {
        departmentRel: { select: { id: true, code: true, name: true } },
        departmentAssignments: {
          include: { department: { select: { id: true, code: true, name: true } } }
        },
        user: { select: { email: true } }
      },
      orderBy: { teacherName: "asc" }
    })
    .catch(() => [])

  const formatTeacher = (t: any, isSpecialist: boolean): TlhnTeacherOption => {
    const isTTCM =
      t.position === "TTCM" ||
      String(t.positions || "").includes("TTCM") ||
      (t.departmentAssignments || []).some(
        (da: any) =>
          (da.role === "TTCM" || da.role === "TPCM") &&
          /tlhn|tâm lý|hướng nghiệp/i.test(`${da.department?.code || ""} ${da.department?.name || ""}`)
      )

    const matchedDept =
      (t.departmentRel &&
      /tlhn|tâm lý|hướng nghiệp/i.test(`${t.departmentRel.code || ""} ${t.departmentRel.name || ""}`)
        ? t.departmentRel.name
        : null) ||
      (t.departmentAssignments || []).find((da: any) =>
        /tlhn|tâm lý|hướng nghiệp/i.test(`${da.department?.code || ""} ${da.department?.name || ""}`)
      )?.department?.name ||
      t.departmentRel?.name ||
      "Tổ Tâm lý – Hướng nghiệp"

    const email = t.email || t.user?.email || ""
    return {
      id: t.id,
      teacherId: t.id,
      teacherCode: t.teacherCode || "",
      name: t.teacherName,
      teacherName: t.teacherName,
      email,
      teacherEmail: email,
      roleLabel: isTTCM ? `TTCM — ${matchedDept}` : matchedDept,
      departmentName: matchedDept,
      isTlhnSpecialist: isSpecialist
    }
  }

  let list = teachers.map(t => formatTeacher(t, true))

  // Fallback nếu hệ thống chưa gắn mã tổ TO_TLHN cho GV nào
  if (list.length === 0) {
    const broader = await prisma.teacher
      .findMany({
        where: {
          status: "ACTIVE",
          OR: [
            { departmentRel: { name: { contains: "Kỹ năng" } } },
            { departmentRel: { name: { contains: "Trải nghiệm" } } },
            { departmentRel: { name: { contains: "Công tác" } } },
            { position: { contains: "Cố vấn" } }
          ]
        },
        include: {
          departmentRel: { select: { id: true, code: true, name: true } },
          user: { select: { email: true } }
        },
        orderBy: { teacherName: "asc" },
        take: 100
      })
      .catch(() => [])
    list = broader.map(t => formatTeacher(t, false))
  }

  return list.sort((a, b) => {
    const aLead = a.roleLabel.startsWith("TTCM") ? 1 : 0
    const bLead = b.roleLabel.startsWith("TTCM") ? 1 : 0
    if (bLead !== aLead) return bLead - aLead
    return a.teacherName.localeCompare(b.teacherName, "vi")
  })
}
