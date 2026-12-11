/**
 * Nhãn năm học hiện tại (ví dụ "2026-2027"), tính theo ngày: năm học mới bắt đầu từ tháng 8.
 * Dùng thay cho chuỗi năm học viết cứng khi bản ghi chưa có năm học, để không hiển thị năm cũ.
 */
export function currentSchoolYearLabel(separator = "-", now: Date = new Date()): string {
  const year = now.getFullYear();
  const startYear = now.getMonth() >= 7 ? year : year - 1;
  return `${startYear}${separator}${startYear + 1}`;
}
