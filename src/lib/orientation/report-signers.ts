import {
  isGdcsOrBghEntranceRole,
  isKtdbclEntranceRole,
  isOfficiallyApprovedConclusion,
  isSuperAdminRole,
} from "@/lib/entrance-progress/constants";

export interface CampusDirectorInfo {
  id?: string | null;
  fullName?: string | null;
  role?: string | null;
  email?: string | null;
  campusCode?: string | null;
  campusName?: string | null;
}

export interface AssignedTeacherInfo {
  teacherId?: string | null;
  userId?: string | null;
  teacherName?: string | null;
  fullName?: string | null;
  roleCategory?: "ORIENTATION" | "PSYCHOLOGY" | "SUBJECT" | string;
  roleBadge?: string | null;
  subjectLabel?: string | null;
  subjects?: string[];
  isDirectScorer?: boolean;
}

export interface ResolveReportSignersInput {
  student?: any;
  orientationData?: any;
  parsedPsych?: any;
  hasRealPsychData?: boolean;
  pvdhRecord?: any;
  verificationInfo?: any;
  campusName?: string;
  campusDirector?: CampusDirectorInfo | null;
  signatureUserRole?: string | null;
  assignedOrientationTeacher?: AssignedTeacherInfo | null;
  assignedOrientationTeachers?: AssignedTeacherInfo[];
  assignedSurveyTeachers?: AssignedTeacherInfo[];
  assignedPsychologyTeachers?: AssignedTeacherInfo[];
}

export interface ResolvedReportSigners {
  psychology: {
    teacherName: string;
    isSigned: boolean;
    signedAtFormatted: string;
    signatureHash: string;
  };
  examinerOrientation: {
    primaryName: string;
    roleSubtitle: string;
    additionalExaminers: string[];
    hasDigitalSign: boolean;
    digitalSignName: string;
    digitalSignTime: string;
    digitalSignHash: string;
  };
  qlcm: {
    displayName: string;
    isVerified: boolean;
    subtitle: string;
  };
  councilDirector: {
    displayName: string;
    approverLabel: string;
    isApproved: boolean;
    approvedViaEmail: boolean;
    subtitle: string;
  };
}

const GENERIC_GDCS_PLACEHOLDERS = [
  "giám đốc cơ sở",
  "gđcs",
  "giám đốc cơ sở (duyệt qua email)",
  "hội đồng tuyển sinh",
  "ban giám đốc cơ sở",
  "hệ thống ghi nhận",
];

function cleanName(val?: string | null): string {
  return String(val || "")
    .replace(/\s*\((GĐCS|GDCS|BGH|Duyệt qua Email|Giám đốc Cơ sở)\)\s*/gi, "")
    .trim();
}

function isGenericGdcsPlaceholder(val?: string | null): boolean {
  const norm = String(val || "").trim().toLowerCase();
  if (!norm) return true;
  return (
    GENERIC_GDCS_PLACEHOLDERS.includes(norm) ||
    norm.includes("duyệt qua email") ||
    /^gđcs\s+/i.test(norm) ||
    /^giám đốc cơ sở/i.test(norm)
  );
}

function isGenericTeacherPlaceholder(val?: string | null): boolean {
  const norm = String(val || "").trim().toLowerCase();
  if (!norm) return true;
  return [
    "giáo viên khảo sát",
    "giáo viên thực hiện",
    "giáo viên chấm",
    "giáo viên tâm lý học đường",
    "giáo viên",
    "hội đồng khảo sát",
    "gv định hướng",
    "tổ tâm lý học đường",
  ].includes(norm);
}

export function isAuthorizedApprovalRole(role?: string | null): boolean {
  const upper = String(role || "").trim().toUpperCase();
  if (!upper) return false;
  return (
    isSuperAdminRole(upper) ||
    isKtdbclEntranceRole(upper) ||
    isGdcsOrBghEntranceRole(upper) ||
    ["BAN_GD", "BGD", "HIEU_TRUONG", "HT", "PHT", "TB_DHCM"].includes(upper)
  );
}

function samePersonName(a?: string | null, b?: string | null): boolean {
  const na = cleanName(a).toLowerCase();
  const nb = cleanName(b).toLowerCase();
  return Boolean(na && nb && na === nb);
}

function findScoreByMatcher(scores: any[], matcher: (code: string, name: string) => boolean): any | null {
  if (!Array.isArray(scores)) return null;
  return (
    scores.find((sc: any) => {
      const code = String(sc?.subject?.code || "").toLowerCase();
      const name = String(sc?.subject?.name || sc?.subjectName || "").toLowerCase().normalize("NFC");
      return matcher(code, name);
    }) || null
  );
}

