"use client";

import React from "react";

/**
 * Reusable Sky-Line Campus right-side masked banner artwork overlay
 * matching the canonical Sổ điểm & Nhận xét hero banner.
 */
export function SkylineBannerOverlay() {
  return (
    <div
      className="hidden sm:block absolute top-0 right-0 bottom-0 sm:w-[54%] md:w-[48%] z-0 pointer-events-none select-none overflow-hidden"
      style={{
        WebkitMaskImage:
          "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 15%, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.8) 75%, rgba(0,0,0,0.95) 100%)",
        maskImage:
          "linear-gradient(to right, transparent 0%, rgba(0,0,0,0.12) 15%, rgba(0,0,0,0.45) 40%, rgba(0,0,0,0.8) 75%, rgba(0,0,0,0.95) 100%)",
      }}
    >
      <img
        src="/images/skyline-campus-banner.png"
        alt="Sky-Line Campus"
        className="w-full h-full object-cover object-[center_65%] opacity-35 mix-blend-luminosity"
      />
    </div>
  );
}
