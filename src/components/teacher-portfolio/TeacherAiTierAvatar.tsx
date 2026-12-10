"use client"

import { Camera } from "lucide-react"
import type { PortfolioTeacherAiTierBadge } from "@/lib/teacher-portfolio/types"

interface TeacherAiTierAvatarProps {
  avatarUrl: string | null
  teacherName: string
  initials: string
  badge: PortfolioTeacherAiTierBadge | null
  size?: "hero" | "print"
  canEditProfile?: boolean
  onEditAvatar?: () => void
  onBadgeClick?: () => void
}

const TIER_VISUALS: Record<
  "T1" | "T2" | "T3",
  {
    frameGradient: string
    outerGrad: [string, string, string]
    innerGrad: [string, string]
    monoGrad: [string, string]
    accentColor: string
    sparkColor: string
    defaultSubtitle: string
  }
> = {
  T1: {
    frameGradient: "from-[#99F6E4] via-[#00A19A] to-[#003B3A]",
    outerGrad: ["#99F6E4", "#00A19A", "#003B3A"],
    innerGrad: ["#022423", "#004643"],
    monoGrad: ["#FFFFFF", "#CCFBF1"],
    accentColor: "#5EEAD4",
    sparkColor: "#99F6E4",
    defaultSubtitle: "Nhà giáo ứng dụng AI",
  },
  T2: {
    frameGradient: "from-[#5EEAD4] via-[#00A19A] to-[#003B3A]",
    outerGrad: ["#5EEAD4", "#00A19A", "#F59E0B"],
    innerGrad: ["#021F1E", "#003B3A"],
    monoGrad: ["#FFFFFF", "#CCFBF1"],
    accentColor: "#5EEAD4",
    sparkColor: "#FDE68A",
    defaultSubtitle: "Nhà giáo dẫn dắt tác động AI",
  },
  T3: {
    frameGradient: "from-[#FDE68A] via-[#00A19A] to-[#003B3A]",
    outerGrad: ["#FDE68A", "#5EEAD4", "#00736E"],
    innerGrad: ["#021C1B", "#003B3A"],
    monoGrad: ["#FFFFFF", "#FEF3C7"],
    accentColor: "#FDE68A",
    sparkColor: "#FFFFFF",
    defaultSubtitle: "Nhà giáo tiên phong kiến tạo AI",
  },
}

/**
 * Biểu tượng T2 chuẩn hóa hiện đại, phong cách công nghệ & AI (Sky-Line Tech Standard Mark):
 * - Khối lục giác vát cạnh chính xác (microchip / neural core)
 * - Viền chuẩn hóa ánh sáng xanh ngọc Sky-Line kết hợp điểm nhấn vàng hổ phách
 * - Chữ T2 dựng bằng đường nét hình học vector độc bản + điểm nút mạch AI & tia sáng 4 cánh
 */
