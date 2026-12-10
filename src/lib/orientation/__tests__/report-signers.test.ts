import { describe, it, expect } from "vitest";
import { resolveReportSigners } from "../report-signers";

describe("resolveReportSigners", () => {
  it("không lấy nhầm tên GĐCS (student.signatureName) sang GV Khảo sát / Định hướng hoặc GV Tâm lý", () => {
    const res = resolveReportSigners({
      student: {
        id: "st_1",
        studentCode: "HS1010202245",
        admissionResult: "Không đạt - Không kiểm tra lại",
        signatureName: "Tống Thiên Long",
        directorNote:
          "GĐCS (Giám đốc Cơ sở (Duyệt qua Email)) phê duyệt qua Email: Không đạt - Không kiểm tra lại",
        scores: [
          {
            subject: { code: "TLY", name: "Tâm lý học đường" },
            teacherName: "Lê Thị Tâm Lý",
            scores: JSON.stringify([11, 6, 6, 11, 10, 6, 50]),
            updatedAt: "2026-11-23T08:00:00.000Z",
          },
          {
            subject: { code: "TCI", name: "Bộ chuẩn phát triển trẻ em 5-6 tuổi (TCI)" },
            teacherName: "Nguyễn Thị Mơ",
            scores: JSON.stringify(["Đạt"]),
            comments: JSON.stringify([
              JSON.stringify({
                _tciMeta: {
                  signatureStatus: "SIGNED",
                  signerName: "Nguyễn Thị Mơ",
                  signedAt: "2026-11-23T09:00:00.000Z",
                },
              }),
            ]),
            updatedAt: "2026-11-23T09:00:00.000Z",
          },
        ],
      },
      hasRealPsychData: false,
      campusName: "CS1",
      campusDirector: {
        id: "u_gdcs_cs1",
        fullName: "Tống Thiên Long",
        role: "GDCS",
        campusCode: "CS1",
      },
      signatureUserRole: "GDCS",
      assignedPsychologyTeachers: [{ fullName: "Lê Thị Tâm Lý" }],
    });

    // 3.1 GV Tâm lý phải là GV chấm/được phân công Tâm lý, tuyệt đối KHÔNG phải Tống Thiên Long
    expect(res.psychology.teacherName).toBe("Lê Thị Tâm Lý");
    expect(res.psychology.isSigned).toBe(true);

    // GV Khảo sát / Định hướng phải là GV thực hiện khảo sát (TCI Nguyễn Thị Mơ), phối hợp Lê Thị Tâm Lý
    expect(res.examinerOrientation.primaryName).toBe("Nguyễn Thị Mơ");
    expect(res.examinerOrientation.hasDigitalSign).toBe(true);
    expect(res.examinerOrientation.digitalSignName).toBe("Nguyễn Thị Mơ");
    expect(res.examinerOrientation.additionalExaminers).toContain("Lê Thị Tâm Lý (Tâm lý)");

    // Hội đồng Tuyển sinh / GĐCS phải là Tống Thiên Long (đúng phân quyền GĐCS CS1)
    expect(res.councilDirector.displayName).toBe("Tống Thiên Long");
    expect(res.councilDirector.approverLabel).toBe("Tống Thiên Long");
    expect(res.councilDirector.isApproved).toBe(true);
    expect(res.councilDirector.approvedViaEmail).toBe(true);
  });

  it("ưu tiên GV Phỏng vấn định hướng từ phiếu PVĐH khi đã được phân công & xác nhận", () => {
    const res = resolveReportSigners({
      student: {
        id: "st_2",
        studentCode: "HS20260002",
        admissionResult: "Đạt",
        signatureName: "Phạm Thị Khánh (GĐCS)",
        scores: [
          {
            subject: { code: "TOA", name: "Toán" },
            teacherName: "Trần Văn Toán",
          },
        ],
      },
      pvdhRecord: {
        studentInterviewerName: "Nguyễn Thị Định Hướng",
        status: "LOCKED",
        lockedByName: "Trần Quản Lý CM",
        lockedAt: "2026-11-24T10:00:00.000Z",
      },
      campusName: "CS2",
      campusDirector: {
        fullName: "Phạm Thị Khánh",
        role: "GDCS",
        campusCode: "CS2",
      },
      signatureUserRole: "GDCS",
    });

    expect(res.examinerOrientation.primaryName).toBe("Nguyễn Thị Định Hướng");
    expect(res.examinerOrientation.hasDigitalSign).toBe(true);
    expect(res.examinerOrientation.additionalExaminers).toContain("Trần Văn Toán (Toán)");
    expect(res.qlcm.displayName).toBe("Trần Quản Lý CM");
    expect(res.qlcm.isVerified).toBe(true);
    expect(res.councilDirector.displayName).toBe("Phạm Thị Khánh");
  });

  it("không để chữ ký giáo viên thường (role TEACHER) lọt sang ô Hội đồng Tuyển sinh / Giám đốc Cơ sở", () => {
    const res = resolveReportSigners({
      student: {
        id: "st_3",
        studentCode: "HS20260003",
        admissionResult: "",
        signatureName: "Nguyễn Thị Lan", // Chữ ký B4 của GV thường
        scores: [],
      },
      campusName: "CS3",
      campusDirector: {
        fullName: "Trần Thị Thanh",
        role: "GDCS",
        campusCode: "CS3",
      },
      signatureUserRole: "TEACHER",
      assignedOrientationTeacher: {
        teacherName: "Nguyễn Thị Lan",
      },
    });

    expect(res.examinerOrientation.primaryName).toBe("Nguyễn Thị Lan");
    expect(res.councilDirector.displayName).toBe("Trần Thị Thanh");
    expect(res.councilDirector.approverLabel).toBe("Chờ phê duyệt (Trần Thị Thanh)");
    expect(res.councilDirector.isApproved).toBe(false);
  });

  it("thay thế placeholder 'Giám đốc Cơ sở (Duyệt qua Email)' bằng tên GĐCS theo phân quyền Cơ sở", () => {
    const res = resolveReportSigners({
      student: {
        id: "st_4",
        studentCode: "HS20260004",
        admissionResult: "Đạt",
        signatureName: "Giám đốc Cơ sở (Duyệt qua Email)",
        directorNote: "GĐCS (Giám đốc Cơ sở (Duyệt qua Email)) phê duyệt qua Email: Đạt",
        scores: [],
      },
      campusName: "CS4",
      campusDirector: {
        fullName: "Cao Thanh Trung",
        role: "GDCS",
        campusCode: "CS4",
      },
    });

    expect(res.councilDirector.displayName).toBe("Cao Thanh Trung");
    expect(res.councilDirector.approverLabel).toBe("Cao Thanh Trung");
    expect(res.councilDirector.isApproved).toBe(true);
  });
});
