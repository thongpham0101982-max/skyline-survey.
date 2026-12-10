'use client';

import React, { useState, useEffect } from 'react';
import {
  X,
  Search,
  Shield,
  Award,
  CheckCircle2,
  AlertTriangle,
  FileText,
  UserCheck,
  Bell,
  Loader2,
  Save,
  GraduationCap,
  Link2,
} from 'lucide-react';
import {
  CAM_MAIN_SCALE_RANGE,
  EXAM_FAMILY_META,
  EXAM_TYPE_META,
  YLE_SKYLINE_GROUPS,
  ExamFamilyCode,
  ExamTypeCode,
  auditCamMainResult,
  calculateOfficialIeltsOverall,
  classifyCheckpoint50Score,
  classifyCheckpointLegacy6Score,
  classifyKetScale,
  classifyPetScale,
  classifyYleShieldGroup,
  formatCamCefrLabel,
  formatCamGradeShortLabel,
  formatYleResultCode,
  parseYleResultCode,
  suggestPearsonBandReference,
} from '@/lib/intl-exams/ruleEngine';
import {
  SaveExamResultInput,
  getStudentsByClassForIntlExamAction,
  saveIntlExamResultAction,
  searchStudentsForIntlExamAction,
} from '../actions';
import { DateInput } from "@/components/ui/date-input"

interface Props {
  isOpen: boolean;
  onClose: () => void;
  editingRecord?: any | null;
  preselectedStudent?: any | null;
  defaultExamFamily?: ExamFamilyCode;
  defaultExamType?: ExamTypeCode;
  defaultAcademicYear?: string;
  ssmCampuses?: Array<{ id: string; campusCode: string; campusName: string }>;
  ssmClasses?: Array<{
    id: string;
    classCode: string;
    className: string;
    grade: string;
    campusId: string;
    campusCode: string;
    campusName: string;
    academicYearName: string;
    educationSystem: string;
    studentCount?: number;
  }>;
  onSaved: (meta?: {
    studentName: string;
    examType: ExamTypeCode;
    examFamily: ExamFamilyCode;
    academicYearText: string;
    isEdit: boolean;
  }) => void;
}

