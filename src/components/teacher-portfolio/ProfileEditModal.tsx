"use client"

import { useState, useRef } from "react"
import { Camera, X, Save, Trash2, Loader2, CheckCircle2, AlertCircle } from "lucide-react"
import type { TeacherPortfolioDetailResponse } from "@/lib/teacher-portfolio/types"
import { DateInput } from "@/components/ui/date-input"

interface ProfileEditModalProps {
  profile: TeacherPortfolioDetailResponse["profile"]
  onClose: () => void
  onSaved: () => void
}

/**
 * Center-crops and compresses an uploaded image to a crisp 400x400 JPEG/WebP data URI
 * so large mobile photos always stay fast and well within the 2MB limit.
 */
async function compressAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Không thể đọc tệp ảnh."))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error("Tệp ảnh không hợp lệ."))
      img.onload = () => {
        const size = 400
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(String(reader.result || ""))
          return
        }
        const minSide = Math.min(img.width, img.height)
        const sx = (img.width - minSide) / 2
        const sy = (img.height - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88)
        resolve(dataUrl)
      }
      img.src = String(reader.result || "")
    }
    reader.readAsDataURL(file)
  })
}

export function ProfileEditModal({ profile, onClose, onSaved }: ProfileEditModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [avatarUrl, setAvatarUrl] = useState<string | null>(profile.avatarUrl)
  const [avatarDirty, setAvatarDirty] = useState(false)
  const [phone, setPhone] = useState(profile.phone || "")
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth || "")
  const [headline, setHeadline] = useState(profile.headline || "")
  const [qualification, setQualification] = useState(profile.qualification || "")
  const [specialization, setSpecialization] = useState(profile.specialization || "")
  const [certificates, setCertificates] = useState(profile.certificates || "")
  const [bio, setBio] = useState(profile.bio || "")
  const [teachingPhilosophy, setTeachingPhilosophy] = useState(profile.teachingPhilosophy || "")

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setError(null)
    if (!/^image\/(png|jpeg|jpg|webp)$/i.test(file.type)) {
      setError("Vui lòng chọn ảnh định dạng PNG, JPG hoặc WebP.")
      return
    }
    try {
      const compressed = await compressAvatarFile(file)
      setAvatarUrl(compressed)
      setAvatarDirty(true)
    } catch (err: any) {
      setError(err?.message || "Lỗi xử lý ảnh.")
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      const payload: Record<string, any> = {
        phone,
        dateOfBirth,
        headline,
        qualification,
        specialization,
        certificates,
        bio,
        teachingPhilosophy,
      }
      if (avatarDirty) {
        payload.avatarUrl = avatarUrl
      }

      const res = await fetch(`/api/teacher-portfolio/${encodeURIComponent(profile.teacherId)}/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json?.error || "Không thể lưu thông tin hồ sơ.")
      }
      setSuccess(true)
      setTimeout(() => {
        onSaved()
        onClose()
      }, 450)
    } catch (err: any) {
      setError(err?.message || "Đã xảy ra lỗi khi lưu thông tin.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 bg-[#003B3A] text-white flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-bold">Cập nhật ảnh & thông tin hồ sơ giáo viên</h2>
            <p className="text-[11px] text-teal-100 mt-0.5">
              {profile.teacherName} ({profile.teacherCode}) • Thông tin tổ chức (Cơ sở, Tổ CM, Chức vụ) đồng bộ từ nhân sự SSM.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4 text-xs">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 flex items-center gap-2 font-medium">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Đã cập nhật hồ sơ thành công!</span>
            </div>
          )}

          {/* Avatar Upload Row */}
          <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="relative shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={profile.teacherName}
                  className="w-20 h-20 rounded-2xl object-cover border-2 border-[#00A19A] shadow-xs"
                />
              ) : (
                <div className="w-20 h-20 rounded-2xl bg-[#003B3A] text-white font-bold text-2xl flex items-center justify-center shadow-xs">
                  {profile.initials}
                </div>
              )}
            </div>
            <div className="flex-1 text-center sm:text-left space-y-2">
              <div className="font-semibold text-slate-900">Ảnh chân dung hồ sơ</div>
              <p className="text-[11px] text-slate-500">
                Hỗ trợ PNG, JPG, WebP. Ảnh được tự động căn vuông và đồng bộ toàn hệ thống SSM.
              </p>
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white text-xs font-semibold transition-colors"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{avatarUrl ? "Thay ảnh mới" : "Tải ảnh lên"}</span>
                </button>
                {avatarUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setAvatarUrl(null)
                      setAvatarDirty(true)
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-semibold transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Gỡ ảnh</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Personal & Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Số điện thoại liên hệ</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="VD: 0905 xxx xxx"
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Ngày sinh</label>
              <DateInput
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
          </div>

          {/* Headline */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Tiêu đề nghề nghiệp / Dòng giới thiệu ngắn
            </label>
            <input
              type="text"
              value={headline}
              onChange={(e) => setHeadline(e.target.value)}
              placeholder="VD: Giáo viên Toán THCS • Ứng dụng AI trong dạy học phân hóa"
              className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
            />
          </div>

          {/* Qualification & Specialization */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Trình độ đào tạo</label>
              <input
                type="text"
                value={qualification}
                onChange={(e) => setQualification(e.target.value)}
                placeholder="VD: Thạc sĩ Giáo dục học / Cử nhân Sư phạm"
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Chuyên ngành đào tạo</label>
              <input
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="VD: Sư phạm Toán học / Ngôn ngữ Anh"
                className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
          </div>

          {/* Certificates */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Chứng chỉ chuyên môn, Ngoại ngữ, Tin học / AI
            </label>
            <input
              type="text"
              value={certificates}
              onChange={(e) => setCertificates(e.target.value)}
              placeholder="VD: IELTS 7.5, Microsoft Certified Educator, Google Certified Trainer..."
              className="w-full h-9 px-3 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
            />
          </div>

          {/* Bio & Philosophy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Giới thiệu chuyên môn</label>
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tóm tắt kinh nghiệm giảng dạy, thế mạnh chuyên môn..."
                className="w-full p-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">Triết lý giáo dục</label>
              <textarea
                rows={3}
                value={teachingPhilosophy}
                onChange={(e) => setTeachingPhilosophy(e.target.value)}
                placeholder="Quan điểm giảng dạy và đồng hành cùng học sinh..."
                className="w-full p-2.5 rounded-xl border border-[#E2E8F0] focus:outline-none focus:border-[#00A19A]"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E2E8F0] text-slate-700 font-semibold hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#003B3A] hover:bg-[#005250] text-white font-semibold disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? "Đang lưu..." : "Lưu thay đổi"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