function parseTciMeta(tciScore: any): any | null {
  if (!tciScore?.comments) return null;
  try {
    const parsed = typeof tciScore.comments === "string" ? JSON.parse(tciScore.comments) : tciScore.comments;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of arr) {
      if (typeof item === "string" && item.includes('"_tciMeta"')) {
        try {
          const obj = JSON.parse(item);
          if (obj?._tciMeta) return obj._tciMeta;
        } catch {
          // ignore malformed item
        }
      }
    }
  } catch {
    // ignore malformed comments
  }
  return null;
}

function extractHistoryApproverFromDirectorNote(directorNote?: string | null): string {
  const raw = String(directorNote || "");
  if (!raw.includes("--- LỊCH SỬ XÉT DUYỆT")) return "";
  const historyPart = raw.split("--- LỊCH SỬ XÉT DUYỆT")[1] || "";
  const lines = historyPart
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith("•"));
  for (const line of lines) {
    const segs = line.split("|").map((s) => s.trim());
    if (segs.length >= 2) {
      const candidate = cleanName(segs[1]);
      if (candidate && !isGenericGdcsPlaceholder(candidate)) {
        return candidate;
      }
    }
  }
  return "";
}

function formatDateTimeVi(val?: string | Date | null): string {
  if (!val) return "";
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("vi-VN");
  } catch {
    return "";
  }
}

