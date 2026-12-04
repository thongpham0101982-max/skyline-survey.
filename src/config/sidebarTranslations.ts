export type SupportedLanguage = "vi" | "en";

export interface SidebarTranslations {
  categories: Record<string, { vi: string; en: string }>;
  modules: Record<string, { vi: string; en: string }>;
  teacherNav: Record<string, { vi: string; en: string }>;
  parentNav: Record<string, { vi: string; en: string }>;
  common: Record<string, { vi: string; en: string }>;
}

export const SIDEBAR_TRANSLATIONS: SidebarTranslations = {
  categories: {
    ANALYTICS_HUB: { vi: "Phân tích tổng hợp", en: "Integrated Analytics" },
    SYSTEM_KPIS: { vi: "KPIs Hệ thống", en: "System KPIs" },
    SYSTEM: { vi: "Hệ thống", en: "System Administration" },
    KTDBCL: { vi: "Khảo thí & ĐBCL", en: "Testing & Quality Assurance" },
    GRADEBOOK_REMARKS: { vi: "Sổ điểm - Nhận xét", en: "Gradebooks & Remarks" },
    COMPETENCY_ASSESSMENT: { vi: "QL ĐG Năng lực", en: "Competency Assessment" },
    SPECIAL_SUBJECTS: { vi: "Môn học đặc thù Sky-Line", en: "Special Subjects Management" },
    EXPERIENTIAL: { vi: "Hoạt động trải nghiệm", en: "Experiential Activities" },
    TRAINING: { vi: "Quản lý Đào tạo", en: "Academic Management" },
    STUDENTS: { vi: "Học sinh", en: "Students" },
    ALUMNI_MANAGEMENT: { vi: "Quản lý Cựu học sinh (Alumni)", en: "Sky-Line Alumni Management" },
    ASSESSMENT: { vi: "Khảo sát đầu vào", en: "Entrance Assessment" },
    SURVEY: { vi: "Khảo sát", en: "Surveys & Feedback" },
    OBSERVATION: { vi: "Dự giờ & Phát triển chuyên môn", en: "Observation & Growth" },
    WORKHUB: { vi: "QA Workspace • KT&ĐBCL", en: "QA Workspace • Tasks & KPIs" },
    OTHER: { vi: "QA Workspace • KT&ĐBCL", en: "QA Workspace • KT&ĐBCL" },
  },
  modules: {
    // ANALYTICS_HUB
    CAMPUS_QUALITY_GOVERNANCE: {
      vi: "Quản trị chất lượng theo cơ sở",
      en: "Campus Quality Governance",
    },
    STUDENT_STATISTICS_REPORT: {
      vi: "Báo cáo thống kê học sinh",
      en: "Student Statistics Report",
    },
    BELOW_STANDARD_PROGRESS_KPI: {
      vi: "Thống kê HS dưới chuẩn & Tiến bộ",
      en: "Below-Standard & Progress KPIs",
    },
    TEACHER_PORTFOLIO: {
      vi: "Hồ sơ giáo viên",
      en: "Teacher Portfolio",
    },
    TEACHER_ACHIEVEMENTS: {
      vi: "Quản lý kết quả, thành tích giáo viên",
      en: "Teacher Results & Achievements",
    },
    TEACHER_ACHIEVEMENTS_LEDGER: {
      vi: "1. Kết quả & Thành tích GV",
      en: "1. Teacher Results & Achievements",
    },
    TEACHER_QUALITY_GOVERNANCE: {
      vi: "Thành tích và bồi dưỡng GV",
      en: "Teacher Achievements & Development",
    },
    TEACHER_QUALITY_ACHIEVEMENT_DEV: {
      vi: "Thành tích & Bồi dưỡng GV",
      en: "Teacher Achievements & Development",
    },
    TEACHER_QUALITY_MONTHLY_OBS: {
      vi: "Dự giờ theo tháng",
      en: "Monthly Class Observations",
    },
    TEACHER_QUALITY_COACHING: {
      vi: "2. Bồi dưỡng & Phát triển CM",
      en: "2. Coaching & Professional Development",
    },

    // SYSTEM_KPIS
    KPI_PHAM_CHAT_TU_HAO: {
      vi: "Phẩm chất HS & Tự hào Sky-Line",
      en: "Student Qualities (IP2.1) & Pride NPS",
    },

    // SYSTEM
    AUDIT_LOGS: { vi: "Nhật ký Hệ thống", en: "System Audit Logs" },
    MAINTENANCE: { vi: "Sao lưu & Bảo trì", en: "Backup & Maintenance" },
    ROLES: { vi: "Quản lý Nhóm quyền", en: "Role Permissions" },
    USERS: { vi: "Tài khoản Nhân sự", en: "Staff Accounts" },
    CAMPUSES: { vi: "Quản lý Cơ sở", en: "Campus Management" },
    PARENTS: { vi: "Tài khoản PHHS", en: "Parent Accounts" },
    STUDENT_PORTAL_CONFIG: { vi: "Cổng ảnh học sinh", en: "Student Photo Portal" },

    // KTDBCL
    KTDBCL_CONNECT: { vi: "KT&ĐBCL Connect", en: "QA & Testing Connect" },
    KTDBCL_HOP_PHU_HUYNH: { vi: "Họp Phụ huynh số", en: "Digital Parent Meeting" },
    KTDBCL_HPH_OVERVIEW: { vi: "1. Dashboard Chất lượng (11 KPI)", en: "1. Quality Dashboard (11 KPIs)" },
    KTDBCL_HPH_MEETINGS: { vi: "2. Quản lý Lịch họp & Phê duyệt", en: "2. Meeting Schedule & Approval" },
    KTDBCL_HPH_FEEDBACK: { vi: "3. Giám sát Ý kiến & SLA", en: "3. Feedback & SLA Monitoring" },
    KTDBCL_HPH_MINUTES: { vi: "4. Duyệt Biên bản & Nhiệm vụ", en: "4. Minutes & Post-Meeting Tasks" },
    KTDBCL_CONNECT_DASHBOARD: { vi: "1. Kênh tiếp nhận & Xử lý", en: "1. Request Inbox & Handling" },
    KTDBCL_CONNECT_ANNOUNCEMENTS: { vi: "2. Thông báo nghiệp vụ", en: "2. Official Announcements" },
    KTDBCL_CONNECT_KNOWLEDGE: { vi: "3. Kho tri thức & Hướng dẫn", en: "3. Knowledge Base & FAQ" },
    KTDBCL_CONNECT_METRICS: { vi: "4. Dashboard & Thống kê", en: "4. Dashboard & Analytics" },
    KTDBCL_EXAMS: { vi: "QL Thành tích", en: "Achievements & Competitions" },
    KTDBCL_EXAM_RESULTS: { vi: "Nhập kết quả & Thành tích", en: "Enter Results & Awards" },
    KTDBCL_EXAM_LIST: { vi: "Danh sách kỳ thi", en: "Competitions List" },
    KTDBCL_EXAM_STUDENTS: { vi: "Đăng ký dự thi", en: "Student Registration" },
    KTDBCL_EXAM_CATEGORIES: { vi: "Danh mục kỳ thi", en: "Competition Categories" },
    KTDBCL_EXAM_ROUNDS: { vi: "Vòng thi", en: "Competition Rounds" },
    KTDBCL_EXAM_ACHIEVEMENTS: { vi: "Loại & Mức giải", en: "Award Types & Levels" },
    KTDBCL_INTERNATIONAL_EXAMS: { vi: "Khảo thí Quốc tế & Chứng chỉ", en: "International Exams & Certificates" },
    KTDBCL_INTL_DASHBOARDS: { vi: "1. Dashboard Chuyên biệt (5 Chuẩn)", en: "1. Specialized Dashboards (5 Standards)" },
    KTDBCL_INTL_RESULTS: { vi: "2. Sổ Kết quả & Thành phần", en: "2. Results & Components Ledger" },
    KTDBCL_INTL_CERTIFICATES: { vi: "3. Kho Lưu trữ Chứng chỉ", en: "3. Certificates Vault" },
    KTDBCL_INTL_IMPORT: { vi: "4. Import Excel & Đối soát HS", en: "4. Historical Excel Import & Reconcile" },
    KTDBCL_HUONG_NGHIEP: { vi: "QL Hướng nghiệp", en: "Career Guidance" },
    KTDBCL_SUPPORT: { vi: "Hỗ trợ học tập", en: "Academic Support" },
    KTDBCL_GRADE_REMARKS: { vi: "Sổ điểm Vnedu", en: "VnEdu Gradebook & Remarks" },
    KTDBCL_GRADE_CTQT: { vi: "Sổ điểm CTQT", en: "International Gradebook (CTQT)" },
    KTDBCL_THONG_KE_BAO_CAO: { vi: "Thống kê báo cáo", en: "Unlock Requests & Parent Feedback" },
    KTDBCL_TK_DUYET_MO_SO: { vi: "1. Duyệt yêu cầu mở sổ điểm", en: "1. Gradebook Unlock Requests" },
    KTDBCL_TK_PHAN_HOI: { vi: "2. Phản hồi PHHS & Trao đổi", en: "2. Parent Feedback & Dialogue" },
    KTDBCL_TK_HS_CAM_KET: { vi: "3. Học sinh cam kết đầu vào", en: "3. Entrance Commitment Students" },
    KTDBCL_PHAN_TICH_THKQ: { vi: "Phân tích Tổng hợp Kết quả (THKQ)", en: "Integrated Results Analytics (THKQ)" },
    KTDBCL_THKQ_KT_DINH_KY: { vi: "1. TK kết quả kiểm tra định kỳ", en: "1. Periodic Test Results (vnEdu)" },
    KTDBCL_THKQ_CHAT_LUONG_GV: { vi: "2. Chất lượng KT theo giáo viên", en: "2. Test Quality by Teacher" },
    KTDBCL_THKQ_DIEM_TB: { vi: "3. ĐTB theo môn, khối, cơ sở", en: "3. Averages by Subject, Grade & Campus" },
    KTDBCL_THKQ_KHOANG_DIEM: { vi: "4. Phân phối theo khoảng điểm", en: "4. Score Range Distribution" },
    KTDBCL_THKQ_TONG_HOP_HE_THONG: { vi: "5. Thống kê cơ bản", en: "5. Basic Statistics" },
    KTDBCL_THKQ_HS_CAM_KET: { vi: "6. Học sinh cam kết đầu vào", en: "6. Entrance Commitment Students" },
    KTDBCL_GIAM_SAT_TIEN_DO: { vi: "Giám sát tiến độ nhập điểm", en: "Grade Entry Progress Monitor" },
    KTDBCL_GSTD_HS_THIEU_DIEM: { vi: "1. Thống kê học sinh thiếu điểm", en: "1. Students Missing Grades" },
    KTDBCL_GSTD_TINH_HINH_NHAP: { vi: "2. Thống kê tình hình nhập điểm", en: "2. Grade Entry Status" },
    KTDBCL_THKQ_GIAM_SAT_NHAP: { vi: "Giám sát tiến độ nhập điểm", en: "Grade Entry Progress Monitor" },
    KTDBCL_XUAT_BANG_DIEM: { vi: "Xuất bảng điểm", en: "Export Report Cards" },

    // COMPETENCY_ASSESSMENT (QL ĐG Năng lực)
    QL_DGNL: { vi: "QL ĐG Năng lực", en: "Competency Assessment" },
    COMPETENCY_IMPORT: { vi: "Import ĐGNL (Radar)", en: "Import Assessment (Radar)" },
    COMPETENCY_SUBJECTS: { vi: "Danh mục Mã môn ĐGNL", en: "Competency Subject Codes" },
    COMPETENCY_ALIASES: { vi: "Từ điển Alias Môn & NL", en: "Subject & Competency Aliases" },
    COMPETENCY_HISTORY: { vi: "Lịch sử Import ĐGNL", en: "Import History" },

    // SPECIAL_SUBJECTS
    SPECIAL_SUBJECTS_ROOT: { vi: "Môn học đặc thù", en: "Special Subjects" },
    SPEC_SUB_DASHBOARD: { vi: "1. Dashboard & Báo cáo", en: "1. Dashboard & Reports" },
    SPEC_SUB_CATALOGS: { vi: "2. Danh mục Môn đặc thù", en: "2. Subject Catalogs" },
    SPEC_SUB_CURRICULUMS: { vi: "3. Khung chương trình", en: "3. Curriculums & Lessons" },
    SPEC_SUB_ASSIGNMENTS: { vi: "4. Phân công giảng dạy", en: "4. Teaching Assignments" },
    SPEC_SUB_CXXH: { vi: "5. Giám sát GD Cảm xúc (1–9)", en: "5. Monitor Emotion Education (1–9)" },
    SPEC_SUB_GDGT: { vi: "6. Giám sát GD Giới tính (6–9)", en: "6. Monitor Sex Education (6–9)" },
    SPEC_SUB_FIN_EDU: { vi: "7. Giám sát GD Tài chính (1–9)", en: "7. Monitor Financial Education (1–9)" },
    SPEC_SUB_GDHN: { vi: "8. Giám sát GD Hướng nghiệp (6–12)", en: "8. Monitor Career Guidance (6–12)" },
    SPEC_SUB_FIN_GAME_REPORT: { vi: "9. Báo cáo Game GD Tài chính", en: "9. Fin-Edu Gamification Report" },

    // EXPERIENTIAL
    EXPERIENTIAL_ACTIVITIES: { vi: "Hoạt động trải nghiệm", en: "Experiential Activities" },
    EXP_ACT_CATALOGS: { vi: "1. Danh mục HĐTN & Ngoại khóa", en: "1. Activity Catalog" },
    EXP_ACT_MANAGE: { vi: "2. Quản lý Triển khai & Đánh giá", en: "2. Implementation & Assessment" },
    EXP_ACT_THEMES: { vi: "3. Chủ đề giáo dục", en: "3. Educational Themes" },
    EXP_ACT_REPORTS: { vi: "4. Dashboard Giám sát Tiến độ", en: "4. Progress Dashboard" },

    // PARENT MEETING
    NAMEPLATES_PHHS: { vi: "In bảng tên Họp PHHS", en: "Parent Meeting Nameplates" },

    // TRAINING
    TEACHERS: { vi: "Quản lý Giáo viên", en: "Teacher Management" },
    CO_VAN_HOC_TAP: { vi: "QL Cố vấn học tập", en: "Academic Advising" },
    CO_VAN_PRESETS: { vi: "QL Phiếu mẫu Mục tiêu", en: "Goal Templates" },
    CO_VAN_DASHBOARD: { vi: "Dashboard Theo dõi", en: "Advisory Dashboard" },
    CO_VAN_CONSULTATIONS: { vi: "Báo cáo tổng hợp", en: "Advisory Summary Reports" },
    DEPARTMENTS: { vi: "Tổ chuyên môn", en: "Academic Departments" },
    SUBJECTS: { vi: "Quản lý môn học", en: "Subject Management" },
    ACADEMIC_YEARS: { vi: "Năm học & Học kỳ", en: "Academic Years & Semesters" },
    MANAGE_CLASSES: { vi: "Quản lý Lớp học", en: "Class Management" },
    ASSIGNMENTS: { vi: "Phân công giảng dạy", en: "Teaching Assignments" },
    TIMETABLE: { vi: "Thời khóa biểu", en: "Timetable Management" },
    TIMETABLE_OVERVIEW: { vi: "1. Tổng quan", en: "1. Overview" },
    TIMETABLE_CONFIG: { vi: "2. Cấu hình thời khóa biểu", en: "2. Timetable Configuration" },
    TIMETABLE_QUOTA: { vi: "3. Định mức & Phân công", en: "3. Quotas & Assignments" },
    TIMETABLE_SCHEDULE: { vi: "4. Xếp TKB (Kéo & Thả)", en: "4. Drag & Drop Scheduler" },
    TIMETABLE_LOOKUP: { vi: "5. Tra cứu thời khóa biểu", en: "5. Timetable Lookup" },
    TIMETABLE_ADJUST: { vi: "6. Điều chỉnh & Dạy thay", en: "6. Adjustments & Substitutions" },
    TIMETABLE_PUBLISH: { vi: "7. Duyệt & Ban hành", en: "7. Approval & Publishing" },
    STUDENT_TRANSFERS: { vi: "Quản lý HS lưu chuyển", en: "Student Transfers" },
    STUDENT_NAME_REQUESTS: { vi: "Yêu cầu đổi tên HS", en: "Student Name Requests" },
    MONTHLY_ENROLLMENT: { vi: "Theo dõi Sỹ số Tháng", en: "Monthly Enrollment" },
    DESTINATION_SCHOOLS: { vi: "Danh mục Trường học", en: "Partner Schools" },
    TEACHER_TRANSFERS: { vi: "Kết chuyển Nhân sự", en: "Staff Transfers" },

    // STUDENTS
    ADMIN_STUDENT_PROFILES: { vi: "Hồ sơ học sinh (CV năng lực)", en: "Student Profiles (CV)" },
    STUDENT_REWARDS: { vi: "Quản lý khen thưởng", en: "Rewards Management" },
    STUDENT_HONORS: { vi: "Vinh danh học sinh", en: "Student Honors" },

    // ALUMNI_MANAGEMENT
    ALUMNI_DASHBOARD: { vi: "1. Tổng quan Alumni", en: "1. Alumni Overview" },
    ALUMNI_LIST: { vi: "2. Danh sách cựu học sinh", en: "2. Alumni Directory" },
    ALUMNI_QR: { vi: "3. Quản lý mã QR", en: "3. QR Code Management" },
    ALUMNI_SUBMISSIONS: { vi: "4. Tiếp nhận cập nhật", en: "4. Update Submissions" },
    ALUMNI_JOURNEY: { vi: "5. Hành trình học tập & nghề nghiệp", en: "5. Education & Career Journey" },
    ALUMNI_REPORTS: { vi: "6. Báo cáo và phân tích", en: "6. Reports & Analytics" },
    ALUMNI_CONFIG: { vi: "7. Cấu hình và phân quyền", en: "7. Configuration & Access" },

    // ASSESSMENT
    DIEU_HANH_KHAO_SAT: { vi: "Điều hành & Tiến độ KSĐV", en: "Entrance Progress & Operations" },
    STUDENT_INFO: { vi: "Đợt & Danh sách khảo sát", en: "Batches & Survey Roster" },
    STUDENT_INFO_K12: { vi: "Phổ thông K-12", en: "K-12 General" },
    STUDENT_INFO_MAM_NON: { vi: "Mầm non", en: "Preschool" },
    PHAN_CONG_KHAO_SAT: { vi: "Phân công khảo sát", en: "Assessment Assignment" },
    PHAN_CONG_K12: { vi: "Phân công K-12", en: "K-12 Assignment" },
    PHAN_CONG_MAM_NON: { vi: "Phân công Mầm non", en: "Preschool Assignment" },
    KET_QUA_KHAO_SAT: { vi: "Kết quả & Định hướng", en: "Results & Orientation" },
    KQKS_K12: { vi: "Phổ thông K-12", en: "K-12 Results" },
    KQKS_MAM_NON: { vi: "Mầm non", en: "Preschool Results" },
    XET_DUYET_KET_QUA: { vi: "Xét duyệt kết quả", en: "Result Approval" },
    INPUT_ASSESSMENTS_REPORTS: { vi: "Xét duyệt K-12", en: "K-12 Approval" },
    XET_DUYET_MAM_NON: { vi: "Xét duyệt Mầm non", en: "Preschool Approval" },
    INPUT_ASSESSMENT_REPORTS: { vi: "Văn bản & Xuất báo cáo", en: "Documents & Reports" },
    CAU_HINH_KHAO_SAT: { vi: "Cấu hình khảo sát", en: "Assessment Configuration" },
    CAU_HINH_FILE_DIEM_KSDV: { vi: "Cấu hình file điểm KSĐV", en: "Score Sheet Template" },
    ADMIN_STUDENT_PROFILES: { vi: "Hồ sơ học sinh (CV năng lực)", en: "Student Competency Profiles" },

    // SURVEY
    MANAGE_SURVEYS: { vi: "Quản lý Khảo sát", en: "Survey Management" },
    SURVEY_LIST: { vi: "Quản lý Khảo sát", en: "Survey List" },
    SURVEY_CATALOG: { vi: "Danh mục Khảo sát", en: "Survey Categories" },
    SURVEY_RESULTS: { vi: "Kết quả KS", en: "Survey Results" },
    NPS_ANALYSIS: { vi: "Phân tích NPS", en: "NPS Analysis" },
    FEEDBACK: { vi: "Theo dõi Phản hồi", en: "Feedback Tracking" },

    // OBSERVATION
    DU_GIO_K12: { vi: "Khối Phổ thông", en: "K-12 Observation" },
    DU_GIO_MAM_NON: { vi: "Khối Mầm non", en: "Preschool Observation" },
    DU_GIO_GVNN: { vi: "Tiếng Anh – Chương trình Song ngữ", en: "English – Bilingual Program" },
    TONG_HOP_DU_GIO: { vi: "Tổng hợp kết quả", en: "Observation Summary" },
    TONG_HOP_DU_GIO_K12: { vi: "Phổ thông K-12", en: "K-12 Observation Summary" },
    TONG_HOP_DU_GIO_MN: { vi: "Mầm non", en: "Preschool Observation Summary" },
    TONG_HOP_DU_GIO_DIEU_HANH: { vi: "Điều hành", en: "Leadership Overview" },
    MA_TRAN_DU_GIO_TTCM: { vi: "Ma trận dự giờ TTCM", en: "HOD Observation Matrix" },
    XET_DUYET_DANH_GIA_LAI: { vi: "Xét duyệt đánh giá lại", en: "Re-evaluation Approval" },

    // QA WORKSPACE KT&ĐBCL (Hợp nhất quản lý công việc, kế hoạch, báo cáo & KPI)
    WORKHUB_OVERVIEW: { vi: "Tổng quan tiến độ & KPI", en: "Progress & KPI Overview" },
    TASKS: { vi: "Điều hành & giao việc", en: "Task Operations & Assignment" },
    WORKHUB_PLANS: { vi: "Kế hoạch công tác", en: "Work Plans" },
    WEEKLY_REPORTS: { vi: "Báo cáo tuần & tháng", en: "Weekly & Monthly Reports" },
    WORKHUB_KPIS: { vi: "Chỉ tiêu & đánh giá KPI", en: "KPI Targets & Evaluation" },
  },
  teacherNav: {
    overview: { vi: "Tổng quan", en: "Overview" },
    my_tasks: { vi: "Nhiệm vụ của tôi", en: "My Tasks" },
    ktdbcl_connect: { vi: "KT&ĐBCL Connect", en: "QA Connect & Support" },
    homeroom_section: { vi: "Chủ nhiệm & Học sinh", en: "Homeroom & Students" },
    homeroom_class: { vi: "Lớp chủ nhiệm", en: "Homeroom Class" },
    homeroom_surveys: { vi: "NPS & Phản hồi PHHS", en: "NPS & Parent Feedback" },
    homeroom_advisor: { vi: "Cố vấn học tập", en: "Academic Advising" },
    homeroom_profiles: { vi: "Hồ sơ học tập", en: "Student Academic Profile" },
    homeroom_nameplates: { vi: "In bảng tên Họp PHHS", en: "Parent Meeting Nameplates" },
    homeroom_support: { vi: "Phụ đạo & Bồi dưỡng", en: "Academic Support & Tutoring" },
    homeroom_grades: { vi: "Điểm lớp chủ nhiệm", en: "Homeroom Grades" },

    subject_section: { vi: "Giảng dạy & Chuyên môn", en: "Teaching & Academics" },
    input_assessments: { vi: "Phỏng vấn định hướng", en: "Entrance Orientation Interview" },
    input_assessments_k12: { vi: "Phỏng vấn định hướng Phổ thông", en: "Entrance Orientation (K-12)" },
    input_assessments_preschool: { vi: "Phỏng vấn định hướng Mầm non", en: "Entrance Orientation (Preschool)" },
    subject_experiential: { vi: "Sổ theo dõi Hoạt động trải nghiệm", en: "Experiential Activity Log" },
    subject_gradebook: { vi: "Sổ điểm – Nhận xét (CT Bộ)", en: "MOET Gradebook & Remarks" },
    subject_intl_gradebook: { vi: "Sổ điểm CTQT", en: "International Gradebook" },
    subject_quality: { vi: "Phân tích chất lượng", en: "Quality Analytics" },
    subject_assignments: { vi: "Phân công giảng dạy", en: "Teaching Assignments" },
    subject_tutoring: { vi: "Phụ đạo & Bồi dưỡng", en: "Tutoring & Support" },
    subject_timetable: { vi: "Thời khóa biểu", en: "Timetable" },

    observation_section: { vi: "Dự giờ & PTCM", en: "Observation & Growth" },
    obs_k12: { vi: "Khối Phổ thông", en: "K-12 Observation" },
    obs_preschool: { vi: "Khối Mầm non", en: "Preschool Observation" },
    obs_foreign: { vi: "Tiếng Anh – Chương trình Song ngữ", en: "English – Bilingual Program" },
    group_01: { vi: "01. Tổng quan & Nhiệm vụ", en: "01. Overview & Tasks" },
    group_02: { vi: "02. Hồ sơ & Đồng hành Học sinh", en: "02. Student Records & Companion" },
    group_03: { vi: "03. Chủ nhiệm & Phát triển Lớp học", en: "03. Homeroom & Class Growth" },
    group_04: { vi: "04. Cố vấn Học tập", en: "04. Academic Advisory" },
    group_05: { vi: "05. Khảo thí & Đánh giá", en: "05. Testing & Assessment" },
    group_06: { vi: "06. Các môn đặc thù Sky-Line", en: "06. Sky-Line Special Subjects" },
    group_07: { vi: "07. Chất lượng & Tiến bộ Học tập", en: "07. Quality & Academic Progress" },
    group_08: { vi: "08. Hỗ trợ & Bồi dưỡng Học tập", en: "08. Academic Support & Tutoring" },
    group_09: { vi: "09. Hoạt động Trải nghiệm", en: "09. Experiential Activities" },
    group_10: { vi: "10. Dự giờ & Phát triển Chuyên môn", en: "10. Observation & Professional Growth" },
    group_11: { vi: "11. Phối hợp Gia đình – Nhà trường", en: "11. Family – School Partnership" },
    group_12: { vi: "12. Tiện ích & Chữ ký số", en: "12. Utilities & Digital Signature" },
  },
  parentNav: {
    overview: { vi: "Tổng quan", en: "Overview" },
    timetable: { vi: "Thời khóa biểu", en: "Timetable" },
    notifications: { vi: "Thông báo & Liên lạc", en: "Notifications & Inbox" },
    meetings: { vi: "Họp Phụ huynh", en: "Parent Meetings" },
    surveys: { vi: "Khảo sát định kỳ", en: "Periodic Surveys" },
    grades: { vi: "Kết quả học tập", en: "Academic Results" },
    profile: { vi: "Hồ sơ học sinh", en: "Student Profile" },
    advisory: { vi: "Cố vấn học tập", en: "Academic Advisory" },
  },
  common: {
    dashboard: { vi: "Dashboard", en: "Dashboard" },
    collapse: { vi: "Thu gọn", en: "Collapse" },
    expand: { vi: "Mở rộng", en: "Expand" },
    signout: { vi: "Đăng xuất", en: "Sign out" },
    loading: { vi: "Đang tải...", en: "Loading..." },
    language: { vi: "Ngôn ngữ", en: "Language" },
  }
};

export function getCategoryName(catId: string, defaultName: string, lang: SupportedLanguage): string {
  if (lang === "en" && SIDEBAR_TRANSLATIONS.categories[catId]?.en) {
    return SIDEBAR_TRANSLATIONS.categories[catId].en;
  }
  return SIDEBAR_TRANSLATIONS.categories[catId]?.vi || defaultName;
}

export function getModuleName(code: string, defaultName: string, lang: SupportedLanguage): string {
  if (lang === "en" && SIDEBAR_TRANSLATIONS.modules[code]?.en) {
    return SIDEBAR_TRANSLATIONS.modules[code].en;
  }
  return SIDEBAR_TRANSLATIONS.modules[code]?.vi || defaultName;
}