export function StylizedTierEmblemSvg({
  tier,
  uid,
  className,
}: {
  tier: "T1" | "T2" | "T3"
  uid: string
  className?: string
}) {
  const v = TIER_VISUALS[tier]
  return (
    <svg
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-bezel`} x1="6" y1="4" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={v.outerGrad[0]} />
          <stop offset="55%" stopColor={v.outerGrad[1]} />
          <stop offset="100%" stopColor={v.outerGrad[2]} />
        </linearGradient>
        <linearGradient id={`${uid}-core`} x1="10" y1="8" x2="46" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={v.innerGrad[0]} />
          <stop offset="100%" stopColor={v.innerGrad[1]} />
        </linearGradient>
        <linearGradient id={`${uid}-mono`} x1="12" y1="16" x2="44" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={v.monoGrad[0]} />
          <stop offset="100%" stopColor={v.monoGrad[1]} />
        </linearGradient>
        <linearGradient id={`${uid}-glass`} x1="10" y1="6" x2="36" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer precision chamfered hexagon (Tech Standard Silicon Core) */}
      <path
        d="M25.2 2.8C26.9 1.8 29.1 1.8 30.8 2.8L48.6 13.1C50.3 14.1 51.4 15.9 51.4 17.9V38.1C51.4 40.1 50.3 41.9 48.6 42.9L30.8 53.2C29.1 54.2 26.9 54.2 25.2 53.2L7.4 42.9C5.7 41.9 4.6 40.1 4.6 38.1V17.9C4.6 15.9 5.7 14.1 7.4 13.1L25.2 2.8Z"
        fill={`url(#${uid}-bezel)`}
      />

      {/* Inner dark obsidian-pine core */}
      <path
        d="M26 5.6C27.2 4.9 28.8 4.9 30 5.6L46.1 14.9C47.3 15.6 48.1 16.9 48.1 18.3V37.7C48.1 39.1 47.3 40.4 46.1 41.1L30 50.4C28.8 51.1 27.2 51.1 26 50.4L9.9 41.1C8.7 40.4 7.9 39.1 7.9 37.7V18.3C7.9 16.9 8.7 15.6 9.9 14.9L26 5.6Z"
        fill={`url(#${uid}-core)`}
      />

      {/* Precision inner tech-frame hairline */}
      <path
        d="M26.5 8.1C27.4 7.6 28.6 7.6 29.5 8.1L44 16.5C44.9 17 45.5 18 45.5 19V37C45.5 38 44.9 39 44 39.5L29.5 47.9C28.6 48.4 27.4 48.4 26.5 47.9L12 39.5C11.1 39 10.5 38 10.5 37V19C10.5 18 11.1 17 12 16.5L26.5 8.1Z"
        stroke={v.accentColor}
        strokeOpacity="0.38"
        strokeWidth="0.9"
      />

      {/* Subtle diagonal glass sheen */}
      <path
        d="M26 5.6C27.2 4.9 28.8 4.9 30 5.6L46.1 14.9C47.3 15.6 48.1 16.9 48.1 18.3V22.5L7.9 31.5V18.3C7.9 16.9 8.7 15.6 9.9 14.9L26 5.6Z"
        fill={`url(#${uid}-glass)`}
      />

      {/* Minimal circuit node trace at bottom-left & top-left */}
      <path
        d="M12.5 36.5H16.2L18.4 39.5"
        stroke={v.accentColor}
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.2" cy="36.5" r="1.4" fill={v.accentColor} />

      {/* Precision AI Spark (4-point geometric star) at upper-right */}
      <path
        d="M41.5 11.5L42.5 14.2L45.2 15.2L42.5 16.2L41.5 18.9L40.5 16.2L37.8 15.2L40.5 14.2L41.5 11.5Z"
        fill={v.sparkColor}
      />

      {/* Custom Geometric Vector Monogram: T + 2 */}
      {tier === "T2" ? (
        <g>
          {/* Architectural geometric 'T' with chamfered right wing */}
          <path
            d="M13.5 19.5H28.8L27.2 23.1H23.1V37.2H18.9V23.1H13.5V19.5Z"
            fill={`url(#${uid}-mono)`}
          />
          {/* Modern tech-cut geometric '2' */}
          <path
            d="M29.4 24.4C29.6 21.2 32.1 19.2 35.8 19.2C39.6 19.2 42.1 21.2 42.1 24.3C42.1 26.6 40.9 28.2 38.2 30.2L34.3 33.1H42.3V37.2H28.8V33.9L35.4 28.8C37.2 27.4 38 26.2 38 24.7C38 23.4 37.1 22.6 35.6 22.6C34.1 22.6 33.2 23.4 33.1 24.9L29.4 24.4Z"
            fill={`url(#${uid}-mono)`}
          />
          {/* Gold-amber precision underline accent bar */}
          <rect x="28.8" y="39.4" width="13.5" height="2" rx="1" fill={v.sparkColor} />
        </g>
      ) : (
        <text
          x="28"
          y="34"
          textAnchor="middle"
          fill={`url(#${uid}-mono)`}
          fontFamily="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
          fontWeight="800"
          fontSize="19"
          letterSpacing="-0.5"
        >
          {tier}
        </text>
      )}
    </svg>
  )
}

export function TeacherAiTierAvatar({
  avatarUrl,
  teacherName,
  initials,
  badge,
  size = "hero",
  canEditProfile = false,
  onEditAvatar,
  onBadgeClick,
}: TeacherAiTierAvatarProps) {
  const isPrint = size === "print"
  const visuals = badge ? TIER_VISUALS[badge.tier] : null
  const uid = `skl-tier-${size}-${badge?.tier || "none"}`

  const boxSizeClass = isPrint
    ? "w-16 h-16 rounded-xl"
    : "w-20 h-20 sm:w-24 sm:h-24 rounded-2xl"

  const innerAvatar = avatarUrl ? (
    <img
      src={avatarUrl}
      alt={teacherName}
      className={`${boxSizeClass} object-cover ${
        badge
          ? isPrint
            ? "border-2 border-white bg-white"
            : "border-[3px] border-white bg-white"
          : isPrint
            ? "border-2 border-[#003B3A]"
            : "border-4 border-white shadow-md bg-white"
      }`}
    />
  ) : (
    <div
      className={`${boxSizeClass} bg-[#003B3A] text-white font-bold ${
        isPrint ? "text-xl" : "text-2xl sm:text-3xl"
      } flex items-center justify-center ${
        badge
          ? isPrint
            ? "border-2 border-white"
            : "border-[3px] border-white"
          : isPrint
            ? ""
            : "border-4 border-white shadow-md"
      }`}
    >
      {initials}
    </div>
  )

  return (
    <div className="relative shrink-0 group/avatar">
      {badge && visuals ? (
        <div
          className={`p-[2.5px] ${
            isPrint ? "rounded-[14px]" : "rounded-[19px]"
          } bg-gradient-to-br ${visuals.frameGradient} ${
            isPrint ? "" : "shadow-[0_8px_22px_-6px_rgba(0,59,58,0.45)]"
          }`}
        >
          {innerAvatar}
        </div>
      ) : (
        innerAvatar
      )}

      {/* Stylized T2 Crest Medallion (Top-Right corner, clear of bottom-right camera button) */}
      {badge && (
        <div
          className={`absolute ${
            isPrint ? "-top-2 -right-2" : "-top-3 -right-3"
          } z-10 group/crest`}
        >
          {isPrint ? (
            <StylizedTierEmblemSvg
              tier={badge.tier}
              uid={uid}
              className="w-7 h-7 drop-shadow-xs"
            />
          ) : (
            <button
              type="button"
              onClick={onBadgeClick}
              title={badge.title}
              aria-label={`Huy hiệu ${badge.title}`}
              className="relative block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5EEAD4] rounded-full transition-transform duration-200 hover:scale-105 cursor-pointer"
            >
              <StylizedTierEmblemSvg
                tier={badge.tier}
                uid={uid}
                className="w-10 h-10 sm:w-11 sm:h-11 drop-shadow-[0_4px_12px_rgba(0,38,37,0.45)]"
              />
              {/* Hover Tooltip (floats cleanly to the right over the hero banner, never clipped) */}
              <div className="pointer-events-none opacity-0 group-hover/crest:opacity-100 transition-opacity duration-150 absolute left-full ml-2 top-1/2 -translate-y-1/2 w-max max-w-[240px] px-3 py-2 rounded-xl bg-[#021F1E] text-white border border-[#5EEAD4]/40 shadow-lg text-left z-20">
                <div className="text-[11px] font-bold text-[#5EEAD4] leading-snug">
                  {badge.title}
                </div>
                {(badge.issuingAuthority || badge.recordedDate) && (
                  <div className="text-[10px] text-teal-100/90 mt-0.5 leading-snug">
                    {[badge.issuingAuthority, badge.recordedDate].filter(Boolean).join(" • ")}
                  </div>
                )}
              </div>
            </button>
          )}
        </div>
      )}

      {/* Camera button (Bottom-Right corner) */}
      {!isPrint && canEditProfile && onEditAvatar && (
        <button
          type="button"
          onClick={onEditAvatar}
          title="Cập nhật ảnh chân dung"
          className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-xl bg-[#00A19A] hover:bg-[#00736E] text-white border-2 border-white shadow-sm flex items-center justify-center transition-colors z-10"
        >
          <Camera className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}