export default function SpecializedEntryModal({
  isOpen,
  onClose,
  editingRecord,
  preselectedStudent,
  defaultExamFamily = 'CAMBRIDGE_YLE',
  defaultExamType,
  defaultAcademicYear = '',
  ssmCampuses = [],
  ssmClasses = [],
  onSaved,
}: Props) {
  const resolvedCurrentYear =
    (defaultAcademicYear && defaultAcademicYear !== 'ALL' ? defaultAcademicYear : '') ||
    ssmClasses[0]?.academicYearName ||
    '';

  const availableAcademicYears = Array.from(
    new Set([resolvedCurrentYear, editingRecord?.academicYearText || ''].filter(Boolean))
  );

  const [examFamily, setExamFamily] = useState<ExamFamilyCode>(defaultExamFamily);
  const [examType, setExamType] = useState<ExamTypeCode>('STARTERS');
  const [academicYearText, setAcademicYearText] = useState(resolvedCurrentYear);
  const [semesterCode, setSemesterCode] = useState<'HK1' | 'HK2' | 'SUMMER'>('HK1');
  const [examMonth, setExamMonth] = useState<string>('10');
  const [examDate, setExamDate] = useState('');
  const [sittingStatus, setSittingStatus] = useState<'COMPLETED' | 'ABSENT'>('COMPLETED');
  const [isHistoricalOverallOnly, setIsHistoricalOverallOnly] = useState(false);

  // Student info (Strictly auto-populated from SSM)
  const [studentId, setStudentId] = useState<string | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [studentName, setStudentName] = useState('');
  const [studentDob, setStudentDob] = useState('');
  const [campusCode, setCampusCode] = useState('');
  const [grade, setGrade] = useState('');
  const [className, setClassName] = useState('');
  const [eduSystem, setEduSystem] = useState('');

  // SSM Directory cascade selector (Campus -> Class -> Student)
  const [pickerCampusCode, setPickerCampusCode] = useState<string>('ALL');
  const [pickerClassId, setPickerClassId] = useState<string>('');
  const [classStudents, setClassStudents] = useState<any[]>([]);
  const [loadingClassStudents, setLoadingClassStudents] = useState(false);

  // Student search autocomplete
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // 1. YLE Fields
  const [yleRw, setYleRw] = useState<number>(5);
  const [yleListening, setYleListening] = useState<number>(5);
  const [yleSpeaking, setYleSpeaking] = useState<number>(5);
  const [yleQuickCode, setYleQuickCode] = useState('RW5-L5-S5');
  const [yleTotalOnly, setYleTotalOnly] = useState<number>(15);

  // 2. KET / PET Fields
  const [camReading, setCamReading] = useState<string>('135');
  const [camWriting, setCamWriting] = useState<string>('135');
  const [camListening, setCamListening] = useState<string>('140');
  const [camSpeaking, setCamSpeaking] = useState<string>('142');
  const [camOverallScale, setCamOverallScale] = useState<string>('138');
  const [camRawStatement, setCamRawStatement] = useState<string>('');

  // 3. IELTS Fields
  const [ieltsListening, setIeltsListening] = useState<string>('7.0');
  const [ieltsReading, setIeltsReading] = useState<string>('7.0');
  const [ieltsWriting, setIeltsWriting] = useState<string>('6.0');
  const [ieltsSpeaking, setIeltsSpeaking] = useState<string>('6.5');
  const [ieltsOverallBand, setIeltsOverallBand] = useState<string>('6.5');

  // 4. Pearson Edexcel Fields (Math, Science, English)
  const [pearsonMathScore, setPearsonMathScore] = useState<string>('52');
  const [pearsonMathBand, setPearsonMathBand] = useState<string>('P3');
  const [pearsonSciScore, setPearsonSciScore] = useState<string>('46');
  const [pearsonSciBand, setPearsonSciBand] = useState<string>('P2');
  const [pearsonEngScore, setPearsonEngScore] = useState<string>('');
  const [pearsonEngBand, setPearsonEngBand] = useState<string>('');

  // 5. Cambridge Checkpoint Fields (ESL, Math, Science)
  const [chkScaleType, setChkScaleType] = useState<'CHECKPOINT_50' | 'CHECKPOINT_6'>('CHECKPOINT_50');
  const [chkEslScore, setChkEslScore] = useState<string>('38');
  const [chkEslBand, setChkEslBand] = useState<string>('HIGH');
  const [chkMathScore, setChkMathScore] = useState<string>('44');
  const [chkMathBand, setChkMathBand] = useState<string>('OUTSTANDING');
  const [chkSciScore, setChkSciScore] = useState<string>('36');
  const [chkSciBand, setChkSciBand] = useState<string>('HIGH');

  // Certificate & Statement fields
  const [certificateNumber, setCertificateNumber] = useState('');
  const [candidateNumber, setCandidateNumber] = useState('');
  const [centerNumber, setCenterNumber] = useState('');
  const [certificateStatus, setCertificateStatus] = useState('PENDING');
  const [certificateFileUrl, setCertificateFileUrl] = useState('');
  const [statementFileUrl, setStatementFileUrl] = useState('');
  const [issueDate, setIssueDate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [autoNotifyStakeholders, setAutoNotifyStakeholders] = useState(true);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSearchQuery('');
    setSearchResults([]);

    const resetScoreAndCertFields = () => {
      setSemesterCode('HK1');
      setExamMonth('10');
      setExamDate('');
      setSittingStatus('COMPLETED');
      setIsHistoricalOverallOnly(false);

      setYleRw(5);
      setYleListening(5);
      setYleSpeaking(5);
      setYleQuickCode('RW5-L5-S5');
      setYleTotalOnly(15);

      setCamReading('135');
      setCamWriting('135');
      setCamListening('140');
      setCamSpeaking('142');
      setCamOverallScale('138');
      setCamRawStatement('');

      setIeltsListening('7.0');
      setIeltsReading('7.0');
      setIeltsWriting('6.0');
      setIeltsSpeaking('6.5');
      setIeltsOverallBand('6.5');

      setPearsonMathScore('52');
      setPearsonMathBand('P3');
      setPearsonSciScore('46');
      setPearsonSciBand('P2');
      setPearsonEngScore('');
      setPearsonEngBand('');

      setChkScaleType('CHECKPOINT_50');
      setChkEslScore('38');
      setChkEslBand('HIGH');
      setChkMathScore('44');
      setChkMathBand('OUTSTANDING');
      setChkSciScore('36');
      setChkSciBand('HIGH');

      setCertificateNumber('');
      setCandidateNumber('');
      setCenterNumber('');
      setCertificateStatus('PENDING');
      setCertificateFileUrl('');
      setStatementFileUrl('');
      setIssueDate('');
      setRemarks('');
      setAutoNotifyStakeholders(true);
    };

    if (editingRecord) {
      resetScoreAndCertFields();
      setExamFamily(editingRecord.examFamily);
      setExamType(editingRecord.examType);
      setAcademicYearText(editingRecord.academicYearText || resolvedCurrentYear);
      setSemesterCode(editingRecord.semesterCode || 'HK1');
      setExamMonth(editingRecord.examMonth ? String(editingRecord.examMonth) : '10');
      setExamDate(editingRecord.examDate ? editingRecord.examDate.slice(0, 10) : '');
      setSittingStatus(editingRecord.sittingStatus || 'COMPLETED');
      setIsHistoricalOverallOnly(editingRecord.dataCompleteness === 'HISTORICAL_OVERALL_ONLY');
      setStudentId(editingRecord.studentId || null);
      setStudentCode(editingRecord.studentCodeSnapshot || '');
      setStudentName(editingRecord.studentNameSnapshot || '');
      setStudentDob(editingRecord.studentDobSnapshot ? editingRecord.studentDobSnapshot.slice(0, 10) : '');
      setCampusCode(editingRecord.campusCodeSnapshot || 'CS1');
      setGrade(editingRecord.gradeSnapshot || '');
      setClassName(editingRecord.classNameSnapshot || '');
      setEduSystem(editingRecord.eduSystemSnapshot || 'Hội nhập');
      setPickerCampusCode(editingRecord.campusCodeSnapshot || 'ALL');

      const matchedClass = ssmClasses.find(
        (cl) =>
          cl.className === editingRecord.classNameSnapshot &&
          (!editingRecord.campusCodeSnapshot || cl.campusCode === editingRecord.campusCodeSnapshot) &&
          (!editingRecord.academicYearText || cl.academicYearName === editingRecord.academicYearText)
      );
      if (matchedClass) {
        setPickerClassId(matchedClass.id);
        getStudentsByClassForIntlExamAction(matchedClass.id)
          .then((list) => setClassStudents(list))
          .catch(() => setClassStudents([]));
      } else {
        setPickerClassId('');
        setClassStudents([]);
      }

      const skills = editingRecord.skillResults || [];
      if (editingRecord.examFamily === 'CAMBRIDGE_YLE') {
        const rw = skills.find((s: any) => s.componentCode === 'RW')?.numericScore ?? 5;
        const l = skills.find((s: any) => s.componentCode === 'LISTENING')?.numericScore ?? 5;
        const s = skills.find((s: any) => s.componentCode === 'SPEAKING')?.numericScore ?? 5;
        setYleRw(rw);
        setYleListening(l);
        setYleSpeaking(s);
        setYleQuickCode(editingRecord.yleResultCode || formatYleResultCode(rw, l, s));
        setYleTotalOnly(editingRecord.yleTotalShields ?? 15);
      } else if (editingRecord.examFamily === 'CAMBRIDGE_MAIN') {
        setCamReading(String(skills.find((s: any) => s.componentCode === 'READING')?.numericScore ?? ''));
        setCamWriting(String(skills.find((s: any) => s.componentCode === 'WRITING')?.numericScore ?? ''));
        setCamListening(String(skills.find((s: any) => s.componentCode === 'LISTENING')?.numericScore ?? ''));
        setCamSpeaking(String(skills.find((s: any) => s.componentCode === 'SPEAKING')?.numericScore ?? ''));
        setCamOverallScale(String(editingRecord.camOverallScale ?? ''));
        setCamRawStatement(editingRecord.camOfficialStatement || '');
      } else if (editingRecord.examFamily === 'IELTS') {
        setIeltsListening(String(skills.find((s: any) => s.componentCode === 'LISTENING')?.numericScore ?? ''));
        setIeltsReading(String(skills.find((s: any) => s.componentCode === 'READING')?.numericScore ?? ''));
        setIeltsWriting(String(skills.find((s: any) => s.componentCode === 'WRITING')?.numericScore ?? ''));
        setIeltsSpeaking(String(skills.find((s: any) => s.componentCode === 'SPEAKING')?.numericScore ?? ''));
        setIeltsOverallBand(String(editingRecord.ieltsOverallBand ?? ''));
      } else if (editingRecord.examFamily === 'PEARSON_EDEXCEL') {
        const m = skills.find((s: any) => s.componentCode === 'MATH');
        const sc = skills.find((s: any) => s.componentCode === 'SCIENCE');
        const en = skills.find((s: any) => s.componentCode === 'ENGLISH');
        setPearsonMathScore(m?.numericScore !== undefined && m?.numericScore !== null ? String(m.numericScore) : '');
        setPearsonMathBand(m?.officialBandCode || '');
        setPearsonSciScore(sc?.numericScore !== undefined && sc?.numericScore !== null ? String(sc.numericScore) : '');
        setPearsonSciBand(sc?.officialBandCode || '');
        setPearsonEngScore(en?.numericScore !== undefined && en?.numericScore !== null ? String(en.numericScore) : '');
        setPearsonEngBand(en?.officialBandCode || '');
      } else if (editingRecord.examFamily === 'CAMBRIDGE_CHECKPOINT') {
        const detectedScale: 'CHECKPOINT_50' | 'CHECKPOINT_6' = skills.some(
          (s: any) => s.scaleUnit === 'CHECKPOINT_6'
        )
          ? 'CHECKPOINT_6'
          : 'CHECKPOINT_50';
        setChkScaleType(detectedScale);
        const esl = skills.find((s: any) => s.componentCode === 'ESL');
        const m = skills.find((s: any) => s.componentCode === 'MATH');
        const sc = skills.find((s: any) => s.componentCode === 'SCIENCE');
        setChkEslScore(esl?.numericScore !== undefined && esl?.numericScore !== null ? String(esl.numericScore) : '');
        setChkEslBand(esl?.officialBandCode || 'HIGH');
        setChkMathScore(m?.numericScore !== undefined && m?.numericScore !== null ? String(m.numericScore) : '');
        setChkMathBand(m?.officialBandCode || 'HIGH');
        setChkSciScore(sc?.numericScore !== undefined && sc?.numericScore !== null ? String(sc.numericScore) : '');
        setChkSciBand(sc?.officialBandCode || 'HIGH');
      }

      setCertificateNumber(editingRecord.certificate?.certificateNumber || '');
      setCandidateNumber(editingRecord.certificate?.candidateNumber || '');
      setCenterNumber(editingRecord.certificate?.centerNumber || '');
      setCertificateStatus(editingRecord.certificate?.certificateStatus || 'PENDING');
      setCertificateFileUrl(editingRecord.certificate?.fileUrl || '');
      setStatementFileUrl(editingRecord.certificate?.statementFileUrl || '');
      setIssueDate(editingRecord.certificate?.issueDate ? editingRecord.certificate.issueDate.slice(0, 10) : '');
      setRemarks(editingRecord.remarks || '');
    } else if (preselectedStudent) {
      resetScoreAndCertFields();
      setExamFamily(defaultExamFamily);
      const defaultTypes = EXAM_FAMILY_META[defaultExamFamily].examTypes;
      setExamType(
        defaultExamType && defaultTypes.includes(defaultExamType)
          ? defaultExamType
          : defaultTypes[0]
      );
      const studentYear = preselectedStudent.academicYearName || resolvedCurrentYear;
      setAcademicYearText(studentYear);
      setStudentId(preselectedStudent.id);
      setStudentCode(preselectedStudent.studentCode || '');
      setStudentName(preselectedStudent.studentName || '');
      setStudentDob(preselectedStudent.dateOfBirth ? preselectedStudent.dateOfBirth.slice(0, 10) : '');
      setCampusCode(preselectedStudent.campusCode || '');
      setGrade(preselectedStudent.grade || '');
      setClassName(preselectedStudent.className || '');
      setEduSystem(preselectedStudent.eduSystem || 'Hội nhập');
      setPickerCampusCode(preselectedStudent.campusCode || 'ALL');
      setPickerClassId(preselectedStudent.classId || '');
      if (preselectedStudent.classId) {
        getStudentsByClassForIntlExamAction(preselectedStudent.classId)
          .then((list) => setClassStudents(list))
          .catch(() => setClassStudents([]));
      } else {
        setClassStudents([]);
      }
    } else {
      resetScoreAndCertFields();
      setExamFamily(defaultExamFamily);
      const defaultTypes = EXAM_FAMILY_META[defaultExamFamily].examTypes;
      setExamType(
        defaultExamType && defaultTypes.includes(defaultExamType)
          ? defaultExamType
          : defaultTypes[0]
      );
      setAcademicYearText(resolvedCurrentYear);
      setStudentId(null);
      setStudentCode('');
      setStudentName('');
      setStudentDob('');
      setCampusCode('');
      setGrade('');
      setClassName('');
      setEduSystem('');
      setPickerCampusCode('ALL');
      setPickerClassId('');
      setClassStudents([]);
    }
  }, [isOpen, editingRecord, preselectedStudent, defaultExamFamily, defaultExamType, defaultAcademicYear, ssmClasses]);

  const handleClassPickerChange = async (nextClassId: string) => {
    setPickerClassId(nextClassId);
    if (!nextClassId) {
      setClassStudents([]);
      return;
    }
    setLoadingClassStudents(true);
    try {
      const list = await getStudentsByClassForIntlExamAction(nextClassId);
      setClassStudents(list);
    } finally {
      setLoadingClassStudents(false);
    }
  };

  const handleAcademicYearChange = async (nextYear: string) => {
    setAcademicYearText(nextYear);
    if (pickerClassId) {
      const currentCls = ssmClasses.find((cl) => cl.id === pickerClassId);
      if (currentCls && currentCls.academicYearName !== nextYear) {
        const matchingClsInNewYear = ssmClasses.find(
          (cl) =>
            cl.academicYearName === nextYear &&
            cl.campusCode === currentCls.campusCode &&
            cl.className === currentCls.className
        );
        if (matchingClsInNewYear) {
          setPickerClassId(matchingClsInNewYear.id);
          setLoadingClassStudents(true);
          try {
            const list = await getStudentsByClassForIntlExamAction(matchingClsInNewYear.id);
            setClassStudents(list);
            const sameStudent = studentCode
              ? list.find((s: any) => s.studentCode === studentCode)
              : null;
            if (sameStudent) {
              selectStudentFromDirectory(sameStudent);
            } else {
              setStudentId(null);
              setStudentCode('');
              setStudentName('');
              setStudentDob('');
              setClassName('');
              setGrade('');
            }
          } finally {
            setLoadingClassStudents(false);
          }
        } else {
          setPickerClassId('');
          setClassStudents([]);
          setStudentId(null);
          setStudentCode('');
          setStudentName('');
          setStudentDob('');
          setClassName('');
          setGrade('');
        }
      }
    }
  };

  // Handle family switch
  const handleFamilyChange = (fam: ExamFamilyCode) => {
    setExamFamily(fam);
    const defaultType = EXAM_FAMILY_META[fam].examTypes[0];
    setExamType(defaultType);
  };

  // Student search handler
  const handleSearchStudent = async (q: string) => {
    setSearchQuery(q);
    if (q.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const list = await searchStudentsForIntlExamAction(q, academicYearText);
      setSearchResults(list);
    } finally {
      setIsSearching(false);
    }
  };

  const selectStudentFromDirectory = (st: any) => {
    setStudentId(st.id);
    setStudentCode(st.studentCode || '');
    setStudentName(st.studentName || '');
    setClassName(st.className || '');
    setGrade(st.grade || '');
    setCampusCode(st.campusCode || '');
    setEduSystem(st.eduSystem || '');
    if (st.academicYearName) setAcademicYearText(st.academicYearName);
    if (st.campusCode) setPickerCampusCode(st.campusCode);
    if (st.classId && st.classId !== pickerClassId) {
      handleClassPickerChange(st.classId);
    }
    if (st.dateOfBirth) setStudentDob(st.dateOfBirth);
    setSearchQuery('');
    setSearchResults([]);
  };

  if (!isOpen) return null;

  // Live computed previews
  const yleComputedTotal = isHistoricalOverallOnly
    ? yleTotalOnly
    : yleRw + yleListening + yleSpeaking;
  const yleComputedCode = isHistoricalOverallOnly
    ? null
    : formatYleResultCode(yleRw, yleListening, yleSpeaking);
  const yleComputedGroup = classifyYleShieldGroup(yleComputedTotal);

  const camSuggestedAvg =
    !isHistoricalOverallOnly &&
    camReading !== '' &&
    camWriting !== '' &&
    camListening !== '' &&
    camSpeaking !== ''
      ? Math.round(
          (Number(camReading) + Number(camWriting) + Number(camListening) + Number(camSpeaking)) / 4
        )
      : null;
  const camActiveOverall =
    camOverallScale !== '' && !isNaN(Number(camOverallScale))
      ? Math.round(Number(camOverallScale))
      : camSuggestedAvg;
  const camLiveRule =
    camActiveOverall !== null
      ? examType === 'PET'
        ? classifyPetScale(camActiveOverall)
        : classifyKetScale(camActiveOverall)
      : null;
  const camLiveAudit =
    examFamily === 'CAMBRIDGE_MAIN' && sittingStatus === 'COMPLETED'
      ? auditCamMainResult({
          examType,
          overallScale: camActiveOverall,
          sittingStatus,
          rawStatement: camRawStatement,
          skillScores: !isHistoricalOverallOnly
            ? [
                { componentCode: 'READING', numericScore: camReading !== '' ? Number(camReading) : null },
                { componentCode: 'WRITING', numericScore: camWriting !== '' ? Number(camWriting) : null },
                { componentCode: 'LISTENING', numericScore: camListening !== '' ? Number(camListening) : null },
                { componentCode: 'SPEAKING', numericScore: camSpeaking !== '' ? Number(camSpeaking) : null },
              ]
            : null,
        })
      : null;

  const ieltsSuggestedBand =
    !isHistoricalOverallOnly &&
    ieltsListening !== '' &&
    ieltsReading !== '' &&
    ieltsWriting !== '' &&
    ieltsSpeaking !== ''
      ? calculateOfficialIeltsOverall(
          Number(ieltsListening),
          Number(ieltsReading),
          Number(ieltsWriting),
          Number(ieltsSpeaking)
        )
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId || !studentName.trim()) {
      setErrorMsg(
        'Vui lòng chọn Học sinh từ hệ thống SSM (chọn theo Cơ sở -> Lớp hoặc tìm kiếm Mã HS / Họ tên). Hệ thống không tự động thêm mới học sinh ngoài SSM.'
      );
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload: SaveExamResultInput = {
        id: editingRecord?.id,
        examFamily,
        examType,
        academicYearText,
        semesterCode,
        examMonth: examMonth ? Number(examMonth) : null,
        examDate: examDate || null,
        studentId,
        studentCode: studentCode || null,
        studentName,
        studentDob: studentDob || null,
        campusCode,
        grade,
        className,
        eduSystem,
        sittingStatus,
        isHistoricalOverallOnly,
        yleRw,
        yleListening,
        yleSpeaking,
        yleTotalOnly,
        camReading: camReading !== '' ? Number(camReading) : null,
        camWriting: camWriting !== '' ? Number(camWriting) : null,
        camListening: camListening !== '' ? Number(camListening) : null,
        camSpeaking: camSpeaking !== '' ? Number(camSpeaking) : null,
        camOverallScale: camOverallScale !== '' ? Number(camOverallScale) : camSuggestedAvg,
        camRawStatement: camRawStatement || null,
        ieltsListening: ieltsListening !== '' ? Number(ieltsListening) : null,
        ieltsReading: ieltsReading !== '' ? Number(ieltsReading) : null,
        ieltsWriting: ieltsWriting !== '' ? Number(ieltsWriting) : null,
        ieltsSpeaking: ieltsSpeaking !== '' ? Number(ieltsSpeaking) : null,
        ieltsOverallBand:
          ieltsOverallBand !== '' ? Number(ieltsOverallBand) : ieltsSuggestedBand,
        subjectScores:
          examFamily === 'PEARSON_EDEXCEL'
            ? [
                {
                  componentCode: 'MATH',
                  componentName: 'Mathematics',
                  numericScore: pearsonMathScore !== '' ? Number(pearsonMathScore) : null,
                  officialBandCode: pearsonMathBand || null,
                },
                {
                  componentCode: 'SCIENCE',
                  componentName: 'Science',
                  numericScore: pearsonSciScore !== '' ? Number(pearsonSciScore) : null,
                  officialBandCode: pearsonSciBand || null,
                },
                {
                  componentCode: 'ENGLISH',
                  componentName: 'English',
                  numericScore: pearsonEngScore !== '' ? Number(pearsonEngScore) : null,
                  officialBandCode: pearsonEngBand || null,
                },
              ]
            : examFamily === 'CAMBRIDGE_CHECKPOINT'
            ? [
                {
                  componentCode: 'ESL',
                  componentName: 'English as a Second Language (ESL)',
                  numericScore: chkEslScore !== '' ? Number(chkEslScore) : null,
                  officialBandCode: chkEslBand || null,
                  scaleType: chkScaleType,
                },
                {
                  componentCode: 'MATH',
                  componentName: 'Mathematics',
                  numericScore: chkMathScore !== '' ? Number(chkMathScore) : null,
                  officialBandCode: chkMathBand || null,
                  scaleType: chkScaleType,
                },
                {
                  componentCode: 'SCIENCE',
                  componentName: 'Science',
                  numericScore: chkSciScore !== '' ? Number(chkSciScore) : null,
                  officialBandCode: chkSciBand || null,
                  scaleType: chkScaleType,
                },
              ]
            : undefined,
        certificateNumber: certificateNumber || null,
        candidateNumber: candidateNumber || null,
        centerNumber: centerNumber || null,
        certificateStatus,
        certificateFileUrl: certificateFileUrl || null,
        statementFileUrl: statementFileUrl || null,
        issueDate: issueDate || null,
        remarks: remarks || null,
        autoNotifyStakeholders,
      };

      await saveIntlExamResultAction(payload);
      onSaved({
        studentName,
        examType,
        examFamily,
        academicYearText,
        isEdit: Boolean(editingRecord?.id),
      });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Có lỗi xảy ra khi lưu kết quả thi.');
    } finally {
      setSaving(false);
    }
  };

  const footerSummaryText =
    sittingStatus === 'ABSENT'
      ? 'Vắng thi'
      : examFamily === 'CAMBRIDGE_YLE'
      ? `${yleComputedTotal}/15 khiên${yleComputedCode ? ` (${yleComputedCode})` : ''}`
      : examFamily === 'CAMBRIDGE_MAIN'
      ? camLiveAudit?.needsReview
        ? `${camActiveOverall ?? '-'} điểm · Cần đối chiếu`
        : `${camActiveOverall ?? '-'} điểm · ${formatCamGradeShortLabel(camLiveRule?.gradeCode)} · ${formatCamCefrLabel(camLiveRule?.cefr)}`
      : examFamily === 'IELTS'
      ? `Band ${ieltsOverallBand || ieltsSuggestedBand || '-'}`
      : examFamily === 'PEARSON_EDEXCEL'
      ? [
          pearsonMathScore ? `Math ${pearsonMathScore}${pearsonMathBand ? ` (${pearsonMathBand})` : ''}` : null,
          pearsonSciScore ? `Sci ${pearsonSciScore}${pearsonSciBand ? ` (${pearsonSciBand})` : ''}` : null,
          pearsonEngScore ? `Eng ${pearsonEngScore}${pearsonEngBand ? ` (${pearsonEngBand})` : ''}` : null,
        ]
          .filter(Boolean)
          .join(' • ') || 'Chưa nhập điểm môn'
      : [
          chkEslScore ? `ESL ${chkEslScore}` : null,
          chkMathScore ? `Math ${chkMathScore}` : null,
          chkSciScore ? `Sci ${chkSciScore}` : null,
        ]
          .filter(Boolean)
          .join(' • ') || 'Chưa nhập điểm môn';

  const yleGroupMeta = YLE_SKYLINE_GROUPS[yleComputedGroup];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Sky-Line Deep Pine Masthead Header */}
        <div className="shrink-0 bg-[#003B3A] text-white px-6 py-4 flex items-center justify-between gap-4 border-b border-[#002E2D]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-[#5EEAD4]" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#5EEAD4] truncate">
                Khảo thí quốc tế & Chứng chỉ • {EXAM_TYPE_META[examType]?.label}
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-white tracking-tight truncate">
                {editingRecord ? 'Cập nhật kết quả kỳ thi quốc tế' : 'Nhập kết quả kỳ thi quốc tế mới'}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition shrink-0"
            title="Đóng biểu mẫu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto bg-[#F8FAFC] p-5 sm:p-6 space-y-5">
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-[#E11D48] flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Bước 1: Tổ chức khảo thí & Thời gian dự thi */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[#003B3A] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    1
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Tổ chức khảo thí & Thông tin đợt thi
                    </h3>
                    <p className="text-xs text-slate-500">
                      Chọn tổ chức, bài thi chính thức và thời điểm dự thi
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {(Object.keys(EXAM_FAMILY_META) as ExamFamilyCode[]).map((fam) => {
                  const meta = EXAM_FAMILY_META[fam];
                  const active = examFamily === fam;
                  const shortOrg =
                    fam === 'IELTS'
                      ? 'British Council / IDP'
                      : fam === 'CAMBRIDGE_CHECKPOINT'
                      ? 'Cambridge International'
                      : meta.organization;
                  return (
                    <button
                      type="button"
                      key={fam}
                      onClick={() => handleFamilyChange(fam)}
                      className={`p-3 rounded-xl border text-left transition flex flex-col justify-between min-h-[72px] ${
                        active
                          ? 'bg-[#003B3A] text-white border-[#003B3A] shadow-xs ring-2 ring-[#00A19A]/30'
                          : 'bg-[#F8FAFC] text-slate-700 border-[#E2E8F0] hover:bg-white hover:border-[#00A19A]/50'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-medium truncate ${
                          active ? 'text-[#5EEAD4]' : 'text-slate-500'
                        }`}
                      >
                        {shortOrg}
                      </div>
                      <div className="text-xs font-extrabold leading-snug mt-1">
                        {meta.shortLabel}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 pt-1 tabular-nums">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Cấp độ / Bài thi cụ thể
                  </label>
                  <select
                    value={examType}
                    onChange={(e) => {
                      const nextType = e.target.value as ExamTypeCode;
                      setExamType(nextType);
                      if (
                        examFamily === 'PEARSON_EDEXCEL' &&
                        (nextType === 'IPRIMARY' || nextType === 'ILOWERSECONDARY')
                      ) {
                        setPearsonMathBand(
                          pearsonMathScore !== ''
                            ? suggestPearsonBandReference(Number(pearsonMathScore), nextType)
                            : ''
                        );
                        setPearsonSciBand(
                          pearsonSciScore !== ''
                            ? suggestPearsonBandReference(Number(pearsonSciScore), nextType)
                            : ''
                        );
                        setPearsonEngBand(
                          pearsonEngScore !== ''
                            ? suggestPearsonBandReference(Number(pearsonEngScore), nextType)
                            : ''
                        );
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                  >
                    {EXAM_FAMILY_META[examFamily].examTypes.map((t) => (
                      <option key={t} value={t}>
                        {EXAM_TYPE_META[t].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Năm học
                    </label>
                    <select
                      value={academicYearText}
                      onChange={(e) => handleAcademicYearChange(e.target.value)}
                      disabled={availableAcademicYears.length <= 1}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white disabled:bg-slate-50 disabled:text-slate-700 focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                    >
                      {availableAcademicYears.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Kỳ học
                    </label>
                    <select
                      value={semesterCode}
                      onChange={(e) => setSemesterCode(e.target.value as 'HK1' | 'HK2' | 'SUMMER')}
                      className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                    >
                      <option value="HK1">Học kỳ I</option>
                      <option value="HK2">Học kỳ II</option>
                      <option value="SUMMER">Học kỳ Hè</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Trạng thái dự thi
                  </label>
                  <select
                    value={sittingStatus}
                    onChange={(e) => setSittingStatus(e.target.value as 'COMPLETED' | 'ABSENT')}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                  >
                    <option value="COMPLETED">Hoàn thành bài thi</option>
                    <option value="ABSENT">Vắng thi</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Tháng thi
                  </label>
                  <select
                    value={examMonth}
                    onChange={(e) => {
                      const m = Number(e.target.value);
                      setExamMonth(e.target.value);
                      if (m >= 8 && m <= 12) setSemesterCode('HK1');
                      else if (m >= 1 && m <= 5) setSemesterCode('HK2');
                      else if (m === 6 || m === 7) setSemesterCode('SUMMER');
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => (
                      <option key={m} value={String(m)}>
                        Tháng {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 lg:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Ngày thi chính thức <span className="font-normal text-slate-400">(Tùy chọn)</span>
                  </label>
                  <DateInput
                    value={examDate}
                    onChange={(e) => {
                      setExamDate(e.target.value);
                      if (e.target.value) {
                        const d = new Date(e.target.value);
                        if (!isNaN(d.getTime())) {
                          const m = d.getMonth() + 1;
                          setExamMonth(String(m));
                          if (m >= 8 && m <= 12) setSemesterCode('HK1');
                          else if (m >= 1 && m <= 5) setSemesterCode('HK2');
                          else setSemesterCode('SUMMER');
                        }
                      }
                    }}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white focus:border-[#008B85] focus:ring-2 focus:ring-[#00A19A]/20 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Bước 2: Chọn Học sinh từ Dữ liệu gốc SSM */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9]">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-lg bg-[#003B3A] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    2
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Chọn học sinh từ hệ thống SSM
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tự động đồng bộ Họ tên, Mã HS, Cơ sở, Lớp từ dữ liệu gốc
                    </p>
                  </div>
                </div>
                {studentId ? (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-[#059669] border border-emerald-200 text-xs font-bold tabular-nums shrink-0">
                    <UserCheck className="w-3.5 h-3.5" />
                    Đã xác minh SSM
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 text-[#D97706] border border-amber-200 text-xs font-semibold shrink-0">
                    Chưa chọn học sinh
                  </span>
                )}
              </div>

              {/* Tìm kiếm nhanh theo Tên hoặc Mã HS */}
              <div className="relative">
                <div className="flex items-center h-10 border border-[#00A19A]/50 rounded-xl bg-[#F0FDFA]/50 px-3.5 focus-within:border-[#008B85] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#00A19A]/20 transition">
                  <Search className="w-4 h-4 text-[#008B85] mr-2.5 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => handleSearchStudent(e.target.value)}
                    placeholder="Gõ Họ và tên hoặc Mã HS để tìm nhanh trong SSM..."
                    className="w-full text-xs font-medium text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
                  />
                  {isSearching && (
                    <Loader2 className="w-4 h-4 text-[#008B85] animate-spin shrink-0 ml-2" />
                  )}
                </div>
                {searchResults.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1.5 bg-white border border-[#E2E8F0] rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-[#F1F5F9]">
                    {searchResults.map((st) => (
                      <button
                        type="button"
                        key={st.id}
                        onClick={() => selectStudentFromDirectory(st)}
                        className="w-full px-4 py-2.5 text-left hover:bg-[#F0FDFA] flex items-center justify-between gap-3 text-xs transition"
                      >
                        <div className="min-w-0">
                          <span className="font-bold text-slate-900">{st.studentName}</span>
                          <span className="ml-2 text-slate-500 font-mono tabular-nums">
                            {st.studentCode}
                          </span>
                        </div>
                        <div className="text-[11px] font-semibold text-[#00736E] shrink-0 tabular-nums">
                          Lớp {st.className} • {st.campusCode} ({st.academicYearName || academicYearText})
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Hoặc chọn theo Cơ sở -> Lớp -> Học sinh */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F8FAFC] p-3.5 rounded-xl border border-[#E2E8F0] tabular-nums">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Cơ sở SSM
                  </label>
                  <select
                    value={pickerCampusCode}
                    onChange={(e) => {
                      setPickerCampusCode(e.target.value);
                      setPickerClassId('');
                      setClassStudents([]);
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:border-[#008B85] focus:outline-none"
                  >
                    <option value="ALL">Tất cả cơ sở</option>
                    {ssmCampuses.map((c) => (
                      <option key={c.id} value={c.campusCode}>
                        {c.campusCode} - {c.campusName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Lớp học ({academicYearText})
                  </label>
                  <select
                    value={pickerClassId}
                    onChange={(e) => handleClassPickerChange(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:border-[#008B85] focus:outline-none"
                  >
                    <option value="">Chọn lớp năm {academicYearText}</option>
                    {ssmClasses
                      .filter(
                        (cl) =>
                          (!academicYearText ||
                            academicYearText === 'ALL' ||
                            cl.academicYearName === academicYearText) &&
                          (pickerCampusCode === 'ALL' || cl.campusCode === pickerCampusCode)
                      )
                      .map((cl) => (
                        <option key={cl.id} value={cl.id}>
                          Lớp {cl.className} ({cl.campusCode}
                          {typeof cl.studentCount === 'number' ? ` • ${cl.studentCount} HS` : ''})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                    Học sinh trong lớp ({classStudents.length})
                  </label>
                  <select
                    value={studentId || ''}
                    disabled={!pickerClassId || loadingClassStudents}
                    onChange={(e) => {
                      const found = classStudents.find((s) => s.id === e.target.value);
                      if (found) selectStudentFromDirectory(found);
                    }}
                    className="w-full h-9 px-3 rounded-lg border border-[#00A19A] text-xs font-semibold text-slate-900 bg-white disabled:bg-slate-100 disabled:border-slate-200 disabled:text-slate-400 focus:border-[#008B85] focus:outline-none"
                  >
                    <option value="">
                      {loadingClassStudents
                        ? 'Đang tải danh sách...'
                        : pickerClassId
                        ? 'Chọn học sinh trong lớp'
                        : 'Chọn lớp trước'}
                    </option>
                    {classStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.studentName} ({st.studentCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Thẻ Hồ sơ Học sinh đã chọn */}
              {studentId ? (
                <div className="rounded-xl bg-[#F0FDFA] border border-teal-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3 tabular-nums">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#003B3A]">
                          {studentName}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white border border-teal-200 text-[11px] font-mono font-bold text-slate-800">
                          {studentCode}
                        </span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">
                        Lớp <strong className="text-slate-800">{className || '-'}</strong>
                        {grade ? ` • Khối ${grade}` : ''} • Cơ sở{' '}
                        <strong className="text-slate-800">{campusCode || '-'}</strong>
                        {eduSystem ? ` • ${eduSystem}` : ''}
                        {studentDob ? ` • NS: ${new Date(studentDob).toLocaleDateString('vi-VN')}` : ''}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStudentId(null);
                      setStudentCode('');
                      setStudentName('');
                      setStudentDob('');
                      setCampusCode('');
                      setGrade('');
                      setClassName('');
                      setEduSystem('');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white border border-teal-200 hover:bg-teal-50 text-xs font-semibold text-[#00736E] transition"
                  >
                    Đổi học sinh
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-500 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>
                    Vui lòng tìm kiếm hoặc chọn theo Cơ sở → Lớp → Học sinh ở trên để tự động liên kết hồ sơ SSM.
                  </span>
                </div>
              )}
            </section>

            {/* Bước 3: Biểu mẫu điểm chuyên biệt theo từng kỳ thi */}
            {sittingStatus === 'COMPLETED' && (
              <section className="bg-white rounded-2xl border border-[#E2E8F0] border-l-4 border-l-[#008B85] p-4 sm:p-5 space-y-4 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2.5 border-b border-[#F1F5F9]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-[#008B85] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                      3
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Kết quả & Quy chuẩn đánh giá chính thức
                      </h3>
                      <p className="text-xs text-slate-500">
                        {EXAM_FAMILY_META[examFamily].label}
                      </p>
                    </div>
                  </div>
                  {(examFamily === 'CAMBRIDGE_YLE' ||
                    examFamily === 'CAMBRIDGE_MAIN' ||
                    examFamily === 'IELTS') && (
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#D97706] bg-amber-50 px-3 py-1.5 rounded-xl border border-amber-200 cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isHistoricalOverallOnly}
                        onChange={(e) => setIsHistoricalOverallOnly(e.target.checked)}
                        className="rounded text-[#D97706] focus:ring-[#D97706]"
                      />
                      <span>Chế độ dữ liệu lịch sử (Chỉ nhập điểm tổng)</span>
                    </label>
                  )}
                </div>

                {/* A. FORM STARTERS / MOVERS / FLYERS */}
                {examFamily === 'CAMBRIDGE_YLE' && (
                  <div className="space-y-4 tabular-nums">
                    {!isHistoricalOverallOnly ? (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                        {[
                          {
                            label: 'Reading & Writing',
                            sub: 'Thang 0–5 khiên',
                            val: yleRw,
                            onSelect: (num: number) => {
                              setYleRw(num);
                              setYleQuickCode(formatYleResultCode(num, yleListening, yleSpeaking));
                            },
                          },
                          {
                            label: 'Listening',
                            sub: 'Thang 0–5 khiên',
                            val: yleListening,
                            onSelect: (num: number) => {
                              setYleListening(num);
                              setYleQuickCode(formatYleResultCode(yleRw, num, yleSpeaking));
                            },
                          },
                          {
                            label: 'Speaking',
                            sub: 'Thang 0–5 khiên',
                            val: yleSpeaking,
                            onSelect: (num: number) => {
                              setYleSpeaking(num);
                              setYleQuickCode(formatYleResultCode(yleRw, yleListening, num));
                            },
                          },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-extrabold text-slate-900">
                                {item.label}
                              </span>
                              <span className="text-[11px] font-bold text-[#00736E] bg-[#F0FDFA] border border-teal-200 px-2 py-0.5 rounded-md">
                                {item.val}/5 khiên
                              </span>
                            </div>
                            <div className="grid grid-cols-6 gap-1.5">
                              {[0, 1, 2, 3, 4, 5].map((num) => (
                                <button
                                  type="button"
                                  key={num}
                                  onClick={() => item.onSelect(num)}
                                  className={`h-9 rounded-lg text-xs font-extrabold transition ${
                                    item.val === num
                                      ? 'bg-[#008B85] text-white shadow-xs ring-2 ring-[#00A19A]/30'
                                      : 'bg-white border border-slate-200 text-slate-700 hover:border-[#00A19A] hover:text-[#003B3A]'
                                  }`}
                                >
                                  {num}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="max-w-xs">
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Tổng số khiên lịch sử (0–15 khiên)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={15}
                          value={yleTotalOnly}
                          onChange={(e) => setYleTotalOnly(Number(e.target.value))}
                          className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-sm font-extrabold text-[#003B3A] focus:border-[#008B85] focus:outline-none"
                        />
                      </div>
                    )}

                    {/* Thanh tổng hợp kết quả YLE + Nhập nhanh mã */}
                    <div className="rounded-xl bg-[#F0FDFA] border border-teal-200 p-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                      <div className="lg:col-span-4 flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-[#003B3A] text-[#5EEAD4] flex items-center justify-center shrink-0">
                          <Shield className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-[11px] font-semibold text-slate-600">
                            Tổng số khiên đạt được
                          </div>
                          <div className="text-xl font-black text-[#003B3A] leading-tight">
                            {yleComputedTotal}{' '}
                            <span className="text-xs font-bold text-slate-500">/ 15 khiên</span>
                          </div>
                        </div>
                      </div>

                      <div className="lg:col-span-4">
                        <div className="text-[11px] font-semibold text-slate-600">
                          Phân nhóm quản trị Sky-Line
                        </div>
                        <div className="text-xs font-extrabold text-[#059669] mt-0.5">
                          {yleGroupMeta?.label || yleComputedGroup}
                        </div>
                      </div>

                      {!isHistoricalOverallOnly && (
                        <div className="lg:col-span-4">
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Nhập nhanh mã kết quả (VD: RW4-L5-S5)
                          </label>
                          <input
                            type="text"
                            value={yleQuickCode}
                            onChange={(e) => {
                              setYleQuickCode(e.target.value);
                              const parsed = parseYleResultCode(e.target.value);
                              if (parsed) {
                                setYleRw(parsed.rw);
                                setYleListening(parsed.listening);
                                setYleSpeaking(parsed.speaking);
                              }
                            }}
                            placeholder="RW5-L5-S5"
                            className="w-full h-9 px-3 rounded-lg border border-teal-300 text-xs font-mono font-bold text-[#003B3A] bg-white focus:border-[#008B85] focus:outline-none"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* B. FORM KET / PET */}
                {examFamily === 'CAMBRIDGE_MAIN' && (
                  <div className="space-y-4 tabular-nums">
                    {/* Chọn rõ bài thi KET / PET ngay trên vùng nhập điểm */}
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-700">Bài thi áp dụng thang điểm:</span>
                        {(['KET', 'PET'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setExamType(t)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold border transition ${
                              examType === t
                                ? 'bg-[#003B3A] text-white border-[#003B3A]'
                                : 'bg-white text-slate-600 border-slate-200 hover:border-[#008B85]'
                            }`}
                          >
                            {EXAM_TYPE_META[t].shortLabel}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500">
                        Dải hợp lệ:{' '}
                        <strong className="text-[#003B3A]">
                          {examType === 'PET'
                            ? `${CAM_MAIN_SCALE_RANGE.PET.min}–${CAM_MAIN_SCALE_RANGE.PET.max} (Đạt chuẩn B1 ≥ ${CAM_MAIN_SCALE_RANGE.PET.targetMin})`
                            : `${CAM_MAIN_SCALE_RANGE.KET.min}–${CAM_MAIN_SCALE_RANGE.KET.max} (Đạt chuẩn A2 ≥ ${CAM_MAIN_SCALE_RANGE.KET.targetMin})`}
                        </strong>
                      </span>
                    </div>

                    {!isHistoricalOverallOnly && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: 'Reading (Scale)', val: camReading, setter: setCamReading },
                          { label: 'Writing (Scale)', val: camWriting, setter: setCamWriting },
                          { label: 'Listening (Scale)', val: camListening, setter: setCamListening },
                          { label: 'Speaking (Scale)', val: camSpeaking, setter: setCamSpeaking },
                        ].map((sk) => (
                          <div key={sk.label} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              {sk.label}
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={230}
                              value={sk.val}
                              onChange={(e) => sk.setter(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
                      <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-teal-200 space-y-2.5">
                        <div>
                          <label className="block text-xs font-extrabold text-[#003B3A] mb-1.5">
                            Overall Score trên phiếu Cambridge *
                          </label>
                          <div className="flex gap-2">
                            <input
                              type="number"
                              min={0}
                              max={230}
                              required
                              value={camOverallScale}
                              onChange={(e) => setCamOverallScale(e.target.value)}
                              className={`w-full h-10 px-3 rounded-xl border-2 text-sm font-black bg-white focus:outline-none ${
                                camLiveAudit?.needsReview
                                  ? 'border-[#D97706] text-amber-900'
                                  : 'border-[#008B85] text-[#003B3A]'
                              }`}
                            />
                            {camSuggestedAvg !== null && (
                              <button
                                type="button"
                                onClick={() => setCamOverallScale(String(camSuggestedAvg))}
                                className="px-3 rounded-xl bg-[#003B3A] hover:bg-[#004f4d] text-white text-xs font-bold shrink-0 transition"
                              >
                                Gợi ý TB: {camSuggestedAvg}
                              </button>
                            )}
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Grade / CEFR trên phiếu gốc (tùy chọn để tự đối chiếu)
                          </label>
                          <input
                            type="text"
                            value={camRawStatement}
                            onChange={(e) => setCamRawStatement(e.target.value)}
                            placeholder="VD: Grade A · B1 (để trống sẽ tự lấy theo điểm)"
                            className="w-full h-8 px-2.5 rounded-lg border border-teal-200 bg-white text-xs font-semibold text-slate-800 focus:border-[#008B85] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[11px] font-semibold text-slate-500">
                          Đối chiếu Grade theo thang {examType}
                        </div>
                        {camLiveAudit?.needsReview ? (
                          <div className="mt-1 space-y-1">
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-extrabold">
                              <AlertTriangle className="w-3.5 h-3.5 text-[#D97706]" />
                              <span>Cần đối chiếu</span>
                            </div>
                            <div className="text-[11px] text-amber-800 font-medium">
                              Chưa dùng bản ghi này để tính tỷ lệ đạt chuẩn mục tiêu.
                            </div>
                          </div>
                        ) : camLiveRule ? (
                          <>
                            <div className="text-sm font-extrabold text-[#003B3A] mt-1">
                              {formatCamGradeShortLabel(camLiveRule.gradeCode)} ({camLiveRule.statement})
                            </div>
                            <div
                              className={`text-xs font-semibold mt-0.5 ${
                                camLiveRule.meetsTargetLevel
                                  ? 'text-[#059669]'
                                  : camLiveRule.awardedCertificate
                                  ? 'text-[#D97706]'
                                  : 'text-[#E11D48]'
                              }`}
                            >
                              {camLiveRule.meetsTargetLevel
                                ? `Đạt chuẩn mục tiêu ${examType} (${examType === 'KET' ? '≥120' : '≥140'})`
                                : camLiveRule.awardedCertificate
                                ? 'Được cấp chứng chỉ nhưng chưa đạt chuẩn mục tiêu'
                                : 'Dưới ngưỡng cấp chứng chỉ'}
                            </div>
                          </>
                        ) : (
                          <div className="text-xs text-slate-400 mt-1">Nhập Overall Score để đối chiếu</div>
                        )}
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                        <div className="text-[11px] font-semibold text-slate-500">
                          Khung năng lực CEFR quy chiếu
                        </div>
                        <div className="text-lg font-black text-[#008B85] mt-0.5">
                          {camLiveAudit?.needsReview
                            ? 'Chờ đối chiếu'
                            : camLiveRule
                            ? formatCamCefrLabel(camLiveRule.cefr)
                            : '-'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {examType === 'KET'
                            ? 'KET: 120–139 A2 · 140–150 B1'
                            : 'PET: 140–159 B1 · 160–170 B2'}
                        </div>
                      </div>
                    </div>

                    {/* Hiển thị lý do ngay trên dòng nhập nếu điểm ngoài dải hoặc Grade/CEFR lệch */}
                    {camLiveAudit?.needsReview && camLiveAudit.reasons.length > 0 && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900">
                            <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                            <span>Cảnh báo đối chiếu điểm {EXAM_TYPE_META[examType]?.shortLabel}</span>
                          </div>
                          {camLiveAudit.suggestedExamType && (
                            <button
                              type="button"
                              onClick={() => setExamType(camLiveAudit.suggestedExamType!)}
                              className="px-2.5 py-1 rounded-lg bg-[#003B3A] hover:bg-[#004f4d] text-white text-[11px] font-bold transition"
                            >
                              Đổi nhanh sang {EXAM_TYPE_META[camLiveAudit.suggestedExamType].shortLabel}
                            </button>
                          )}
                        </div>
                        <ul className="list-disc pl-5 text-xs text-amber-900 space-y-1 font-medium">
                          {camLiveAudit.reasons.map((reason, idx) => (
                            <li key={idx}>{reason}</li>
                          ))}
                        </ul>
                        <div className="text-[11px] text-amber-800">
                          Bạn vẫn có thể lưu để giữ nguyên dữ liệu gốc trong lúc rà soát; hệ thống sẽ gắn cờ{' '}
                          <strong>Cần đối chiếu</strong> và chưa tính bản ghi này vào tỷ lệ đạt chuẩn.
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* C. FORM IELTS */}
                {examFamily === 'IELTS' && (
                  <div className="space-y-4 tabular-nums">
                    {!isHistoricalOverallOnly && (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        {[
                          { label: 'Listening (0–9)', val: ieltsListening, setter: setIeltsListening },
                          { label: 'Reading (0–9)', val: ieltsReading, setter: setIeltsReading },
                          { label: 'Writing (0–9)', val: ieltsWriting, setter: setIeltsWriting },
                          { label: 'Speaking (0–9)', val: ieltsSpeaking, setter: setIeltsSpeaking },
                        ].map((sk) => (
                          <div key={sk.label} className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                              {sk.label}
                            </label>
                            <input
                              type="number"
                              step="0.5"
                              min={0}
                              max={9}
                              value={sk.val}
                              onChange={(e) => sk.setter(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                      <div className="p-3.5 rounded-xl bg-[#F0FDFA] border border-teal-200">
                        <label className="block text-xs font-extrabold text-[#003B3A] mb-1.5">
                          Overall Band trên TRF chính thức (0.0–9.0, bước 0.5) *
                        </label>
                        <div className="flex gap-2">
                          <input
                            type="number"
                            step="0.5"
                            min={0}
                            max={9}
                            required
                            value={ieltsOverallBand}
                            onChange={(e) => setIeltsOverallBand(e.target.value)}
                            className="w-full h-10 px-3 rounded-xl border-2 border-[#008B85] text-sm font-black text-[#003B3A] bg-white focus:outline-none"
                          />
                          {ieltsSuggestedBand !== null && (
                            <button
                              type="button"
                              onClick={() => setIeltsOverallBand(String(ieltsSuggestedBand))}
                              className="px-3 rounded-xl bg-[#003B3A] hover:bg-[#004f4d] text-white text-xs font-bold shrink-0 transition"
                            >
                              Gợi ý IELTS: {ieltsSuggestedBand.toFixed(1)}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex items-center">
                        <div>
                          <div className="text-xs font-bold text-slate-800">
                            Quy tắc làm tròn IELTS chính thức
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                            Trung bình 4 kỹ năng lẻ .25 làm tròn lên .5; lẻ .75 làm tròn lên 1.0. Hệ thống ưu tiên lưu Overall in trên bảng điểm TRF gốc.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* D. FORM PEARSON EDEXCEL */}
                {examFamily === 'PEARSON_EDEXCEL' && (
                  <div className="space-y-3.5 tabular-nums">
                    <div className="text-xs text-[#00736E] bg-[#F0FDFA] px-3.5 py-2.5 rounded-xl border border-teal-200">
                      Lưu điểm chính thức và mức đánh giá gốc (<strong>P1–P3</strong> cho iPrimary;{' '}
                      <strong>S1–S4</strong> cho iLowerSecondary) riêng từng môn. Có thể để trống môn không dự thi.
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {[
                        {
                          title: 'Mathematics (Toán quốc tế)',
                          score: pearsonMathScore,
                          setScore: setPearsonMathScore,
                          band: pearsonMathBand,
                          setBand: setPearsonMathBand,
                        },
                        {
                          title: 'Science (Khoa học quốc tế)',
                          score: pearsonSciScore,
                          setScore: setPearsonSciScore,
                          band: pearsonSciBand,
                          setBand: setPearsonSciBand,
                        },
                        {
                          title: 'English (Tùy chọn mở rộng)',
                          score: pearsonEngScore,
                          setScore: setPearsonEngScore,
                          band: pearsonEngBand,
                          setBand: setPearsonEngBand,
                        },
                      ].map((sub) => (
                        <div
                          key={sub.title}
                          className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5"
                        >
                          <div className="text-xs font-extrabold text-slate-900">{sub.title}</div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Điểm chính thức
                            </label>
                            <input
                              type="number"
                              value={sub.score}
                              onChange={(e) => {
                                sub.setScore(e.target.value);
                                if (e.target.value !== '' && !sub.band) {
                                  sub.setBand(
                                    suggestPearsonBandReference(
                                      Number(e.target.value),
                                      examType as 'IPRIMARY' | 'ILOWERSECONDARY'
                                    )
                                  );
                                }
                              }}
                              placeholder="Để trống nếu không thi"
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:border-[#008B85] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Mức đánh giá trên bảng điểm
                            </label>
                            <select
                              value={sub.band}
                              onChange={(e) => sub.setBand(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:border-[#008B85] focus:outline-none"
                            >
                              <option value="">Chọn mức đánh giá</option>
                              {examType === 'IPRIMARY' ? (
                                <>
                                  <option value="P3">P3 (Highest Achievement)</option>
                                  <option value="P2">P2 (Expected Standard)</option>
                                  <option value="P1">P1 (Developing Standard)</option>
                                  <option value="BELOW_P1">Unclassified (Dưới P1)</option>
                                </>
                              ) : (
                                <>
                                  <option value="S4">S4 (Exceptional)</option>
                                  <option value="S3">S3 (High)</option>
                                  <option value="S2">S2 (Expected)</option>
                                  <option value="S1">S1 (Developing)</option>
                                  <option value="BELOW_S1">Unclassified (Dưới S1)</option>
                                </>
                              )}
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* E. FORM CAMBRIDGE CHECKPOINT */}
                {examFamily === 'CAMBRIDGE_CHECKPOINT' && (
                  <div className="space-y-3.5 tabular-nums">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC] px-3.5 py-2.5 rounded-xl border border-[#E2E8F0] text-xs text-slate-700">
                      <span>
                        Thang Checkpoint (0–50): 0 Unclassified • 1–10 Basic • 11–20 Aspiring • 21–30 Good • 31–40 High • 41–50 Outstanding.
                      </span>
                      <select
                        value={chkScaleType}
                        onChange={(e) => {
                          const nextScale = e.target.value as 'CHECKPOINT_50' | 'CHECKPOINT_6';
                          setChkScaleType(nextScale);
                          const classify =
                            nextScale === 'CHECKPOINT_6'
                              ? classifyCheckpointLegacy6Score
                              : classifyCheckpoint50Score;
                          if (chkEslScore !== '') setChkEslBand(classify(Number(chkEslScore)).bandCode);
                          if (chkMathScore !== '') setChkMathBand(classify(Number(chkMathScore)).bandCode);
                          if (chkSciScore !== '') setChkSciBand(classify(Number(chkSciScore)).bandCode);
                        }}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-[#008B85] focus:outline-none"
                      >
                        <option value="CHECKPOINT_50">Thang chuẩn 0–50 (Hiện hành)</option>
                        <option value="CHECKPOINT_6">Thang lịch sử 0.0–6.0 (Cũ)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                      {[
                        {
                          title: 'English as a Second Language (ESL)',
                          score: chkEslScore,
                          setScore: setChkEslScore,
                          band: chkEslBand,
                          setBand: setChkEslBand,
                        },
                        {
                          title: 'Mathematics (Toán quốc tế)',
                          score: chkMathScore,
                          setScore: setChkMathScore,
                          band: chkMathBand,
                          setBand: setChkMathBand,
                        },
                        {
                          title: 'Science (Khoa học quốc tế)',
                          score: chkSciScore,
                          setScore: setChkSciScore,
                          band: chkSciBand,
                          setBand: setChkSciBand,
                        },
                      ].map((sub) => (
                        <div
                          key={sub.title}
                          className="p-3.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5"
                        >
                          <div className="text-xs font-extrabold text-slate-900">{sub.title}</div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Điểm môn ({chkScaleType === 'CHECKPOINT_50' ? '0–50' : '0.0–6.0'})
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={chkScaleType === 'CHECKPOINT_50' ? 50 : 6}
                              step={chkScaleType === 'CHECKPOINT_50' ? 1 : 0.1}
                              value={sub.score}
                              onChange={(e) => {
                                sub.setScore(e.target.value);
                                if (e.target.value !== '') {
                                  const c =
                                    chkScaleType === 'CHECKPOINT_6'
                                      ? classifyCheckpointLegacy6Score(Number(e.target.value))
                                      : classifyCheckpoint50Score(Number(e.target.value));
                                  sub.setBand(c.bandCode);
                                }
                              }}
                              placeholder="Để trống nếu không thi"
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:border-[#008B85] focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-600 mb-1">
                              Performance Band
                            </label>
                            <select
                              value={sub.band}
                              onChange={(e) => sub.setBand(e.target.value)}
                              className="w-full h-9 px-3 rounded-lg border border-slate-300 text-xs font-bold bg-white focus:border-[#008B85] focus:outline-none"
                            >
                              <option value="OUTSTANDING">Outstanding (41–50)</option>
                              <option value="HIGH">High (31–40)</option>
                              <option value="GOOD">Good (21–30)</option>
                              <option value="ASPIRING">Aspiring (11–20)</option>
                              <option value="BASIC">Basic (1–10)</option>
                              <option value="UNCLASSIFIED">Unclassified (0)</option>
                            </select>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Bước 4: Hồ sơ chứng chỉ & Thông báo */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#F1F5F9]">
                <span className="w-6 h-6 rounded-lg bg-[#003B3A] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                  4
                </span>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Hồ sơ chứng chỉ, minh chứng & Đồng bộ thông báo
                  </h3>
                  <p className="text-xs text-slate-500">
                    Lưu số hiệu Statement of Results / TRF, bản scan và gửi thông báo tới GVCN, Phụ huynh, Học sinh
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 tabular-nums">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Số hiệu chứng chỉ / TRF
                  </label>
                  <input
                    type="text"
                    value={certificateNumber}
                    onChange={(e) => setCertificateNumber(e.target.value)}
                    placeholder="VD: C1234567"
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-mono font-semibold text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Trạng thái chứng chỉ
                  </label>
                  <select
                    value={certificateStatus}
                    onChange={(e) => setCertificateStatus(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-bold text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                  >
                    <option value="PENDING">Đang chờ chứng chỉ gốc (Chưa lưu CC)</option>
                    <option value="RECEIVED_AT_SCHOOL">Đã về trường (Đã lưu CC)</option>
                    <option value="ISSUED_TO_STUDENT">Đã bàn giao học sinh (Đã lưu CC)</option>
                    <option value="DIGITAL_VERIFIED">Đã xác thực bản số (Đã lưu CC)</option>
                    <option value="NOT_AWARDED">Không cấp chứng chỉ</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Ngày cấp chứng chỉ
                  </label>
                  <DateInput
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-slate-300 text-xs font-semibold text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                  />
                </div>
              </div>

              {/* Tách riêng 2 tệp minh chứng: Phiếu điểm vs Chứng chỉ */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 tabular-nums">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <label className="block text-xs font-bold text-[#003B3A] mb-1.5">
                    1. Tệp / Link Phiếu điểm (Statement of Results / TRF)
                  </label>
                  <div className="relative">
                    <FileText className="w-3.5 h-3.5 text-[#008B85] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={statementFileUrl}
                      onChange={(e) => setStatementFileUrl(e.target.value)}
                      placeholder="https://... hoặc /uploads/phieu-diem.pdf"
                      className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                    />
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                  <label className="block text-xs font-bold text-[#003B3A] mb-1.5">
                    2. Tệp / Link Chứng chỉ (Certificate scan)
                  </label>
                  <div className="relative">
                    <Link2 className="w-3.5 h-3.5 text-[#059669] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={certificateFileUrl}
                      onChange={(e) => setCertificateFileUrl(e.target.value)}
                      placeholder="https://... hoặc /uploads/chung-chi.pdf"
                      className="w-full h-10 pl-8 pr-3 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ghi chú chuyên môn / Đối soát
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Ghi chú thêm về đợt thi hoặc chứng chỉ (nếu có)..."
                  className="w-full h-10 px-3.5 rounded-xl border border-slate-300 text-xs text-slate-900 bg-white focus:border-[#008B85] focus:outline-none"
                />
              </div>

              <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F0FDFA] border border-teal-200 cursor-pointer hover:bg-[#E6FAF7] transition">
                <input
                  type="checkbox"
                  checked={autoNotifyStakeholders}
                  onChange={(e) => setAutoNotifyStakeholders(e.target.checked)}
                  className="mt-0.5 rounded text-[#008B85] focus:ring-[#00A19A]"
                />
                <div className="text-xs min-w-0">
                  <div className="font-bold text-[#003B3A] flex items-center gap-1.5">
                    <Bell className="w-3.5 h-3.5 text-[#008B85] shrink-0" />
                    <span>
                      Tự động gửi thông báo 3 chiều (GVCN lớp • Phụ huynh • Cổng học sinh)
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Khi lưu kết quả đạt chứng chỉ, hệ thống tự động thông báo cho GVCN lớp{' '}
                    <strong>{className || 'SSM'}</strong>, gửi tin chúc mừng tới Phụ huynh và hiển thị trên Cổng Học sinh.
                  </p>
                </div>
              </label>
            </section>
          </div>

          {/* Sticky Footer với Tóm tắt kết quả trực tiếp */}
          <div className="shrink-0 bg-white border-t border-[#E2E8F0] px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 tabular-nums min-w-0">
              {studentId ? (
                <>
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F0FDFA] text-[#003B3A] border border-teal-200 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#059669]" />
                    {studentName}
                  </span>
                  <span className="font-semibold text-slate-700">
                    {EXAM_TYPE_META[examType]?.shortLabel}
                  </span>
                  <span className="text-slate-300">•</span>
                  <span className="font-extrabold text-[#008B85]">{footerSummaryText}</span>
                </>
              ) : (
                <span className="text-slate-500">
                  Chọn học sinh SSM ở Bước 2 để kích hoạt lưu kết quả
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={saving}
                className="h-10 px-5 rounded-xl bg-[#008B85] hover:bg-[#00736E] text-white text-xs font-extrabold shadow-xs disabled:opacity-50 inline-flex items-center gap-2 transition"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span>
                      {editingRecord ? 'Lưu cập nhật kết quả' : 'Lưu kết quả kỳ thi'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
