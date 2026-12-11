import { currentSchoolYearLabel } from "@/lib/schoolYearLabel";
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { auth } from '@/lib/auth';
import { hasModulePermission } from '@/lib/permissions';
import { ActivityCatalogMeta } from '@/lib/experiential/catalog-types';
import { normalizeActivityName } from '@/lib/experiential/name-normalizer';
import { formatTimeFrameAndSemester } from '@/lib/experiential/timeframe-helper';

export const dynamic = 'force-dynamic';

async function checkCatalogReadPermission(session: any) {
  if (!session?.user?.id) return false;
  const userRole = (session?.user as any)?.role || '';
  const upper = userRole.toUpperCase().trim();
  const ALLOWED = [
    'ADMIN', 'ADMINISTRATOR', 'SUPER_ADMIN', 
    'KT_DBCL', 'KHAO_THI', 'ĐBCL', 'DBCL', 'KTDBCL', 'GDCS', 'GIAO_VU_CS', 'GIAO_VU', 
    'BGH', 'QLCM', 'TTCM', 
    'CTHS', 'CONG_TAC_HOC_SINH', 'BAN_CTHS', 'GV_HDTN', 'BP_NK',
    'TEACHER', 'GIAO_VIEN', 'GV_MN', 'GVNN', 'GVCN'
  ];
  if (ALLOWED.some(r => upper.includes(r))) return true;
  return await hasModulePermission(userRole, ['EXPERIENTIAL_ACTIVITIES', 'EXP_ACT_MANAGE'], 'canRead');
}