export function resolveReportSigners(input: ResolveReportSignersInput): ResolvedReportSigners {
  const {
    student,
    orientationData,
    parsedPsych,
    hasRealPsychData = false,
    pvdhRecord,
    verificationInfo,
    campusName = "Sky-Line",
    campusDirector,
    signatureUserRole,
    assignedOrientationTeacher,
    assignedOrientationTeachers = [],
    assignedSurveyTeachers = [],
    assignedPsychologyTeachers = [],
  } = input;

  const scores: any[] = Array.isArray(student?.scores) ? student.scores : [];
  const tlyScore = findScoreByMatcher(scores, (code, name) => code.includes("tly") || name.includes("tâm lý"));
  const tciScore = findScoreByMatcher(
    scores,
    (code, name) => code.includes("tci") || code.includes("cpt") || name.includes("chuẩn phát triển")
  );
  const tciMeta = parseTciMeta(tciScore);

  const directorNameFromCampus = cleanName(
    campusDirector?.fullName || student?.batch?.campus?.manager?.fullName || ""
  );

  // -------------------------------------------------------------------------
  // 1. HỘI ĐỒNG TUYỂN SINH / GIÁM ĐỐC CƠ SỞ (theo phân quyền)
  // -------------------------------------------------------------------------
  const admissionResult = String(student?.admissionResult || "").trim();
  const isApproved = isOfficiallyApprovedConclusion(admissionResult);
  const directorNoteStr = String(student?.directorNote || "");
  const approvedViaEmail = /phê duyệt qua email|duyệt qua email/i.test(directorNoteStr);

  const rawSigName = String(student?.signatureName || "").trim();
  const cleanedSigName = cleanName(rawSigName);
  const sigExplicitlyTaggedGdcs = /\((GĐCS|GDCS|BGH)\)/i.test(rawSigName);
  const sigMatchesCampusDirector =
    Boolean(cleanedSigName && directorNameFromCampus && samePersonName(cleanedSigName, directorNameFromCampus));
  const sigRoleAuthorized = isAuthorizedApprovalRole(signatureUserRole);

  // student.signatureName chỉ hợp lệ làm Người duyệt/GĐCS khi:
  // - không phải placeholder chung chung ("Giám đốc Cơ sở (Duyệt qua Email)"...)
  // - VÀ (role trong DB có quyền duyệt Bước 6, HOẶC khớp tên GĐCS Cơ sở, HOẶC gắn nhãn (GĐCS)/(BGH),
  //       HOẶC không có role trong DB nhưng hồ sơ đã duyệt và tên không trùng GV khảo sát thường)
  const regularExaminerNames = new Set<string>();
  for (const sc of scores) {
    if (sc?.teacherName && !isGenericTeacherPlaceholder(sc.teacherName)) {
      regularExaminerNames.add(cleanName(sc.teacherName).toLowerCase());
    }
  }
  for (const t of [...assignedSurveyTeachers, ...assignedOrientationTeachers, ...assignedPsychologyTeachers]) {
    const nm = cleanName(t?.teacherName || t?.fullName);
    if (nm && !isGenericTeacherPlaceholder(nm)) regularExaminerNames.add(nm.toLowerCase());
  }

  const isSigValidApprover =
    Boolean(cleanedSigName) &&
    !isGenericGdcsPlaceholder(rawSigName) &&
    (sigRoleAuthorized ||
      sigMatchesCampusDirector ||
      sigExplicitlyTaggedGdcs ||
      (!signatureUserRole && isApproved && !regularExaminerNames.has(cleanedSigName.toLowerCase())));

  const historyApprover = extractHistoryApproverFromDirectorNote(directorNoteStr);
  const historyApproverValid =
    Boolean(historyApprover) &&
    (samePersonName(historyApprover, directorNameFromCampus) ||
      !regularExaminerNames.has(historyApprover.toLowerCase()));

  const fallbackCampusDirectorLabel =
    campusName && campusName !== "Sky-Line" ? `GĐCS ${campusName}` : "Hội đồng Tuyển sinh";

  const resolvedDirectorName =
    (isSigValidApprover ? cleanedSigName : "") ||
    (historyApproverValid ? historyApprover : "") ||
    directorNameFromCampus ||
    fallbackCampusDirectorLabel;

  const councilDirector = {
    displayName: resolvedDirectorName,
    approverLabel: isApproved
      ? resolvedDirectorName
      : directorNameFromCampus
      ? `Chờ phê duyệt (${directorNameFromCampus})`
      : "Chờ GĐCS phê duyệt",
    isApproved,
    approvedViaEmail,
    subtitle: isApproved
      ? approvedViaEmail
        ? "Đã phê duyệt kết quả xét tuyển (qua Email)"
        : "Đã phê duyệt kết quả xét tuyển"
      : "Phê duyệt kết quả xét tuyển",
  };

  // -------------------------------------------------------------------------
  // 2. GV TÂM LÝ PHỤ TRÁCH (theo phân công & chấm điểm thực tế — KHÔNG lấy student.signatureName)
  // -------------------------------------------------------------------------
  const assignedPsychName =
    cleanName(assignedPsychologyTeachers[0]?.fullName || assignedPsychologyTeachers[0]?.teacherName) ||
    cleanName(
      assignedSurveyTeachers.find((t) => t.roleCategory === "PSYCHOLOGY")?.teacherName ||
        assignedSurveyTeachers.find((t) => t.roleCategory === "PSYCHOLOGY")?.fullName
    );

  const realPsychSignedBy =
    hasRealPsychData && parsedPsych?.digitalSignature?.signedBy && !isGenericTeacherPlaceholder(parsedPsych.digitalSignature.signedBy)
      ? cleanName(parsedPsych.digitalSignature.signedBy)
      : "";

  const tlyScoreTeacherName =
    tlyScore?.teacherName && !isGenericTeacherPlaceholder(tlyScore.teacherName)
      ? cleanName(tlyScore.teacherName)
      : "";

  const psychTeacherFromRecord =
    orientationData?.psychologyTeacherName && !isGenericTeacherPlaceholder(orientationData.psychologyTeacherName)
      ? cleanName(orientationData.psychologyTeacherName)
      : "";

  const psychReporterName =
    parsedPsych?.reportedToGdcs?.reporterName && !isGenericTeacherPlaceholder(parsedPsych.reportedToGdcs.reporterName)
      ? cleanName(parsedPsych.reportedToGdcs.reporterName)
      : "";

  const psychAssessedBy =
    parsedPsych?.assessedBy && !isGenericTeacherPlaceholder(parsedPsych.assessedBy)
      ? cleanName(parsedPsych.assessedBy)
      : "";

  const resolvedPsychTeacherName =
    realPsychSignedBy ||
    psychTeacherFromRecord ||
    tlyScoreTeacherName ||
    assignedPsychName ||
    psychReporterName ||
    psychAssessedBy ||
    "Tổ Tâm lý Học đường";

  const isPsychSigned = Boolean(
    (hasRealPsychData && parsedPsych?.digitalSignature?.isSigned) ||
      (tlyScore && Boolean(tlyScoreTeacherName || assignedPsychName || psychTeacherFromRecord))
  );

  const psychSignedAtFormatted =
    (hasRealPsychData && parsedPsych?.digitalSignature?.signedAtFormatted) ||
    parsedPsych?.reportedToGdcs?.reportedAtFormatted ||
    formatDateTimeVi(hasRealPsychData ? parsedPsych?.digitalSignature?.signedAt : tlyScore?.updatedAt) ||
    (isPsychSigned ? "Đã xác thực" : "");

  const psychSignatureHash =
    (hasRealPsychData && parsedPsych?.digitalSignature?.signatureHash) ||
    `SQMS-SIGN-TLY-${student?.studentCode || String(student?.id || "").slice(0, 8)}`;

  // -------------------------------------------------------------------------
  // 3. GIÁO VIÊN KHẢO SÁT / ĐỊNH HƯỚNG (theo phân công & thực hiện thực tế)
  // -------------------------------------------------------------------------
  const pvdhInterviewerName =
    cleanName(pvdhRecord?.studentInterviewerName) || cleanName(pvdhRecord?.parentInterviewerName) || "";

  const orientRecInterviewer =
    orientationData?.interviewerName && !isGenericTeacherPlaceholder(orientationData.interviewerName)
      ? cleanName(orientationData.interviewerName)
      : "";

  const assignedOrientName =
    cleanName(assignedOrientationTeacher?.teacherName || assignedOrientationTeacher?.fullName) ||
    cleanName(assignedOrientationTeachers[0]?.teacherName || assignedOrientationTeachers[0]?.fullName) ||
    cleanName(
      assignedSurveyTeachers.find((t) => t.roleCategory === "ORIENTATION")?.teacherName ||
        assignedSurveyTeachers.find((t) => t.roleCategory === "ORIENTATION")?.fullName
    );

  // Kiểm tra xem GĐCS có thực sự được phân công khảo sát/định hướng không; nếu KHÔNG thì tránh lấy nhầm tên GĐCS
  const isDirectorExplicitlyAssigned = Boolean(
    directorNameFromCampus &&
      (samePersonName(pvdhInterviewerName, directorNameFromCampus) ||
        samePersonName(assignedOrientName, directorNameFromCampus) ||
        assignedSurveyTeachers.some((t) => samePersonName(t.teacherName || t.fullName, directorNameFromCampus)) ||
        scores.some((sc) => samePersonName(sc?.teacherName, directorNameFromCampus)))
  );

  const safeOrientRecInterviewer =
    orientRecInterviewer &&
    (!directorNameFromCampus || !samePersonName(orientRecInterviewer, directorNameFromCampus) || isDirectorExplicitlyAssigned)
      ? orientRecInterviewer
      : "";

  const tciTeacherName =
    cleanName(tciMeta?.signerName) ||
    (tciScore?.teacherName && !isGenericTeacherPlaceholder(tciScore.teacherName) ? cleanName(tciScore.teacherName) : "");

  const firstDirectSubjectScorer = scores
    .filter((sc) => sc?.teacherName && !isGenericTeacherPlaceholder(sc.teacherName))
    .map((sc) => ({
      name: cleanName(sc.teacherName),
      subject: String(sc?.subject?.name || sc?.subjectName || "Khảo sát"),
      updatedAt: sc?.updatedAt,
    }))[0];

  const firstAssignedSubjectTeacher = assignedSurveyTeachers
    .filter((t) => t.roleCategory === "SUBJECT")
    .map((t) => cleanName(t.teacherName || t.fullName))
    .find((n) => n && !isGenericTeacherPlaceholder(n));

  let primaryExaminerName = "";
  let primaryExaminerRole = "Ký và ghi rõ họ tên";
  let hasExaminerDigitalSign = false;
  let digitalSignName = "";
  let digitalSignTime = "";
  let digitalSignHash = "";

  if (pvdhInterviewerName) {
    primaryExaminerName = pvdhInterviewerName;
    primaryExaminerRole = "GV Phỏng vấn định hướng";
    if (pvdhRecord?.status === "LOCKED" || pvdhRecord?.status === "CONFIRMED") {
      hasExaminerDigitalSign = true;
      digitalSignName = pvdhInterviewerName;
      digitalSignTime = formatDateTimeVi(pvdhRecord?.lockedAt || pvdhRecord?.updatedAt) || "Đã xác thực";
      digitalSignHash = `SQMS-SIGN-PVDH-${student?.studentCode || String(student?.id || "").slice(0, 8)}`;
    }
  } else if (safeOrientRecInterviewer) {
    primaryExaminerName = safeOrientRecInterviewer;
    primaryExaminerRole = "GV Phỏng vấn định hướng";
  } else if (assignedOrientName && !isGenericTeacherPlaceholder(assignedOrientName)) {
    primaryExaminerName = assignedOrientName;
    primaryExaminerRole = "GV Định hướng theo phân công";
  } else if (tciTeacherName) {
    primaryExaminerName = tciTeacherName;
    primaryExaminerRole = "GV Khảo sát (TCI)";
    if (tciMeta?.signatureStatus === "SIGNED") {
      hasExaminerDigitalSign = true;
      digitalSignName = tciTeacherName;
      digitalSignTime = formatDateTimeVi(tciMeta?.signedAt || tciScore?.updatedAt) || "Đã xác thực";
      digitalSignHash = `SQMS-SIGN-TCI-${student?.studentCode || String(student?.id || "").slice(0, 8)}`;
    }
  } else if (firstDirectSubjectScorer?.name) {
    primaryExaminerName = firstDirectSubjectScorer.name;
    primaryExaminerRole = `GV Khảo sát (${firstDirectSubjectScorer.subject})`;
  } else if (firstAssignedSubjectTeacher) {
    primaryExaminerName = firstAssignedSubjectTeacher;
    primaryExaminerRole = "GV Khảo sát theo phân công";
  } else if (!isGenericTeacherPlaceholder(resolvedPsychTeacherName)) {
    primaryExaminerName = resolvedPsychTeacherName;
    primaryExaminerRole = "GV Tâm lý học đường";
  } else {
    primaryExaminerName = "Giáo viên khảo sát / định hướng";
    primaryExaminerRole = "Ký và ghi rõ họ tên";
  }

  // Nếu GV chính trùng với GV Tâm lý đã ký điện tử thực sự -> hiển thị dấu ký điện tử của GV Tâm lý đó
  if (!hasExaminerDigitalSign && isPsychSigned && samePersonName(primaryExaminerName, resolvedPsychTeacherName)) {
    hasExaminerDigitalSign = true;
    digitalSignName = resolvedPsychTeacherName;
    digitalSignTime = psychSignedAtFormatted;
    digitalSignHash = psychSignatureHash;
  }

  // Nếu GV chính trùng với GV TCI đã ký điện tử -> hiển thị dấu ký điện tử TCI
  if (!hasExaminerDigitalSign && tciMeta?.signatureStatus === "SIGNED" && samePersonName(primaryExaminerName, tciTeacherName)) {
    hasExaminerDigitalSign = true;
    digitalSignName = tciTeacherName;
    digitalSignTime = formatDateTimeVi(tciMeta?.signedAt || tciScore?.updatedAt) || "Đã xác thực";
    digitalSignHash = `SQMS-SIGN-TCI-${student?.studentCode || String(student?.id || "").slice(0, 8)}`;
  }

  // Thu thập thêm các GV phối hợp khảo sát khác (nếu có nhiều GV chấm/phân công cho cùng HS)
  const additionalSet = new Map<string, string>();
  const addAdditional = (name?: string | null, tag?: string) => {
    const cn = cleanName(name);
    if (!cn || isGenericTeacherPlaceholder(cn)) return;
    if (samePersonName(cn, primaryExaminerName)) return;
    const key = cn.toLowerCase();
    if (!additionalSet.has(key)) {
      additionalSet.set(key, tag ? `${cn} (${tag})` : cn);
    }
  };

  if (tciTeacherName) addAdditional(tciTeacherName, "TCI");
  if (!isGenericTeacherPlaceholder(resolvedPsychTeacherName)) {
    addAdditional(resolvedPsychTeacherName, "Tâm lý");
  }
  for (const sc of scores) {
    if (sc?.teacherName && !isGenericTeacherPlaceholder(sc.teacherName)) {
      addAdditional(sc.teacherName, sc?.subject?.name || sc?.subjectName || "KS");
    }
  }

  // -------------------------------------------------------------------------
  // 4. QUẢN LÝ CHUYÊN MÔN (QLCM)
  // -------------------------------------------------------------------------
  const qlcmName =
    cleanName(verificationInfo?.verifiedBy || verificationInfo?.verifierName || pvdhRecord?.lockedByName) ||
    "Ban Chuyên môn Cơ sở";
  const qlcmVerified = verificationInfo?.status === "VERIFIED" || pvdhRecord?.status === "LOCKED";

  return {
    psychology: {
      teacherName: resolvedPsychTeacherName,
      isSigned: isPsychSigned,
      signedAtFormatted: psychSignedAtFormatted,
      signatureHash: psychSignatureHash,
    },
    examinerOrientation: {
      primaryName: primaryExaminerName,
      roleSubtitle: primaryExaminerRole,
      additionalExaminers: Array.from(additionalSet.values()),
      hasDigitalSign: hasExaminerDigitalSign,
      digitalSignName: digitalSignName || primaryExaminerName,
      digitalSignTime: digitalSignTime || "Đã xác thực",
      digitalSignHash: digitalSignHash || `SQMS-SIGN-${student?.studentCode || String(student?.id || "").slice(0, 8)}`,
    },
    qlcm: {
      displayName: qlcmName,
      isVerified: qlcmVerified,
      subtitle: qlcmVerified ? "Đã thẩm định chuyên môn" : "Ký xác nhận hồ sơ",
    },
    councilDirector,
  };
}
