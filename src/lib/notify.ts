import toast from "react-hot-toast"

const ERROR_HINT = /(lỗi|không thể|thất bại|không hợp lệ|không được|chưa được|thiếu|vui lòng|cảnh báo|từ chối|error|failed|invalid|⚠|❌)/i
const SUCCESS_HINT = /(thành công|đã lưu|đã cập nhật|đã gửi|đã xóa|đã tạo|hoàn tất|✅|success)/i

/**
 * Thông báo dạng toast thay cho window.alert (không chặn thao tác, đồng nhất giao diện).
 * Tự chọn kiểu lỗi / thành công theo nội dung; giữ xuống dòng của thông điệp.
 */
export function notify(message: unknown): void {
  const text =
    message instanceof Error
      ? message.message
      : typeof message === "string"
        ? message
        : message == null
          ? ""
          : (() => {
              try {
                return JSON.stringify(message)
              } catch {
                return String(message)
              }
            })()
  if (!text) return
  const options = {
    duration: Math.min(9000, 3000 + text.length * 40),
    style: { whiteSpace: "pre-line" as const, maxWidth: 480 },
  }
  if (SUCCESS_HINT.test(text) && !/không thành công/i.test(text)) toast.success(text, options)
  else if (ERROR_HINT.test(text)) toast.error(text, options)
  else toast(text, options)
}
