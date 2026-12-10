function normalizeClassKey(name: string): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .trim()
    .replace(/[\.\/]/g, "/")
    .replace(/[\s_]+/g, " ")
    .replace(/^lớp\s+/i, "");
}
import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { auth } from "@/lib/auth"
import { buildStudentSpecialSubjectsPortfolio } from "@/lib/specialSubjectsPortfolio"
import { buildStudentCtqtPortfolio } from "@/lib/ctqt/studentProfilePortfolio"
import {
  buildAchievementLabelMaps,
  extractAchievementDisplayNames,
  resolveAchievementCategoryLabel,
  resolveAchievementLevelLabel,
} from "@/lib/achievementFormatters"

const ALLOWED_ROLES = ["ADMIN", "ADMINISTRATOR", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL", "GDCS", "GIAO_VU_CS", "GIAO_VU"]

async function checkAuth() {
  const session = await auth()
  if (!session) return null
  const role = (session?.user as any)?.role || ""
  if (!ALLOWED_ROLES.includes(role)) return null
  return session
}

function escapeCSV(val: any): string {
  if (val === null || val === undefined) return ""
  let str = String(val).trim()
  str = str.replace(/"/g, '""')
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str}"`
  }
  return str
}

const normName = (n: string) => n ? n.trim().toLowerCase().replace(/\s+/g, " ") : ""
const sameTime = (a: any, b: any) => {
  if (!a || !b) return false
  return new Date(a).toDateString() === new Date(b).toDateString()
}

