"use client"
// @ts-nocheck

import React, { useEffect, useState } from 'react'
import {
  User, Lock, GraduationCap, Users,
  Eye, EyeOff, AlertCircle, ArrowRight, CheckCircle2,
  ChevronDown, ChevronUp, Sparkles, Microscope, Clock, Medal,
  BrainCircuit, Target, Lightbulb, BookOpen, Heart, ClipboardList,
  BarChart3, Trophy, Compass, ShieldCheck, TrendingUp, AlertTriangle, FileText
} from 'lucide-react'
import { LOGIN_TRANSLATIONS, LoginLang } from './translations'

// ─── SVG Artwork Components ──────────────────────────────────────────────────
export function SchoolLineArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 600 400" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
      {/* Clock tower & main building facade */}
      <path d="M260 380V160L300 110L340 160V380" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="300" cy="190" r="22" stroke="currentColor" strokeWidth="1.5" />
      <path d="M300 178V190H308" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M285 240H315V290H285V240Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M300 110V70" stroke="currentColor" strokeWidth="1.5" />
      <path d="M300 70L324 82H300" fill="currentColor" opacity="0.6" />
      
      {/* Left wing */}
      <path d="M120 380V210H260" stroke="currentColor" strokeWidth="1.5" />
      <path d="M145 235H180V275H145V235Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M198 235H233V275H198V235Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M145 300H180V340H145V300Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M198 300H233V340H198V300Z" stroke="currentColor" strokeWidth="1.2" />

      {/* Right wing */}
      <path d="M340 210H480V380" stroke="currentColor" strokeWidth="1.5" />
      <path d="M367 235H402V275H367V235Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M420 235H455V275H420V235Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M367 300H402V340H367V300Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M420 300H455V340H420V300Z" stroke="currentColor" strokeWidth="1.2" />

      {/* Ground baseline */}
      <path d="M40 380H560" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />

      {/* Trees & greenery */}
      <path d="M70 380V310" stroke="currentColor" strokeWidth="1.5" />
      <path d="M70 310C50 310 40 270 70 250C70 230 100 230 100 250C120 270 110 310 70 310Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M530 380V310" stroke="currentColor" strokeWidth="1.5" />
      <path d="M530 310C510 310 500 270 530 250C530 230 560 230 560 250C580 270 570 310 530 310Z" stroke="currentColor" strokeWidth="1.2" />

      {/* Sky-Line checkmark swoosh backdrop watermark overlaying the building (Image 2 style) */}
      <path d="M140 180C260 70 420 80 540 20C480 90 340 190 140 180Z" fill="currentColor" opacity="0.18" />
      <path d="M320 100C410 40 500 20 560 0C520 50 430 130 330 140Z" fill="currentColor" opacity="0.12" />
    </svg>
  )
}

export function SkyLineSwooshBg() {
  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-0 select-none">
      {/* Top right large dark radial gradient glow (Image 2 style) */}
      <div className="absolute top-[-20%] right-[-20%] w-[80%] h-[80%] rounded-full bg-radial from-[#00D2C4]/20 via-[#004F4D]/10 to-transparent blur-3xl pointer-events-none" />

      {/* Bottom fluid swoosh wave curve (Image 2 style) */}
      <svg className="absolute -bottom-12 -left-12 w-[135%] h-[48%] text-[#48BFE3]" viewBox="0 0 1000 350" fill="none">
        <path d="M-50 280 Q 220 80, 580 220 T 1150 160 L 1150 400 L -50 400 Z" fill="url(#image2-swoosh-grad)" />
        <defs>
          <linearGradient id="image2-swoosh-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#00E5D5" stopOpacity="0.45" />
            <stop offset="40%" stopColor="#48BFE3" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#003B3A" stopOpacity="0.05" />
          </linearGradient>
        </defs>
      </svg>

      {/* Secondary swoosh layer */}
      <svg className="absolute -bottom-8 -left-8 w-[120%] h-[38%]" viewBox="0 0 1000 300" fill="none">
        <path d="M-50 290 Q 320 110, 680 240 T 1150 190 L 1150 350 L -50 350 Z" fill="url(#image2-swoosh-grad2)" />
        <defs>
          <linearGradient id="image2-swoosh-grad2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#48BFE3" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#10B981" stopOpacity="0.05" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  )
}