async function checkAdminOrCTHSPermission(session: any) {
  if (!session?.user?.id) return false;
  const userRole = (session?.user as any)?.role || '';
  const upper = userRole.toUpperCase().trim();
  const ALLOWED = [
    'ADMIN', 'ADMINISTRATOR', 'SUPER_ADMIN', 
    'KT_DBCL', 'KHAO_THI', 'ĐBCL', 'DBCL', 'KTDBCL', 'GDCS', 'GIAO_VU_CS', 'GIAO_VU', 
    'BGH', 'QLCM', 'TTCM', 
    'CTHS', 'CONG_TAC_HOC_SINH', 'BAN_CTHS', 'GV_HDTN', 'BP_NK'
  ];
  if (ALLOWED.some(r => upper.includes(r))) return true;
  return await hasModulePermission(userRole, ['EXPERIENTIAL_ACTIVITIES', 'EXP_ACT_MANAGE'], 'canCreate');
}

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const isAllowed = await checkCatalogReadPermission(session);
    if (!isAllowed) {
      return NextResponse.json({ error: 'Bạn không có quyền truy cập Danh mục HĐTN & Ngoại khóa' }, { status: 403 });
    }

    const { searchParams } = new URL(req.url);
    const academicYearId = searchParams.get('academicYearId');
    const level = searchParams.get('level'); // MN, TIEU_HOC, THCS, THPT
    const programType = searchParams.get('programType'); // HE_S, SONG_NGU, QUOC_TE
    const sheetCode = searchParams.get('sheetCode'); // MN, TH_S, THCS_S...
    const grade = searchParams.get('grade');
    const search = searchParams.get('q') || '';

    const catalogs = await prisma.activityCatalog.findMany({
      include: {
        group: true,
        type: true,
        theme: true,
        records: {
          select: {
            id: true,
            status: true,
            academicYearId: true,
            organizerId: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const parsedCatalogs = catalogs.map(c => {
      let meta: ActivityCatalogMeta = {
        academicYearId: '',
        educationLevel: 'TIEU_HOC',
        programType: 'HE_S',
        sheetCode: 'TH_S',
        grades: [],
        themeName: '',
        integratedSubjects: '',
        educationalContent: '',
        learningOutcomes: '',
        organizationFormat: 'Trải nghiệm',
        timeFrame: '',
        semester: 1,
        expectedLocation: '',
        partners: '',
        primarySubjectName: '',
        coopSubjectNames: '',
        deliverables: '',
        notes: '',
        plainDescription: '',
        allocatedCampuses: []
      };

      if (c.description && c.description.startsWith('{')) {
        try {
          const parsed = JSON.parse(c.description);
          meta = { ...meta, ...parsed };
        } catch {}
      } else {
        meta.plainDescription = c.description || '';
      }

      // Ensure level is set
      if (c.level) {
        meta.educationLevel = c.level as any;
      }

      // Chuẩn hóa định dạng thời gian Tháng MM/YYYY và mốc Học kỳ tự động
      if (meta.timeFrame) {
        const tf = formatTimeFrameAndSemester(meta.timeFrame, meta.semester);
        meta.timeFrame = tf.timeFrame;
        meta.semester = tf.semester;
      }

      // Tự động phân loại: Hoạt động sự kiện vs Trải nghiệm ngoại khóa / Dự án
      if (!meta.activityCategory) {
        const text = `${c.name || ''} ${meta.organizationFormat || ''} ${meta.themeName || ''}`.toLowerCase();
        if (
          text.includes('sự kiện') || 
          text.includes('lễ hội') || 
          text.includes('trung thu') || 
          text.includes('khai mạc') || 
          text.includes('sport day') || 
          text.includes('ngày hội') || 
          text.includes('bế mạc') ||
          text.includes('hội diễn') ||
          text.includes('hội thao')
        ) {
          meta.activityCategory = 'HOAT_DONG_SU_KIEN';
        } else {
          meta.activityCategory = 'TRAI_NGHIEM_DU_AN';
        }
      }

      // Với Hoạt động sự kiện: Chỉ tính vai trò tham gia của học sinh (không bắt buộc criteria rubric)
      if (meta.activityCategory === 'HOAT_DONG_SU_KIEN' && (!meta.evaluationConfig || meta.evaluationConfig.mode === 'CRITERIA')) {
        meta.evaluationConfig = {
          mode: 'ROLE_BASED',
          modeTitle: 'Ghi nhận tham gia & Vai trò học sinh',
          hasRoleAssessment: true,
          criteria: [],
          rolesList: meta.evaluationConfig?.rolesList || [
            'Trưởng nhóm / Điều phối viên học sinh',
            'Phó nhóm / Thư ký ghi chép',
            'Ban tổ chức / Tiết mục văn nghệ',
            'Thành viên tích cực / Nòng cốt',
            'Thành viên tham gia'
          ],
          completionBenchmark: 'Tham gia đầy đủ sự kiện'
        };
      }

      return {
        id: c.id,
        code: c.code,
        name: c.name,
        groupId: c.groupId,
        groupName: c.group?.name || '',
        typeId: c.typeId,
        typeName: c.type?.name || '',
        themeId: c.themeId,
        themeNameFromCat: c.theme?.name || '',
        level: c.level,
        status: c.status,
        recordsCount: c.records?.length || 0,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
        meta
      };
    });

    let filtered = parsedCatalogs;

    const categoryParam = searchParams.get('category');
    if (categoryParam && categoryParam !== 'ALL') {
      filtered = filtered.filter(item => item.meta.activityCategory === categoryParam);
    }

    if (academicYearId && academicYearId !== 'ALL') {
      let matchedYearName: string | null = null;
      const ayRecord = await prisma.academicYear.findFirst({
        where: { OR: [{ id: academicYearId }, { name: academicYearId }] },
        select: { id: true, name: true }
      });
      if (ayRecord) matchedYearName = ayRecord.name;

      filtered = filtered.filter(item => {
        const metaYr = item.meta.academicYearId;
        if (!metaYr) return true;
        return metaYr === academicYearId || (matchedYearName && metaYr === matchedYearName);
      });
    }
    if (level && level !== 'ALL') {
      filtered = filtered.filter(item => {
        if (Array.isArray(item.meta.educationLevels) && item.meta.educationLevels.length > 0) {
          return item.meta.educationLevels.includes(level as any);
        }
        return item.meta.educationLevel === level || item.level === level;
      });
    }
    if (programType && programType !== 'ALL') {
      filtered = filtered.filter(item => {
        if (Array.isArray(item.meta.programTypes) && item.meta.programTypes.length > 0) {
          return item.meta.programTypes.includes(programType as any);
        }
        return item.meta.programType === programType;
      });
    }
    if (sheetCode && sheetCode !== 'ALL') {
      filtered = filtered.filter(item => item.meta.sheetCode === sheetCode);
    }
    if (grade && grade !== 'ALL') {
      filtered = filtered.filter(item => item.meta.grades && item.meta.grades.includes(grade));
    }
    const statusParam = searchParams.get('status');
    if (statusParam && statusParam !== 'ALL') {
      filtered = filtered.filter(item => item.status === statusParam);
    }
    const monthParam = searchParams.get('month');
    if (monthParam && monthParam !== 'ALL') {
      filtered = filtered.filter(item => {
        const timeInfo = formatTimeFrameAndSemester(item.meta.timeFrame, item.meta.academicYearId || currentSchoolYearLabel(), item.meta.semester);
        if (monthParam === 'OTHER') {
          return timeInfo.month === null;
        }
        return timeInfo.month === parseInt(monthParam, 10);
      });
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      filtered = filtered.filter(item => 
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.meta.themeName && item.meta.themeName.toLowerCase().includes(q)) ||
        (item.meta.educationalContent && item.meta.educationalContent.toLowerCase().includes(q)) ||
        (item.meta.learningOutcomes && item.meta.learningOutcomes.toLowerCase().includes(q)) ||
        (item.meta.deliverables && item.meta.deliverables.toLowerCase().includes(q)) ||
        (item.meta.primarySubjectName && item.meta.primarySubjectName.toLowerCase().includes(q)) ||
        (item.meta.integratedSubjects && item.meta.integratedSubjects.toLowerCase().includes(q)) ||
        (item.meta.expectedLocation && item.meta.expectedLocation.toLowerCase().includes(q)) ||
        (item.meta.subjectTeacherName && item.meta.subjectTeacherName.toLowerCase().includes(q)) ||
        (item.meta.cthsTeacherName && item.meta.cthsTeacherName.toLowerCase().includes(q))
      );
    }

    // Sắp xếp mặc định theo Thời gian & HK giảm dần (năm mới nhất & tháng sau cùng trước)
    const getTimeSortScore = (item: any) => {
      const meta = item?.meta || {};
      const timeInfo = formatTimeFrameAndSemester(meta.timeFrame, meta.academicYearId || currentSchoolYearLabel(), meta.semester);
      const yr = timeInfo.year || 2026;
      const mo = timeInfo.month !== null ? timeInfo.month : (timeInfo.semester === 2 ? 6 : 9);
      const sem = timeInfo.semester || 1;
      return yr * 1000 + mo * 10 + sem;
    };

    filtered.sort((a, b) => {
      const scoreA = getTimeSortScore(a);
      const scoreB = getTimeSortScore(b);
      if (scoreA !== scoreB) {
        return scoreB - scoreA; // Giảm dần
      }
      return (a.code || '').localeCompare(b.code || '');
    });

    return NextResponse.json(filtered);
  } catch (error: any) {
    console.error('Error fetching activity catalogs:', error);
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    const isAllowed = await checkAdminOrCTHSPermission(session);
    if (!isAllowed) {
      return NextResponse.json({ error: 'Bạn không có quyền thêm mới Danh mục HĐTN & Ngoại khóa' }, { status: 403 });
    }

    const body = await req.json();
    const {
      name,
      code,
      meta = {}
    } = body;

    if (!name || !name.trim()) {
      return NextResponse.json({ error: 'Vui lòng nhập Tên hoạt động ngoại khóa' }, { status: 400 });
    }

    // Ensure fallback group & type
    let fallbackGroup = await prisma.activityCategory.findFirst({ where: { type: 'GROUP' } });
    if (!fallbackGroup) {
      fallbackGroup = await prisma.activityCategory.findFirst();
    }
    if (!fallbackGroup) {
      fallbackGroup = await prisma.activityCategory.create({
        data: {
          type: 'GROUP',
          code: 'HDTN_CHUNG',
          name: 'Hoạt động trải nghiệm chung'
        }
      });
    }

    let fallbackType = await prisma.activityCategory.findFirst({ where: { type: 'TYPE' } });
    if (!fallbackType) {
      fallbackType = fallbackGroup;
    }

    const recordCode = (code && code.trim()) ? code.trim() : `HDNK-${Date.now().toString().slice(-6)}`;
    
    // Check code duplication
    const existing = await prisma.activityCatalog.findUnique({ where: { code: recordCode } });
    const finalCode = existing ? `${recordCode}-${Math.floor(Math.random() * 1000)}` : recordCode;

    // Chuẩn hóa tên hoạt động theo Sentence Case
    const normalizedName = normalizeActivityName(name);

    // Chuẩn hóa thời gian Tháng MM/YYYY và mốc Học kỳ tự động
    if (meta.timeFrame) {
      const tf = formatTimeFrameAndSemester(meta.timeFrame, meta.semester);
      meta.timeFrame = tf.timeFrame;
      meta.semester = tf.semester;
    }

    const catalog = await prisma.activityCatalog.create({
      data: {
        code: finalCode,
        name: normalizedName,
        groupId: fallbackGroup.id,
        typeId: fallbackType.id,
        level: meta.educationLevel || 'TIEU_HOC',
        description: JSON.stringify(meta),
        status: body.status || 'ACTIVE'
      }
    });

    return NextResponse.json({
      success: true,
      catalog: {
        id: catalog.id,
        code: catalog.code,
        name: catalog.name,
        meta
      }
    });
  } catch (error: any) {
    console.error('Error creating activity catalog:', error);
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await auth();
    const isAllowed = await checkAdminOrCTHSPermission(session);
    if (!isAllowed) {
      return NextResponse.json({ error: 'Bạn không có quyền cập nhật Danh mục HĐTN & Ngoại khóa' }, { status: 403 });
    }

    const body = await req.json();
    const { 
      action, 
      ids = [], 
      teachers = [], 
      cthsTeacherId, 
      cthsTeacherCode, 
      cthsTeacherName, 
      cthsTeacherEmail, 
      status 
    } = body;

    // Action: Chuẩn hóa lại tên các hoạt động (Viết hoa đầu dòng, không viết hoa tất cả)
    if (action === 'NORMALIZE_NAMES') {
      const targetQuery = Array.isArray(ids) && ids.length > 0 
        ? { where: { id: { in: ids } } }
        : {};

      const itemsToNormalize = await prisma.activityCatalog.findMany(targetQuery);
      let updatedCount = 0;

      for (const item of itemsToNormalize) {
        const normalized = normalizeActivityName(item.name);
        if (normalized !== item.name) {
          await prisma.activityCatalog.update({
            where: { id: item.id },
            data: { name: normalized }
          });
          updatedCount++;
        }
      }

      return NextResponse.json({
        success: true,
        message: `Đã chuẩn hóa thành công ${updatedCount} tên hoạt động theo quy chuẩn viết hoa đầu dòng`,
        updatedCount,
        totalChecked: itemsToNormalize.length
      });
    }

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'Vui lòng chọn ít nhất một hoạt động' }, { status: 400 });
    }

    // Action: Chuyển trạng thái hàng loạt (HỦY / KÍCH HOẠT)
    if (action === 'BULK_UPDATE_STATUS') {
      const targetStatus = (status === 'CANCELLED' || status === 'HUY') ? 'CANCELLED' : 'ACTIVE';
      await prisma.activityCatalog.updateMany({
        where: { id: { in: ids } },
        data: { status: targetStatus }
      });

      return NextResponse.json({
        success: true,
        message: targetStatus === 'CANCELLED' 
          ? `Đã chuyển ${ids.length} hoạt động sang trạng thái HỦY` 
          : `Đã kích hoạt lại ${ids.length} hoạt động thành công`,
        count: ids.length,
        status: targetStatus
      });
    }

    // Action: Gán 1 hoặc nhiều GVBM Phụ trách theo Tổ chuyên môn
    if (action === 'BULK_ASSIGN_CTHS' || action === 'BULK_ASSIGN_GVBM') {
      const catalogs = await prisma.activityCatalog.findMany({
        where: { id: { in: ids } }
      });

      // Xác định danh sách giáo viên GVBM được gán
      let assignedTeachers: any[] = [];
      if (Array.isArray(teachers) && teachers.length > 0) {
        assignedTeachers = teachers.map((t: any) => ({
          id: t.id,
          teacherCode: t.teacherCode || '',
          teacherName: t.teacherName || '',
          email: t.email || '',
          phone: t.phone || '',
          campusCode: t.campusCode || '',
          campusName: t.campusName || '',
          departmentId: t.departmentId || '',
          departmentName: t.departmentName || '',
          position: t.position || ''
        }));
      } else if (cthsTeacherId) {
        assignedTeachers = [{
          id: cthsTeacherId,
          teacherCode: cthsTeacherCode || '',
          teacherName: cthsTeacherName || '',
          email: cthsTeacherEmail || '',
          departmentName: body.departmentName || ''
        }];
      }

      const combinedNames = assignedTeachers.map(t => t.teacherName).filter(Boolean).join(', ');
      const primaryTeacher = assignedTeachers[0] || null;
      const deptName = primaryTeacher?.departmentName || body.departmentName || '';
      const deptId = primaryTeacher?.departmentId || body.departmentId || '';

      let updatedCount = 0;
      for (const cat of catalogs) {
        let currentMeta: any = {};
        if (cat.description && cat.description.startsWith('{')) {
          try {
            currentMeta = JSON.parse(cat.description);
          } catch {}
        }

        const updatedMeta = {
          ...currentMeta,
          assignedTeachers: assignedTeachers,
          cthsTeachers: assignedTeachers, // backwards compatibility
          subjectTeacherId: primaryTeacher ? primaryTeacher.id : '',
          subjectTeacherCode: primaryTeacher ? primaryTeacher.teacherCode : '',
          subjectTeacherName: combinedNames,
          subjectTeacherEmail: primaryTeacher ? primaryTeacher.email : '',
          cthsTeacherId: primaryTeacher ? primaryTeacher.id : '',
          cthsTeacherCode: primaryTeacher ? primaryTeacher.teacherCode : '',
          cthsTeacherName: combinedNames,
          cthsTeacherEmail: primaryTeacher ? primaryTeacher.email : '',
          cthsTeacherPhone: primaryTeacher ? (primaryTeacher.phone || '') : '',
          cthsTeacherCampus: primaryTeacher ? (primaryTeacher.campusCode || primaryTeacher.campusName || '') : '',
          departmentId: deptId || currentMeta.departmentId || '',
          departmentName: deptName || currentMeta.departmentName || ''
        };

        await prisma.activityCatalog.update({
          where: { id: cat.id },
          data: {
            description: JSON.stringify(updatedMeta)
          }
        });
        updatedCount++;
      }

      const teacherInfoStr = assignedTeachers.length > 0
        ? `TCM (${deptName || 'Chuyên môn'}): ${combinedNames} (${assignedTeachers.length} GV)`
        : 'Gỡ bỏ phân công';

      return NextResponse.json({
        success: true,
        message: `Đã cập nhật GVBM phụ trách (${teacherInfoStr}) cho ${updatedCount} hoạt động thành công`,
        count: updatedCount,
        assignedCount: assignedTeachers.length
      });
    }

    return NextResponse.json({ error: 'Action không hợp lệ' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in bulk PUT catalogs:', error);
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const session = await auth();
    const isAllowed = await checkAdminOrCTHSPermission(session);
    if (!isAllowed) {
      return NextResponse.json({ error: 'Bạn không có quyền xóa Danh mục HĐTN & Ngoại khóa' }, { status: 403 });
    }

    const body = await req.json();
    const { ids = [], forceDelete = false, cancelInstead = false } = body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ error: 'Vui lòng chọn ít nhất một hoạt động' }, { status: 400 });
    }

    // Nếu người dùng chọn phương án "Chuyển sang trạng thái HỦY"
    if (cancelInstead) {
      await prisma.activityCatalog.updateMany({
        where: { id: { in: ids } },
        data: { status: 'CANCELLED' }
      });
      return NextResponse.json({
        success: true,
        message: `Đã chuyển ${ids.length} hoạt động sang trạng thái HỦY thành công`,
        count: ids.length,
        status: 'CANCELLED'
      });
    }

    const catalogs = await prisma.activityCatalog.findMany({
      where: { id: { in: ids } },
      include: {
        records: {
          select: {
            id: true,
            participants: { select: { id: true } }
          }
        }
      }
    });

    if (catalogs.length === 0) {
      return NextResponse.json({ error: 'Không tìm thấy hoạt động cần xóa' }, { status: 404 });
    }

    // Kiểm tra hoạt động đã có học sinh tham gia đánh giá
    const withParticipants = catalogs.filter(c => c.records.some(r => r.participants.length > 0));
    if (withParticipants.length > 0 && !forceDelete) {
      return NextResponse.json({
        error: `Không thể xóa vĩnh viễn vì có ${withParticipants.length} hoạt động (${withParticipants.map(c => `"${c.name}"`).join(', ')}) đã có học sinh tham gia đánh giá.`,
        canCancelInstead: true,
        withParticipantsCount: withParticipants.length,
        withParticipantsNames: withParticipants.map(c => c.name)
      }, { status: 400 });
    }

    // Xóa triệt để các participants, evidences, records nếu forceDelete = true
    const recordIds = catalogs.flatMap(c => c.records.map(r => r.id));
    if (recordIds.length > 0) {
      await prisma.activityParticipant.deleteMany({
        where: { recordId: { in: recordIds } }
      });
      await prisma.activityEvidence.deleteMany({
        where: { recordId: { in: recordIds } }
      });
      await prisma.activityRecord.deleteMany({
        where: { id: { in: recordIds } }
      });
    }

    const deleteResult = await prisma.activityCatalog.deleteMany({
      where: { id: { in: ids } }
    });

    return NextResponse.json({
      success: true,
      message: `Đã xóa thành công ${deleteResult.count} hoạt động khỏi danh mục`,
      count: deleteResult.count
    });
  } catch (error: any) {
    console.error('Error bulk deleting catalogs:', error);
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}