export async function GET(req: NextRequest) {
  const session = await checkAuth()
  if (!session) {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 })
  }

  try {
    const { searchParams } = new URL(req.url)
    const action = searchParams.get("action") || "getProfiles"
    const studentId = searchParams.get("studentId")
    const academicYearId = searchParams.get("academicYearId")
    const campusId = searchParams.get("campusId")
    const classId = searchParams.get("classId")
    const search = searchParams.get("search")
    const studentType = searchParams.get("studentType")

    // Enforce campus scope for campus-scoped roles (GDCS, GIAO_VU, GIAO_VU_CS)
    const userRole = String((session.user as any)?.role || "").toUpperCase()
    const isSystemWideRole = ["ADMIN", "ADMINISTRATOR", "KT_DBCL", "KHAO_THI", "ĐBCL", "DBCL"].includes(userRole)
    let scopedCampusIds: string[] | null = null
    if (!isSystemWideRole) {
      const userId = (session.user as any)?.id
      const assignments = userId
        ? await prisma.userCampusAssignment.findMany({
            where: { userId },
            select: { campusId: true },
          })
        : []
      scopedCampusIds = Array.from(new Set(assignments.map((a) => a.campusId).filter(Boolean)))
      if (scopedCampusIds.length === 0) {
        return NextResponse.json({ error: "Tài khoản chưa được phân quyền phạm vi cơ sở" }, { status: 403 })
      }
    }

    // Build filters
    const where: any = {}
    if (studentId) where.id = studentId
    if (academicYearId && academicYearId !== "all") where.academicYearId = academicYearId
    if (scopedCampusIds) {
      if (campusId && campusId !== "all") {
        if (!scopedCampusIds.includes(campusId)) {
          return NextResponse.json({ error: "Không có quyền truy cập hồ sơ học sinh thuộc cơ sở này" }, { status: 403 })
        }
        where.campusId = campusId
      } else {
        where.campusId = { in: scopedCampusIds }
      }
    } else if (campusId && campusId !== "all") {
      where.campusId = campusId
    }
    if (classId && classId !== "all") where.classId = classId
    if (studentType && studentType !== "ALL" && studentType !== "all") {
      if (studentType === "GIAO_LUU") {
        where.studentType = "GIAO_LUU"
      } else if (studentType === "CHINH_KHOA") {
        where.studentType = { not: "GIAO_LUU" }
      }
    }
    if (search) {
      where.OR = [
        { studentName: { contains: search } },
        { studentCode: { contains: search } }
      ]
    }

    // Fetch students with safe limit if no specific class/search/student is provided
    const safeTake = (!studentId && (!classId || classId === "all") && !search) ? 100 : undefined
    const students = await prisma.student.findMany({
      where,
      take: safeTake,
      include: {
        class: {
          include: {
            teachers: {
              include: {
                teacher: true
              }
            },
            ctqtTeachingAssignments: {
              include: {
                primaryTeacher: { select: { id: true, teacherName: true } }
              }
            }
          }
        },
        campus: true,
        academicYear: true,
        parents: {
          include: {
            parent: true
          }
        },
        learningCommitments: true,
        careerOrientations: true,
        highlightComments: true,
        studentTransfers: true,
        achievements: {
          include: {
            achievement: {
              include: {
                academicYear: true,
                teacher: true,
                achievementRequests: {
                  select: { id: true, examName: true, reviewedBy: true },
                  take: 1
                },
                exam: {
                  include: {
                    round: true,
                    category: true
                  }
                }
              }
            }
          }
        },
        projectExperiences: true,
        termScores: {
          include: {
            subject: true
          }
        },
        termSummaries: true,
        competencySummaries: { include: { subject: true } },
        learningSupportTargets: {
          include: {
            assignments: {
              include: {
                teacher: true,
                subject: true
              }
            },
            evaluations: {
              orderBy: { createdAt: "desc" }
            }
          }
        },
        goals: {
          orderBy: { createdAt: "desc" }
        },
        subjectGradeEntries: {
          include: {
            subject: true
          },
          orderBy: { createdAt: "desc" }
        },
        specialGradeEntries: {
          include: {
            assignment: {
              include: {
                subject: true,
                teacher: { select: { teacherName: true } }
              }
            },
            lesson: {
              select: {
                periodIndex: true,
                lessonName: true,
                topic: { select: { name: true } }
              }
            }
          },
          orderBy: { createdAt: "desc" }
        },
        ctqtGradeEntries: {
          orderBy: { updatedAt: "desc" }
        },
        ctqtCompetencyEntries: {
          orderBy: { updatedAt: "desc" }
        }
      },
      orderBy: [
        { academicYear: { name: "desc" } },
        { campus: { campusName: "asc" } },
        { class: { className: "asc" } },
        { studentName: "asc" }
      ]
    })

    if (!students || students.length === 0) {
      return NextResponse.json({ success: true, data: [] })
    }

    // Fetch all classes, teachers, and achievement catalogs
    const [allClassesData, allTeachersData, achCategoriesData, achLevelsData] = await Promise.all([
      prisma.class.findMany({
        select: {
          id: true,
          classCode: true,
          className: true,
          campusId: true,
          homeroomTeacherId: true,
          teachers: {
            include: {
              teacher: { select: { id: true, teacherName: true } }
            }
          }
        }
      }),
      prisma.teacher.findMany({
        select: {
          id: true,
          teacherCode: true,
          teacherName: true,
          homeroomClass: true,
          campusId: true,
        }
      }),
      prisma.achievementCategory.findMany({ select: { id: true, code: true, name: true } }).catch(() => []),
      prisma.achievementLevel.findMany({ select: { id: true, code: true, name: true, categoryId: true } }).catch(() => []),
    ]);

    const achLabelMaps = buildAchievementLabelMaps(achCategoriesData, achLevelsData);

    const teacherMap = new Map<string, string>();
    for (const t of allTeachersData) {
      if (t.id && t.teacherName) teacherMap.set(t.id, t.teacherName);
    }

    const classGvcnMap = new Map<string, string>();
    for (const c of allClassesData) {
      let gvcn = "";
      if (c.homeroomTeacherId) {
        const ids = c.homeroomTeacherId.split(",").map((id: string) => id.trim()).filter(Boolean);
        const names = ids.map((id: string) => teacherMap.get(id)).filter(Boolean);
        if (names.length > 0) gvcn = names.join(", ");
      }
      if (!gvcn && c.teachers && c.teachers.length > 0) {
        const tObj = c.teachers.find((t: any) => 
          t.roleInClass?.toUpperCase() === "HOMEROOM" || 
          t.roleInClass?.toUpperCase() === "GVCN" ||
          t.roleInClass?.toLowerCase().includes("chủ nhiệm")
        ) || c.teachers[0];
        if (tObj?.teacher?.teacherName) gvcn = tObj.teacher.teacherName;
      }

      if (gvcn) {
        classGvcnMap.set(c.id, gvcn);
        if (c.classCode) classGvcnMap.set(c.classCode.toLowerCase().trim(), gvcn);
        if (c.className) {
          classGvcnMap.set(c.className.toLowerCase().trim(), gvcn);
          classGvcnMap.set(normalizeClassKey(c.className), gvcn);
        }
      }
    }

    // Also index Teacher.homeroomClass
    for (const t of allTeachersData) {
      if (t.homeroomClass && t.teacherName) {
        const norm = normalizeClassKey(t.homeroomClass);
        if (norm && !classGvcnMap.has(norm)) {
          classGvcnMap.set(norm, t.teacherName);
        }
      }
    }

    // Scoped extraction for student IDs and student codes
    const studentIds = students.map((s: any) => s.id)
    const studentCodesArr = students.map((s: any) => s.studentCode).filter(Boolean)
    const studentNamesArr = students.map((s: any) => s.studentName).filter(Boolean)

    // Pre-aggregate cross-record scores, summaries & grade entries by studentCode
    const crossScoreMap = new Map<string, { termScores: any[]; termSummaries: any[]; subjectGradeEntries: any[] }>();
    if (studentCodesArr.length > 0) {
      try {
        const crossRecs = await prisma.student.findMany({
          where: { studentCode: { in: studentCodesArr } },
          select: {
            studentCode: true,
            achievements: {
              include: {
                achievement: {
                  include: {
                    academicYear: true,
                    teacher: true,
                    achievementRequests: {
                      select: { id: true, examName: true, reviewedBy: true },
                      take: 1
                    },
                    exam: {
                      include: {
                        round: true,
                        category: true
                      }
                    }
                  }
                }
              }
            },
            termScores: { include: { subject: true } },
            termSummaries: true,
            subjectGradeEntries: { include: { subject: true }, orderBy: { createdAt: "desc" } },
            specialGradeEntries: {
              include: {
                assignment: {
                  include: {
                    subject: true,
                    teacher: { select: { teacherName: true } }
                  }
                },
                lesson: {
                  select: {
                    periodIndex: true,
                    lessonName: true,
                    topic: { select: { name: true } }
                  }
                }
              },
              orderBy: { createdAt: "desc" }
            },
            ctqtGradeEntries: {
              orderBy: { updatedAt: "desc" }
            },
            ctqtCompetencyEntries: {
              orderBy: { updatedAt: "desc" }
            }
          }
        });
        for (const cr of crossRecs) {
          if (!crossScoreMap.has(cr.studentCode)) {
            crossScoreMap.set(cr.studentCode, { termScores: [], termSummaries: [], subjectGradeEntries: [] });
          }
          const b = crossScoreMap.get(cr.studentCode)! as any;
          if (!b.achievements) b.achievements = [];
          ((cr as any).achievements || []).forEach((sa: any) => {
            if (academicYearId && academicYearId !== "all" && academicYearId !== "ALL") {
              if (sa?.achievement?.academicYearId && sa.achievement.academicYearId !== academicYearId) {
                return;
              }
            }
            if (!b.achievements.some((ex: any) => ex.id === sa.id)) {
              b.achievements.push(sa);
            }
          });
          if (!b.specialGradeEntries) b.specialGradeEntries = [];
          (cr.specialGradeEntries || []).forEach((sge: any) => {
            if (!b.specialGradeEntries.some((ex: any) => ex.id === sge.id || (ex.lessonId && ex.lessonId === sge.lessonId))) {
              b.specialGradeEntries.push(sge);
            }
          });
          if (!b.ctqtGradeEntries) b.ctqtGradeEntries = [];
          ((cr as any).ctqtGradeEntries || []).forEach((cge: any) => {
            if (!b.ctqtGradeEntries.some((ex: any) => ex.id === cge.id)) {
              b.ctqtGradeEntries.push(cge);
            }
          });
          if (!b.ctqtCompetencyEntries) b.ctqtCompetencyEntries = [];
          ((cr as any).ctqtCompetencyEntries || []).forEach((cce: any) => {
            if (!b.ctqtCompetencyEntries.some((ex: any) => ex.id === cce.id)) {
              b.ctqtCompetencyEntries.push(cce);
            }
          });
          (cr.termScores || []).forEach((ts: any) => {
            if (ts.score !== null || ts.evaluationGrade !== null) {
              const k = `${ts.subjectId || ts.subject?.subjectName}_${ts.semester}`;
              if (!b.termScores.some((existing: any) => `${existing.subjectId || existing.subject?.subjectName}_${existing.semester}` === k)) {
                b.termScores.push(ts);
              }
            }
          });
          (cr.termSummaries || []).forEach((sm: any) => {
            if (sm.gpa !== null || sm.academicRating || sm.conductRating) {
              if (!b.termSummaries.some((existing: any) => existing.semester === sm.semester)) {
                b.termSummaries.push(sm);
              }
            }
          });
          (cr.subjectGradeEntries || []).forEach((ge: any) => {
            if (ge.compositeScore !== null) {
              const k = `${ge.subjectId || ge.subject?.subjectName}_${ge.evaluationPeriod}`;
              if (!b.subjectGradeEntries.some((existing: any) => `${existing.subjectId || existing.subject?.subjectName}_${existing.evaluationPeriod}` === k)) {
                b.subjectGradeEntries.push(ge);
              }
            }
          });
        }
      } catch (crErr) {
        console.error("Error pre-aggregating cross scores in admin student-profiles:", crErr);
      }
    }

    // Fetch K12 and Preschool entrance surveys scoped to current students
    let k12Surveys: any[] = []
    const k12OrientationMap = new Map<string, any>()
    try {
      if (studentCodesArr.length > 0 || studentNamesArr.length > 0) {
        k12Surveys = await prisma.inputAssessmentStudent.findMany({
          include: {
            batch: {
              include: { campus: true }
            },
            period: true,
            scores: {
              include: { subject: true }
            }
          },
          orderBy: { createdAt: "desc" }
        })
      }
      if (k12Surveys.length > 0) {
        const k12Ids = k12Surveys.map((ks: any) => ks.id)
        try {
          if ((prisma as any).studentOrientationRecord) {
            const oRecs = await (prisma as any).studentOrientationRecord.findMany({
              where: { studentId: { in: k12Ids } }
            })
            for (const r of oRecs || []) {
              if (r.studentId) k12OrientationMap.set(r.studentId, r)
            }
          }
        } catch {}
        try {
          const cfgRecs = await prisma.assessmentConfig.findMany({
            where: {
              category: "ORIENTATION_RECORD_V1",
              key: { in: k12Ids }
            }
          })
          for (const c of cfgRecs || []) {
            if (c.key && c.value && !k12OrientationMap.has(c.key)) {
              try {
                k12OrientationMap.set(c.key, JSON.parse(c.value))
              } catch {}
            }
          }
        } catch {}
      }
    } catch (err) {
      console.error("Error fetching scoped k12Surveys:", err)
    }

    const pAny = prisma as any
    let preschoolSurveys: any[] = []
    let preschoolScores: any[] = []

    try {
      if (pAny.preschoolInputAssessmentStudent && (studentCodesArr.length > 0 || studentNamesArr.length > 0)) {
        preschoolSurveys = await pAny.preschoolInputAssessmentStudent.findMany({
          where: {
            OR: [
              ...(studentCodesArr.length > 0 ? [{ studentCode: { in: studentCodesArr } }] : []),
              ...(studentNamesArr.length > 0 ? [{ fullName: { in: studentNamesArr } }] : [])
            ]
          }
        })
      }

      if (pAny.preschoolDevScore && preschoolSurveys.length > 0) {
        const psStudentIds = preschoolSurveys.map((ps: any) => ps.id)
        preschoolScores = await pAny.preschoolDevScore.findMany({
          where: {
            studentId: { in: psStudentIds }
          },
          include: {
            criteria: {
              include: { area: true }
            }
          }
        })
      }
    } catch (err) {
      console.error("Error fetching scoped preschoolSurveys:", err)
    }

    // Group preschool scores by studentId
    const preschoolScoresMap = new Map<string, any[]>()
    preschoolScores.forEach((score: any) => {
      if (!preschoolScoresMap.has(score.studentId)) {
        preschoolScoresMap.set(score.studentId, [])
      }
      preschoolScoresMap.get(score.studentId)!.push(score)
    })

    // Fetch scoped activity participants for these students
    let allParticipants: any[] = []
    try {
      if (studentIds.length > 0 || studentCodesArr.length > 0) {
        allParticipants = await prisma.activityParticipant.findMany({
          where: {
            OR: [
              ...(studentIds.length > 0 ? [{ studentId: { in: studentIds } }] : []),
              ...(studentCodesArr.length > 0 ? [{ student: { studentCode: { in: studentCodesArr } } }] : [])
            ]
          },
          include: {
            record: {
              include: {
                catalog: {
                  include: { group: true }
                }
              }
            },
            student: true
          },
          orderBy: { createdAt: "desc" }
        })
      }
    } catch (err) {
      console.error("Error fetching scoped allParticipants:", err)
    }

    // Fetch scoped competency summaries for these students
    let allCompetencySummaries: any[] = []
    try {
      if (studentIds.length > 0 || studentCodesArr.length > 0) {
        const compWhere: any = {
          OR: [
            ...(studentIds.length > 0 ? [{ studentId: { in: studentIds } }] : []),
            ...(studentCodesArr.length > 0 ? [{ student: { studentCode: { in: studentCodesArr } } }] : [])
          ]
        };
        if (academicYearId && academicYearId !== "all" && academicYearId !== "ALL") {
          compWhere.academicYearId = academicYearId;
        }

        allCompetencySummaries = await prisma.studentSubjectCompetencySummary.findMany({
          where: compWhere,
          include: {
            subject: { select: { id: true, subjectCode: true, subjectName: true } },
            student: { select: { id: true, studentCode: true } }
          },
          orderBy: { subjectId: "asc" }
        })
      }
    } catch (err) {
      console.error("Error fetching competency summaries in student-profiles:", err)
    }

    const categories = await prisma.activityCategory.findMany()

    // Pre-fetch Special Subjects lessons and assignments for accurate portfolio per grade
    const lessonsBySubjectAndGrade = new Map<string, any[]>()
    const teacherByClassAndSubject = new Map<string, string>()
    try {
      const [allSpecLessons, allSpecAssigns] = await Promise.all([
        (prisma as any).specialLesson.findMany({
          where: { status: "ACTIVE" },
          orderBy: [{ grade: "asc" }, { periodIndex: "asc" }],
          select: {
            id: true,
            grade: true,
            periodIndex: true,
            lessonName: true,
            topic: { select: { name: true, code: true } },
            version: {
              select: {
                status: true,
                curriculum: {
                  select: {
                    subject: { select: { code: true, name: true } }
                  }
                }
              }
            }
          }
        }),
        (prisma as any).specialTeachingAssignment.findMany({
          where: { status: "ACTIVE" },
          select: {
            classId: true,
            subject: { select: { code: true } },
            teacher: { select: { teacherName: true } }
          }
        })
      ])

      for (const l of allSpecLessons || []) {
        const subCode = (l.version?.curriculum?.subject?.code || "").toUpperCase()
        if (!subCode || !l.grade) continue
        const key = `${subCode}_${l.grade}`
        if (!lessonsBySubjectAndGrade.has(key)) lessonsBySubjectAndGrade.set(key, [])
        const arr = lessonsBySubjectAndGrade.get(key)!
        if (!arr.some((x: any) => x.periodIndex === l.periodIndex)) {
          arr.push(l)
        }
      }

      for (const a of allSpecAssigns || []) {
        const subCode = (a.subject?.code || "").toUpperCase()
        if (a.classId && subCode && a.teacher?.teacherName) {
          teacherByClassAndSubject.set(`${a.classId}_${subCode}`, a.teacher.teacherName)
        }
      }
    } catch (specErr) {
      console.error("Error fetching special subject lessons in student-profiles:", specErr)
    }

    const roleDict: Record<string, string> = {
      TGIA: "Tham gia",
      TV: "Thành viên",
      NT: "Nhóm trưởng",
      PNT: "Phó nhóm trưởng",
      BTC: "Ban tổ chức"
    }

    const evalDict: Record<string, string> = {
      XS: "Xuất sắc",
      TO: "Tốt",
      DA: "Đạt",
      KDA: "Chưa đạt",
      EXCELLENT: "Xuất sắc",
      GOOD: "Tốt",
      SATISFACTORY: "Đạt"
    }

    // Helper to process student record
    const processedStudents = students.map((s: any) => {
      // 1. Basic Info
      const yearName = s.academicYear?.name || ""
      const campusName = s.campus?.campusName || ""
      const classCode = s.class?.classCode || ""
      const className = s.class?.className || ""
      const studentCode = s.studentCode || ""
      const studentName = s.studentName || ""
      const gender = s.gender || ""
      const dob = s.dateOfBirth ? new Date(s.dateOfBirth).toLocaleDateString("vi-VN") : ""
      const status = s.status || ""

      // 2. Career Orientation
      const orientation = s.careerOrientations?.[0]?.result || ""

      // 3. GVCN Comment (Latest periodic comment)
      const latestGvcnCommentObj = s.highlightComments
        ?.filter((c: any) => c.category !== "ANNOUNCEMENT")
        ?.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())?.[0]
      const latestGvcnComment = latestGvcnCommentObj ? `${latestGvcnCommentObj.comment} (Bởi ${latestGvcnCommentObj.teacherName})` : ""

      // 4. Learning Commitment
      const commitment = s.learningCommitments?.[0]
      const commitmentContent = commitment ? commitment.content : ""
      const commitmentStatus = commitment ? (commitment.status === "COMPLETED" ? "Hoàn thành" : commitment.status === "VIOLATED" ? "Vi phạm" : "Đang thực hiện") : ""

      // 5. Learning Support Target
      const supportObj = s.learningSupportTargets?.[0]
      const supportReason = supportObj ? `${supportObj.reason} (${supportObj.supportType === "ACADEMIC" ? "Học thuật" : "Tâm lý"})` : ""
      const supportTeacher = supportObj?.assignments?.[0]?.teacher?.teacherName || ""

      // 6. Match Entrance Survey
      let matchedSurvey: any = null
      let surveyType = ""
      
      matchedSurvey = k12Surveys.find((x: any) => x.studentCode === s.studentCode || x.enrollmentCode === s.studentCode)
      if (matchedSurvey) {
        surveyType = "K12"
      } else {
        matchedSurvey = preschoolSurveys.find((x: any) => x.studentCode === s.studentCode || x.enrollmentCode === s.studentCode)
        if (matchedSurvey) {
          surveyType = "PRESCHOOL"
        } else {
          matchedSurvey = k12Surveys.find((x: any) => normName(x.fullName) === normName(s.studentName) && sameTime(x.dateOfBirth, s.dateOfBirth))
          if (matchedSurvey) {
            surveyType = "K12"
          } else {
            matchedSurvey = preschoolSurveys.find((x: any) => normName(x.fullName) === normName(s.studentName) && sameTime(x.dateOfBirth, s.dateOfBirth))
            if (matchedSurvey) {
              surveyType = "PRESCHOOL"
            } else {
              // Fallback: match by normalized fullName (preferring same grade if available)
              const sGradeClean = String(s.class?.grade || "").replace(/\D/g, "")
              matchedSurvey = k12Surveys.find((x: any) => {
                if (normName(x.fullName) !== normName(s.studentName)) return false
                if (!sGradeClean) return true
                const xGradeClean = String(x.grade || "").replace(/\D/g, "")
                return !xGradeClean || xGradeClean === sGradeClean
              }) || k12Surveys.find((x: any) => normName(x.fullName) === normName(s.studentName))
              if (matchedSurvey) {
                surveyType = "K12"
              }
            }
          }
        }
      }

      let admitted = "Không"
      let subjectNames = ""
      let mathScore = ""
      let literatureScore = ""
      let writtenEnglishScore = ""
      let oralEnglishScore = ""
      let directorNote = ""
      let devAssessment = ""
      let probationaryComment = ""

      if (matchedSurvey) {
        admitted = matchedSurvey.admissionResult || "Đã trúng tuyển"
        directorNote = matchedSurvey.directorNote || ""

        if (surveyType === "K12") {
          const scores = matchedSurvey.scores || []
          subjectNames = scores.map((sc: any) => sc.subject?.name).filter(Boolean).join("; ")
          
          let math = matchedSurvey.mathScore
          let lit = matchedSurvey.literatureScore
          let wEng = matchedSurvey.writtenEnglishScore
          let oEng = matchedSurvey.oralEnglishScore
          
          scores.forEach((sc: any) => {
            const sName = normName(sc.subject?.name)
            const scArr = sc.scores ? JSON.parse(sc.scores) : []
            const scVal = Array.isArray(scArr) ? scArr.find((v: any) => v !== null && v !== undefined) : null
            if (sName.includes("toán") || sName.includes("math")) {
              if (scVal !== null) math = scVal
            } else if (sName.includes("tiếng việt") || sName.includes("ngữ văn") || sName.includes("literature")) {
              if (scVal !== null) lit = scVal
            } else if (sName.includes("tiếng anh")) {
              if (sName.includes("viết") || sName.includes("written")) {
                if (scVal !== null) wEng = scVal
              } else if (sName.includes("vấn đáp") || sName.includes("nói") || sName.includes("oral")) {
                if (scVal !== null) oEng = scVal
              }
            }
          })

          mathScore = math !== null && math !== undefined ? math : ""
          literatureScore = lit !== null && lit !== undefined ? String(lit) : ""
          writtenEnglishScore = wEng !== null && wEng !== undefined ? wEng : ""
          oralEnglishScore = oEng !== null && oEng !== undefined ? oEng : ""
        } else if (surveyType === "PRESCHOOL") {
          probationaryComment = matchedSurvey.probationaryComment || ""
          const scores = preschoolScoresMap.get(matchedSurvey.id) || []
          devAssessment = scores.map((sc: any) => `${sc.criteria?.area?.name} - ${sc.criteria?.name}: ${sc.result}`).join("; ")
          if (!devAssessment) {
            devAssessment = matchedSurvey.devAssessmentResult || ""
          }
        }
      }

      let homeroomTeacherName = "";
      if (s.classId && classGvcnMap.has(s.classId)) {
        homeroomTeacherName = classGvcnMap.get(s.classId)!;
      } else if (s.class?.classCode && classGvcnMap.has(s.class.classCode.toLowerCase().trim())) {
        homeroomTeacherName = classGvcnMap.get(s.class.classCode.toLowerCase().trim())!;
      } else if (s.class?.className) {
        const normC = normalizeClassKey(s.class.className);
        if (classGvcnMap.has(normC)) {
          homeroomTeacherName = classGvcnMap.get(normC)!;
        } else if (classGvcnMap.has(s.class.className.toLowerCase().trim())) {
          homeroomTeacherName = classGvcnMap.get(s.class.className.toLowerCase().trim())!;
        }
      }

      if (!homeroomTeacherName) {
        const gvcnAssignment = s.class?.teachers?.find((t: any) => 
          t.roleInClass?.toUpperCase() === "HOMEROOM" || 
          t.roleInClass?.toUpperCase() === "GVCN" || 
          t.teacherId === s.class?.homeroomTeacherId
        ) || s.class?.teachers?.[0];
        homeroomTeacherName = gvcnAssignment?.teacher?.teacherName || gvcnAssignment?.teacher?.fullName || "Chưa phân công";
      }

      return {
        id: s.id,
        homeroomTeacherName,
        yearName,
        campusName,
        classCode,
        className,
        class: s.class,
        academicYear: s.academicYear,
        yearTheme: s.academicYear?.theme || (s.academicYear?.yearThemes ? (() => { try { const yt = JSON.parse(s.academicYear.yearThemes); return yt?.[0]?.title || ""; } catch { return ""; } })() : "") || "",
        studentCode,
        studentName,
        gender,
        dob,
        status,
        specialGradeEntries: (s.specialGradeEntries && s.specialGradeEntries.length > 0) ? s.specialGradeEntries : ((crossScoreMap.get(studentCode) as any)?.specialGradeEntries || []),
        specialSubjectsPortfolio: buildStudentSpecialSubjectsPortfolio({
          student: {
            ...s,
            specialGradeEntries: (s.specialGradeEntries && s.specialGradeEntries.length > 0) ? s.specialGradeEntries : ((crossScoreMap.get(studentCode) as any)?.specialGradeEntries || []),
          },
          lessonsBySubjectAndGrade,
          teacherByClassAndSubject,
          homeroomTeacherName,
        }),
        ctqtGradeEntries: (s.ctqtGradeEntries && s.ctqtGradeEntries.length > 0)
          ? s.ctqtGradeEntries
          : (((crossScoreMap.get(studentCode) as any)?.ctqtGradeEntries || []).filter(
              (g: any) => !s.academicYearId || g.academicYearId === s.academicYearId || g.classId === s.classId
            )),
        ctqtCompetencyEntries: (s.ctqtCompetencyEntries && s.ctqtCompetencyEntries.length > 0)
          ? s.ctqtCompetencyEntries
          : (((crossScoreMap.get(studentCode) as any)?.ctqtCompetencyEntries || []).filter(
              (c: any) => !s.academicYearId || c.academicYearId === s.academicYearId || c.classId === s.classId
            )),
        ctqtPortfolio: buildStudentCtqtPortfolio({
          student: {
            ...s,
            className,
            ctqtGradeEntries: (s.ctqtGradeEntries && s.ctqtGradeEntries.length > 0)
              ? s.ctqtGradeEntries
              : (((crossScoreMap.get(studentCode) as any)?.ctqtGradeEntries || []).filter(
                  (g: any) => !s.academicYearId || g.academicYearId === s.academicYearId || g.classId === s.classId
                )),
            ctqtCompetencyEntries: (s.ctqtCompetencyEntries && s.ctqtCompetencyEntries.length > 0)
              ? s.ctqtCompetencyEntries
              : (((crossScoreMap.get(studentCode) as any)?.ctqtCompetencyEntries || []).filter(
                  (c: any) => !s.academicYearId || c.academicYearId === s.academicYearId || c.classId === s.classId
                )),
          },
        }),
        studentType: s.studentType || "CHINH_KHOA",
        studentTypeNote: s.studentTypeNote || "",
        convertedAt: s.convertedAt || null,
        conversionReason: s.conversionReason || "",
        convertedBy: s.convertedBy || "",
        
        // Exact structure expected by teacher tabs (profileData)
        student: s,
        termScores: s.termScores || [],
        termSummaries: s.termSummaries || [],
        goals: (s.goals && s.goals.length > 0) ? s.goals : ((crossScoreMap.get(studentCode) as any)?.goals || []),
        goalTrackings: (s.goalTrackings && s.goalTrackings.length > 0) ? s.goalTrackings : ((crossScoreMap.get(studentCode) as any)?.goalTrackings || []),
        termEvaluations: (s.termEvaluations && s.termEvaluations.length > 0) ? s.termEvaluations : ((crossScoreMap.get(studentCode) as any)?.termEvaluations || []),
        subjectGradeEntries: s.subjectGradeEntries || [],
        commitment: s.learningCommitments?.[0] || null,
        orientation: (() => {
          const targetYearId = s.academicYearId || s.class?.academicYearId || academicYearId;
          return (s.careerOrientations || []).find((co: any) => co.academicYearId === targetYearId) || s.careerOrientations?.[0] || null;
        })(),
        careerOrientation: (() => {
          const targetYearId = s.academicYearId || s.class?.academicYearId || academicYearId;
          return (s.careerOrientations || []).find((co: any) => co.academicYearId === targetYearId) || s.careerOrientations?.[0] || null;
        })(),
        achievements: (() => {
          const crossAchs = (crossScoreMap.get(studentCode) as any)?.achievements || [];
          const mergedMap = new Map<string, any>();
          for (const sa of [...(s.achievements || []), ...crossAchs]) {
            const key = sa?.id || `${sa?.achievementId}_${sa?.studentId}`;
            if (key && !mergedMap.has(key)) mergedMap.set(key, sa);
          }
          return Array.from(mergedMap.values()).map((sa: any) => {
            const ach = sa.achievement || sa || {};
            const displayNames = extractAchievementDisplayNames(ach, sa);
            const categoryLabel = resolveAchievementCategoryLabel(ach.category, achLabelMaps.categoryMap);
            const levelLabel = resolveAchievementLevelLabel(
              ach.level,
              ach.category,
              achLabelMaps.levelMap,
              achLabelMaps.categoryMap
            );
            const resolvedTeacherName =
              ach.teacherName ||
              ach.teacher?.teacherName ||
              (ach.teacherId ? teacherMap.get(ach.teacherId) : "") ||
              "";
            return {
              ...sa,
              studentCode,
              studentName,
              className,
              campusName,
              categoryLabel,
              levelLabel,
              examName: displayNames.examName,
              teacherName: resolvedTeacherName || "—",
              yearName: ach.academicYear?.name || yearName || "",
              achievement: {
                ...ach,
                name: displayNames.achievementName,
                exam: ach.exam || (displayNames.examName !== "Ngoài hệ thống" ? { name: displayNames.examName } : null),
                categoryLabel,
                levelLabel,
                teacherName: resolvedTeacherName || null,
                yearName: ach.academicYear?.name || yearName || "",
              },
            };
          });
        })(),
        projects: s.projectExperiences || [],
        experientialActivities: (() => {
          const studentP = allParticipants.filter((p: any) => {
            if (!p.student) return false
            return p.studentId === s.id || p.student.studentCode === s.studentCode || normName(p.student.studentName) === normName(s.studentName)
          })

          const strandDict: Record<string, string> = {
            BAN_THAN: "Hướng vào bản thân",
            XA_HOI: "Hướng đến xã hội",
            TU_NHIEN: "Hướng đến tự nhiên",
            HUONG_NGHIEP: "Hướng nghiệp"
          };

          const evalResultDict: Record<string, string> = {
            DAT_XUAT_SAC: "Xuất sắc",
            DAT_TOT: "Tốt",
            DAT: "Đạt",
            CAN_HO_TRO: "Cần hỗ trợ",
            CHUA_DAT: "Chưa đạt",
            THAM_GIA: "Tham gia",
            CHUA_DANH_GIA: "Đang thực hiện",
            XS: "Xuất sắc",
            TO: "Tốt",
            DA: "Đạt",
            KDA: "Chưa đạt",
            EXCELLENT: "Xuất sắc",
            GOOD: "Tốt",
            SATISFACTORY: "Đạt"
          };

          return studentP.map((p: any, idx: number) => {
            let pNote: any = {};
            try {
              if (p?.note && typeof p.note === "string" && p.note.startsWith("{")) {
                pNote = JSON.parse(p.note);
              } else if (p?.note && typeof p.note === "object") {
                pNote = p.note;
              }
            } catch {}

            let recMeta: any = {};
            try {
              if (p?.record?.locationId && typeof p.record.locationId === "string" && p.record.locationId.startsWith("{")) {
                recMeta = JSON.parse(p.record.locationId);
              }
            } catch {}

            let catMeta: any = {};
            try {
              if (p?.record?.catalog?.description && typeof p.record.catalog.description === "string" && p.record.catalog.description.startsWith("{")) {
                catMeta = JSON.parse(p.record.catalog.description);
              }
            } catch {}

            const themeAxis = recMeta.themeAxis || catMeta.themeAxis || (() => {
              const text = `${p.record?.name || ''} ${recMeta.themeName || ''} ${catMeta.themeName || ''} ${recMeta.primarySubjectName || ''}`.toLowerCase();
              if (text.includes('di sản') || text.includes('lịch sử') || text.includes('bảo tàng') || text.includes('làng nghề') || text.includes('quân đội') || text.includes('trung thu')) return 'DI_SAN';
              if (text.includes('môi trường') || text.includes('nông nghiệp') || text.includes('sinh thái') || text.includes('thiên nhiên') || text.includes('xanh') || text.includes('vườn')) return 'MOI_TRUONG';
              if (text.includes('stem') || text.includes('khoa học') || text.includes('toán') || text.includes('công nghệ') || text.includes('robot')) return 'STEM';
              if (text.includes('tiếng anh') || text.includes('english') || text.includes('toàn cầu') || text.includes('văn hóa') || text.includes('ngôn ngữ')) return 'NGON_NGU';
              return 'DI_SAN';
            })();

            const themeAxisDict: Record<string, string> = {
              DI_SAN: "Di sản & Lịch sử",
              MOI_TRUONG: "Môi trường & Sinh thái",
              STEM: "Khoa học & STEM",
              NGON_NGU: "Ngôn ngữ & Hội nhập"
            };

            const roleCat = categories.find((c: any) => c.id === p.roleId || c.code === p.roleId);
            const evalCat = categories.find((c: any) => c.id === p.evalLevelId || c.code === p.evalLevelId);
            const groupCat = categories.find((c: any) => c.id === p.record?.catalog?.groupId || c.code === p.record?.catalog?.groupId);

            let resolvedRole = "Thành viên";
            if (Array.isArray(pNote.roles) && pNote.roles.length > 0) {
              resolvedRole = pNote.roles.join(", ");
            } else {
              resolvedRole = roleCat?.name || (p.roleId ? roleDict[p.roleId] || p.roleId : "Thành viên");
            }

            let resolvedEval = "Đang tham gia";
            if (pNote.finalResult) {
              resolvedEval = evalResultDict[pNote.finalResult] || pNote.finalResult;
            } else {
              resolvedEval = evalCat?.name || (p.evalLevelId ? evalDict[p.evalLevelId] || evalResultDict[p.evalLevelId] || p.evalLevelId : "Đạt");
            }

            const resolvedGroup = (recMeta.strand && strandDict[recMeta.strand])
              || recMeta.activityTypeName
              || groupCat?.name
              || p.record?.catalog?.group?.name
              || "Hoạt động trải nghiệm";

            const resolvedName = p.record?.name || recMeta.activityName || p.record?.catalog?.name || "Hoạt động trải nghiệm";
            const deliverables = recMeta.deliverables || catMeta.deliverables || "";
            const primarySubject = recMeta.subjectName || catMeta.primarySubjectName || "";
            const integratedSubjects = recMeta.integratedSubjects || catMeta.integratedSubjects || "";
            const educationalContent = recMeta.educationalContent || catMeta.educationalContent || recMeta.content || catMeta.content || recMeta.description || catMeta.descriptionText || catMeta.learningOutcomes || "";
            const themeName = recMeta.themeName || catMeta.themeName || resolvedGroup || "";

            return {
              id: p.id,
              stt: idx + 1,
              activityId: p.recordId || p.record?.id,
              activityName: (resolvedName || "").trim(),
              groupName: (resolvedGroup || "").trim(),
              themeName: (themeName || "").trim(),
              educationalContent: (educationalContent || deliverables || "").trim(),
              strand: recMeta.strand || undefined,
              themeAxis,
              themeAxisName: themeAxisDict[themeAxis] || "Trải nghiệm",
              deliverables: deliverables || undefined,
              primarySubject: primarySubject || undefined,
              integratedSubjects: integratedSubjects || undefined,
              role: (resolvedRole || "").trim(),
              evalLevel: (resolvedEval || "").trim(),
              score: pNote.calculatedPercent !== null && pNote.calculatedPercent !== undefined ? pNote.calculatedPercent : undefined,
              attendance: pNote.attendance || "PRESENT",
              remarks: [...(pNote.remarksQuick || []), pNote.remarksCustom].filter(Boolean).join("; ") || undefined,
              date: p.record?.date ? p.record.date.toISOString().split("T")[0] : ""
            };
          });
        })(),
        learningSupportTargets: s.learningSupportTargets || [],
        highlightComments: s.highlightComments || [],
        entranceSurvey: matchedSurvey ? {
          ...matchedSurvey,
          type: surveyType,
          orientationRecord: surveyType === "K12" ? (k12OrientationMap.get(matchedSurvey.id) || null) : null,
          rawScores: surveyType === "K12" ? (matchedSurvey.scores || []) : [],
          scores: surveyType === "K12" ? (matchedSurvey.scores || []).map((sc: any) => ({
            ...sc,
            subjectName: sc.subject?.name,
            scores: sc.scores ? (typeof sc.scores === "string" ? (() => { try { return JSON.parse(sc.scores) } catch { return sc.scores } })() : sc.scores) : {},
            comments: sc.comments ? (typeof sc.comments === "string" ? (() => { try { return JSON.parse(sc.comments) } catch { return sc.comments } })() : sc.comments) : {}
          })) : (preschoolScoresMap.get(matchedSurvey.id) || []).map((s: any) => ({
            areaName: s.criteria?.area?.name,
            criterionName: s.criteria?.name,
            result: s.result,
            note: s.note
          }))
        } : null,
        transfers: s.studentTransfers || [],
        competencySummaries: allCompetencySummaries
          .filter((cs: any) => cs.studentId === s.id || (cs.student && cs.student.studentCode === s.studentCode))
          .map((cs: any) => ({
            ...cs,
            radarData: cs.radarData ? (typeof cs.radarData === "string" ? JSON.parse(cs.radarData) : cs.radarData) : []
          }))
      }
    })

    if (action === "exportCsv") {
      const headers = [
        "Năm học",
        "Cơ sở",
        "Mã lớp",
        "Tên lớp",
        "Mã học sinh",
        "Họ và tên",
        "Giới tính",
        "Ngày sinh",
        "Trạng thái",
        "Định hướng nghề nghiệp",
        "GVCN nhận xét định kỳ",
        "Nội dung cam kết học tập / Kết quả học tập",
        "Trạng thái cam kết / kết quả",
        "Diện nhận hỗ trợ học tập/tâm lý",
        "GV phụ trách hỗ trợ",
        "Trúng tuyển khảo sát đầu vào?",
        "Môn khảo sát K12",
        "Toán đầu vào",
        "Văn đầu vào",
        "Anh viết đầu vào",
        "Anh nói đầu vào",
        "Ý kiến tuyển sinh / Cam kết đầu vào",
        "Đánh giá phát triển mầm non (preschool)",
        "Nhận xét học thử mầm non"
      ]

      const rows = [headers.join(",")]
      processedStudents.forEach((s: any) => {
        const rowData = [
          s.yearName,
          s.campusName,
          s.classCode,
          s.className,
          s.studentCode,
          s.studentName,
          s.gender,
          s.dob,
          s.status,
          s.orientation?.result || "",
          s.highlightComments?.filter((c: any) => c.category !== "ANNOUNCEMENT")?.[0]?.comment || "",
          s.commitment?.content || "",
          s.commitment ? (s.commitment.status === "COMPLETED" ? "Hoàn thành" : s.commitment.status === "VIOLATED" ? "Vi phạm" : "Đang thực hiện") : "",
          s.learningSupportTargets?.[0] ? `${s.learningSupportTargets[0].reason} (${s.learningSupportTargets[0].supportType === "ACADEMIC" ? "Học thuật" : "Tâm lý"})` : "",
          s.learningSupportTargets?.[0]?.assignments?.[0]?.teacher?.teacherName || "",
          s.entranceSurvey ? s.entranceSurvey.admissionResult || "Đã trúng tuyển" : "Không",
          s.entranceSurvey?.type === "K12" ? (s.entranceSurvey.scores || []).map((sc: any) => sc.subjectName).filter(Boolean).join("; ") : "",
          s.entranceSurvey?.mathScore || "",
          s.entranceSurvey?.literatureScore || "",
          s.entranceSurvey?.writtenEnglishScore || "",
          s.entranceSurvey?.oralEnglishScore || "",
          s.entranceSurvey?.directorNote || "",
          s.entranceSurvey?.devAssessmentResult || "",
          s.entranceSurvey?.probationaryComment || ""
        ].map(escapeCSV)
        rows.push(rowData.join(","))
      })

      const csvContent = "\ufeff" + rows.join("\n")
      return new NextResponse(csvContent, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="student_profiles.csv"'
        }
      })
    }

    return NextResponse.json({
      success: true,
      count: processedStudents.length,
      data: processedStudents
    })
  } catch (error: any) {
    console.error("Error in student-profiles API:", error)
    return NextResponse.json({ error: "Lỗi hệ thống: " + error.message }, { status: 500 })
  }
}