// ─── RoleSelector (Pill Segmented Switcher, Image 2 style) ────────────────────
interface RoleSelectorProps {
  role: string
  setRole: (role: string) => void
  setError: (error: string) => void
  lang?: LoginLang
}

export function RoleSelector({ role, setRole, setError, lang = "vi" }: RoleSelectorProps) {
  const t = LOGIN_TRANSLATIONS[lang] || LOGIN_TRANSLATIONS.vi;
  const roles = [
    { id: 'STAFF', label: t.roles.STAFF, icon: User },
    { id: 'PARENT', label: t.roles.PARENT, icon: Users },
    { id: 'STUDENT', label: t.roles.STUDENT, icon: GraduationCap }
  ]

  return (
    <div className="select-none">
      <div
        role="group"
        aria-label={lang === "en" ? "Select account role" : "Chọn vai trò đăng nhập"}
        className="grid grid-cols-3 gap-1.5 bg-[#F1F5F9] p-1.5 rounded-2xl border border-slate-200/70"
      >
        {roles.map((r) => {
          const Icon = r.icon
          const isActive = role === r.id
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={isActive}
              onClick={() => { setRole(r.id); setError('') }}
              className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-extrabold transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] ${
                isActive
                  ? 'bg-[#003B3A] text-white shadow-md shadow-[#003B3A]/25 scale-[1.02]'
                  : 'bg-transparent text-[#475569] hover:text-[#003B3A] hover:bg-slate-200/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 pointer-events-none ${isActive ? 'text-[#5EEAD4]' : 'text-[#475569]'}`} aria-hidden="true" />
              <span className="pointer-events-none truncate font-bold">{r.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ─── LoginAlert ───────────────────────────────────────────────────────────────
interface LoginAlertProps { message: string }
export function LoginAlert({ message }: LoginAlertProps) {
  return (
    <div role="alert" aria-live="assertive" className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200/90 rounded-2xl text-[#DC2626] animate-in fade-in zoom-in-95 duration-200 shadow-sm">
      <AlertCircle className="w-4.5 h-4.5 shrink-0 mt-0.5 pointer-events-none text-[#DC2626]" aria-hidden="true" />
      <p className="text-xs font-bold leading-relaxed">{message}</p>
    </div>
  )
}

// ─── PageFooter (Image 2 style with side dividers) ───────────────────────────
export function PageFooter({ lang = "vi" }: { lang?: LoginLang }) {
  const t = LOGIN_TRANSLATIONS[lang] || LOGIN_TRANSLATIONS.vi;
  return (
    <footer className="w-full flex items-center justify-center gap-3 select-none text-[11px] font-bold text-slate-400">
      <div className="h-[1px] flex-1 bg-slate-200/80" />
      <span className="tracking-wide text-slate-400 font-bold whitespace-nowrap">{t.footerVersion}</span>
      <div className="h-[1px] flex-1 bg-slate-200/80" />
    </footer>
  )
}

// ─── FeatureDrawer (Optional expandable modules drawer for Mobile/Tablet) ───
export function FeatureDrawer({ lang = "vi" }: { lang?: LoginLang }) {
  const [expanded, setExpanded] = useState(false)
  const t = LOGIN_TRANSLATIONS[lang] || LOGIN_TRANSLATIONS.vi;
  const icons = [ShieldCheck, FileText, Target, Clock, Heart, Medal, Microscope, BookOpen, Lightbulb, GraduationCap, BarChart3, BrainCircuit];
  const modules = t.featureDrawer.modules.map((m, idx) => ({
    ...m,
    icon: icons[idx] || Microscope
  }));

  return (
    <div className="w-full mt-6 select-none">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between bg-white/10 border border-white/15 backdrop-blur-md px-4 py-3 rounded-2xl text-xs font-bold text-teal-100 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4] transition-all cursor-pointer"
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#00D2C4]" />
          <span>{t.featureDrawer.button}</span>
        </div>
        {expanded ? <ChevronUp className="w-4 h-4 text-[#00D2C4]" /> : <ChevronDown className="w-4 h-4 text-[#00D2C4]" />}
      </button>

      <div className={`transition-all duration-300 overflow-hidden ${expanded ? 'max-h-[2000px] opacity-100 mt-3' : 'max-h-0 opacity-0'}`}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-black/20 p-4 rounded-2xl border border-white/10 backdrop-blur-md">
          {modules.map((m) => {
            const MIcon = m.icon
            return (
              <div key={m.index} className="bg-white/5 border border-white/10 rounded-xl p-3">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[10px] font-extrabold text-[#00D2C4]">{m.index}</span>
                  <MIcon className="w-3.5 h-3.5 text-[#00D2C4]" />
                </div>
                <h4 className="text-xs font-bold text-white">{m.title}</h4>
                <p className="text-[10px] text-teal-100/60 mt-1 leading-relaxed">{m.description}</p>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ─── LoginForm ────────────────────────────────────────────────────────────────
interface LoginFormProps {
  role: string
  setRole: (role: string) => void
  identifier: string
  setIdentifier: (val: string) => void
  password: string
  setPassword: (val: string) => void
  rememberMe: boolean
  setRememberMe: (val: boolean) => void
  error: string
  setError: (val: string) => void
  loading: boolean
  onSubmit: (e: React.FormEvent) => void
  onForgotPassword: () => void
  lang?: LoginLang
}

export function LoginForm({
  role, setRole, identifier, setIdentifier,
  password, setPassword, rememberMe, setRememberMe,
  error, setError, loading, onSubmit, onForgotPassword,
  lang = "vi"
}: LoginFormProps) {
  const [showPassword, setShowPassword] = useState(false)
  const t = LOGIN_TRANSLATIONS[lang] || LOGIN_TRANSLATIONS.vi;

  const inputBase = "w-full h-[48px] rounded-2xl border bg-white text-sm font-semibold text-[#003B3A] placeholder-[#64748B] outline-none transition-all duration-200 hover:border-[#00A19A]/60 focus:border-[#008B85] focus:ring-4 focus:ring-[#00A19A]/20 shadow-sm"

  const accountPlaceholder = t.accountPlaceholders[role as keyof typeof t.accountPlaceholders] || t.accountPlaceholders.STAFF;

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">

      {/* Role Switcher */}
      <RoleSelector role={role} setRole={setRole} setError={setError} lang={lang} />

      {/* Alert Container */}
      {error && <LoginAlert message={error} />}

      {/* Account */}
      <div className="relative flex items-center">
        <label htmlFor="identifier" className="sr-only">
          {accountPlaceholder}
        </label>
        <span className="absolute left-4 z-10 flex items-center justify-center pointer-events-none">
          <User className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </span>
        <input
          id="identifier"
          type="text"
          required
          value={identifier}
          onChange={e => setIdentifier(e.target.value)}
          placeholder={accountPlaceholder}
          autoComplete="username"
          className={`${inputBase} !pl-11 pr-4 border-slate-200/90`}
        />
      </div>

      {/* Password */}
      <div className="flex flex-col gap-1">
        <div className="relative flex items-center">
          <label htmlFor="password" className="sr-only">
            {t.passwordPlaceholder}
          </label>
          <span className="absolute left-4 z-10 flex items-center justify-center pointer-events-none">
            <Lock className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </span>
          <input
            id="password"
            type={showPassword ? 'text' : 'password'}
            required={role !== 'STUDENT'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={t.passwordPlaceholder}
            autoComplete="current-password"
            className={`${inputBase} !pl-11 !pr-11 border-slate-200/90`}
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            aria-pressed={showPassword}
            className="absolute right-2.5 z-10 flex items-center justify-center min-w-[28px] min-h-[28px] rounded-lg text-slate-500 hover:text-[#00736E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] cursor-pointer"
            aria-label={showPassword ? t.hidePassword : t.showPassword}
          >
            {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
          </button>
        </div>
        {role === 'STUDENT' && (
          <p className="text-[11px] text-[#00736E] font-bold ml-1 italic mt-0.5">{t.defaultStudentPasswordNote}</p>
        )}
      </div>

      {/* Remember me & Forgot Password */}
      <div className="flex items-center justify-between select-none pt-0.5">
        <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 font-bold">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={e => setRememberMe(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-[#00736E] focus:ring-[#00A19A]/30 cursor-pointer accent-[#00736E]"
          />
          <span>{t.rememberMe}</span>
        </label>
        <button
          type="button"
          onClick={onForgotPassword}
          className="text-xs font-extrabold text-[#00736E] hover:text-[#003B3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] rounded px-1 cursor-pointer transition-colors"
        >
          {t.forgotPassword}
        </button>
      </div>

      {/* Submit Button (Sky-Line Deep Pine WCAG AAA) */}
      <button
        type="submit"
        disabled={loading}
        className="w-full h-[50px] mt-1 bg-[#003B3A] hover:bg-[#005854] active:scale-[0.99] text-white rounded-2xl text-sm font-extrabold shadow-lg shadow-[#003B3A]/25 hover:shadow-xl hover:shadow-[#003B3A]/35 flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-60 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#00A19A]/40 cursor-pointer"
      >
        {loading ? (
          <>
            <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin pointer-events-none" />
            <span>{t.submittingBtn}</span>
          </>
        ) : (
          <>
            <span className="text-base font-black tracking-wide">{t.submitBtn}</span>
            <ArrowRight className="w-5 h-5 pointer-events-none stroke-[2.5]" />
          </>
        )}
      </button>

    </form>
  )
}

// ─── ForgotPasswordModal ──────────────────────────────────────────────────────
interface ForgotPasswordModalProps {
  isOpen: boolean
  onClose: () => void
  lang?: LoginLang
}

export function ForgotPasswordModal({ isOpen, onClose, lang = "vi" }: ForgotPasswordModalProps) {
  const t = LOGIN_TRANSLATIONS[lang] || LOGIN_TRANSLATIONS.vi;
  const [identifier, setIdentifier] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen, onClose])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!identifier.trim()) {
      setError(t.forgotModal.emptyIdentifier)
      return
    }

    setLoading(true)
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.trim() })
      })

      const data = await res.json()
      if (!res.ok) {
        setError(data.error || t.forgotModal.errorFailed)
        setLoading(false)
        return
      }

      setSuccess(data.message)
      setLoading(false)
    } catch {
      setError(t.forgotModal.errorServer)
      setLoading(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001D1C]/80 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-password-title"
    >
      <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-2xl max-w-md w-full border border-slate-100 relative animate-in zoom-in-95 duration-200">
        <button
          type="button"
          onClick={onClose}
          aria-label={lang === "en" ? "Close dialog" : "Đóng hộp thoại"}
          className="absolute top-4 right-4 text-slate-500 hover:text-slate-700 font-black text-lg p-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] cursor-pointer"
        >
          ✕
        </button>

        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#003B3A] text-[#00D2C4] flex items-center justify-center mx-auto mb-3 shadow-md">
            <Lock className="w-6 h-6" aria-hidden="true" />
          </div>
          <h3 id="forgot-password-title" className="text-xl font-black text-[#003B3A]">{t.forgotModal.title}</h3>
          <p className="text-xs text-slate-600 font-semibold mt-1">
            {t.forgotModal.subtitle}
          </p>
        </div>

        {error && (
          <div role="alert" aria-live="assertive" className="mb-4 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-xs font-bold text-red-600 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {success ? (
          <div role="status" aria-live="polite" className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-bold text-emerald-800 text-center space-y-3">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" aria-hidden="true" />
            <p>{success}</p>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 bg-[#003B3A] text-white font-extrabold rounded-xl hover:bg-[#005854] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] transition-all cursor-pointer"
            >
              {t.forgotModal.understood}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative flex items-center">
              <label htmlFor="forgot-identifier" className="sr-only">
                {t.forgotModal.placeholder}
              </label>
              <span className="absolute left-4 z-10 flex items-center justify-center pointer-events-none">
                <User className="w-4 h-4 text-slate-400" aria-hidden="true" />
              </span>
              <input
                id="forgot-identifier"
                type="text"
                required
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                placeholder={t.forgotModal.placeholder}
                className="w-full h-[48px] rounded-2xl border border-slate-200 bg-white !pl-11 pr-4 text-sm font-semibold text-[#003B3A] placeholder-[#64748B] outline-none focus:border-[#008B85] focus:ring-4 focus:ring-[#00A19A]/20 shadow-sm"
              />
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 h-[48px] border border-slate-200 text-slate-700 rounded-2xl font-extrabold text-xs hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] transition-all cursor-pointer"
              >
                {t.forgotModal.cancel}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 h-[48px] bg-[#003B3A] hover:bg-[#005854] text-white rounded-2xl font-extrabold text-xs shadow-md flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00A19A] transition-all disabled:opacity-60 cursor-pointer"
              >
                {loading ? t.forgotModal.sending : t.forgotModal.submit}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
