"use client"

import { formatAwardDetailLine } from "@/lib/rewards/slideBuilder"
import type { HonorSlide } from "@/lib/rewards/types"

interface HonorSlideCanvasProps {
  slide: HonorSlide
  batchName: string
  fullscreen?: boolean
}

export function HonorSlideCanvas({
  slide,
  batchName,
  fullscreen = false,
}: HonorSlideCanvasProps) {
  const isDark =
    slide.kind === "cover" || slide.kind === "category_intro" || slide.kind === "closing"

  return (
    <div
      className={`relative w-full aspect-video overflow-hidden select-none flex flex-col justify-between ${
        fullscreen ? "rounded-none shadow-none" : "rounded-2xl border border-[#E2E8F0] shadow-md"
      } ${
        slide.kind === "category_presenter"
          ? "bg-[#E6F6F5] text-slate-900"
          : isDark
            ? "bg-[#003B3A] text-white"
            : "bg-[#F8FAFC] text-slate-900"
      }`}
    >
      {/* Top ceremonial accent bar */}
      <div
        className={`h-2 w-full shrink-0 ${
          slide.kind === "category_intro"
            ? "bg-[#00A19A]"
            : slide.kind === "category_presenter"
              ? "bg-[#003B3A]"
              : "bg-[#C89B3C]"
        }`}
      />

      {/* COVER SLIDE */}
      {slide.kind === "cover" && (
        <div className="relative flex-1 flex flex-col justify-center px-[7%] py-[4%]">
          <div className="absolute left-0 top-0 bottom-0 w-3 bg-[#00A19A]" />
          <div className="text-[#F6E7C1] text-xs sm:text-sm md:text-base font-bold tracking-[0.2em]">
            HỆ THỐNG GIÁO DỤC SKY-LINE
          </div>
          <div className="text-[#5EEAD4] text-sm sm:text-base md:text-xl font-bold mt-2">
            LỄ VINH DANH & KHEN THƯỞNG HỌC SINH
          </div>
          <h2 className="text-xl sm:text-3xl md:text-5xl font-extrabold text-white leading-tight mt-4">
            {slide.batchName}
          </h2>
          <div className="w-24 h-1.5 bg-[#C89B3C] rounded-full my-5" />
          <div className="bg-[#002625] border border-[#00A19A]/60 rounded-xl px-5 py-4 space-y-1.5 text-xs sm:text-sm md:text-lg max-w-4xl">
            <div>
              <span className="text-[#5EEAD4] font-semibold">Năm học: </span>
              <span>{slide.academicYearName}</span>
            </div>
            <div>
              <span className="text-[#5EEAD4] font-semibold">Thời gian: </span>
              <span>{slide.eventDateLabel}</span>
            </div>
            <div>
              <span className="text-[#5EEAD4] font-semibold">Phạm vi: </span>
              <span>{slide.scopeLabel}</span>
            </div>
          </div>
        </div>
      )}

      {/* CATEGORY INTRO SLIDE */}
      {slide.kind === "category_intro" && (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-[8%] py-[4%]">
          <span className="px-5 py-1.5 rounded-full bg-[#C89B3C] text-[#002625] text-xs sm:text-sm md:text-base font-extrabold tracking-wide">
            HẠNG MỤC {slide.categoryIndex}
          </span>
          <h2 className="text-2xl sm:text-3xl md:text-5xl font-extrabold text-white mt-6 leading-tight max-w-5xl">
            {slide.categoryName}
          </h2>
          <div className="w-20 h-1 bg-[#C89B3C] rounded-full my-6" />
          <div className="text-sm sm:text-lg md:text-2xl text-teal-100 font-medium tabular-nums">
            {slide.studentCount} học sinh tiêu biểu • {slide.awardCount} lượt khen thưởng
          </div>
        </div>
      )}

      {/* INDIVIDUAL HONOR SLIDE */}
      {slide.kind === "individual" && (
        <div className="flex-1 flex flex-col">
          <div className="bg-[#003B3A] border-b-4 border-[#C89B3C] px-[5%] py-3.5 flex items-center justify-between gap-4">
            <div className="text-white font-bold text-sm sm:text-base md:text-xl truncate">
              {slide.categoryName}
            </div>
            <span className="shrink-0 px-3 py-1 rounded-lg bg-[#00A19A] text-white text-[11px] sm:text-xs md:text-sm font-bold tabular-nums">
              {slide.pageTotal > 1
                ? `Lượt ${slide.awardOrder} • Trang ${slide.pageIndex}/${slide.pageTotal}`
                : `Lượt trao #${slide.awardOrder}`}
            </span>
          </div>

          <div className="flex-1 p-[4%] flex items-center justify-center">
            <div className="w-full h-full bg-white rounded-2xl border border-slate-200 border-l-8 border-l-[#00A19A] shadow-xs px-[5%] py-[4%] flex flex-col justify-center">
              <div className="text-[#C89B3C] text-[11px] sm:text-xs md:text-sm font-bold tracking-[0.2em]">
                VINH DANH HỌC SINH
              </div>
              <h3 className="text-xl sm:text-3xl md:text-5xl font-extrabold text-[#003B3A] mt-2 leading-tight">
                {slide.studentName}
              </h3>
              <div className="text-xs sm:text-base md:text-xl font-semibold text-slate-600 mt-2">
                Lớp: {slide.className} • Cơ sở: {slide.campusName}
              </div>
              <div className="h-px bg-slate-200 my-4" />
              <ul className="space-y-2.5 text-xs sm:text-base md:text-2xl font-bold text-slate-900">
                {slide.awards.map((award, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    {slide.awards.length > 1 && (
                      <span className="text-[#00A19A] mt-0.5">•</span>
                    )}
                    <span className="leading-snug">{formatAwardDetailLine(award)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* GROUP HONOR SLIDE */}
      {slide.kind === "group" && (
        <div className="flex-1 flex flex-col">
          <div className="bg-[#003B3A] border-b-4 border-[#C89B3C] px-[5%] py-3 flex items-center justify-between gap-4">
            <div className="text-white font-bold text-sm sm:text-base md:text-xl truncate">
              {slide.categoryName}
            </div>
            <span className="shrink-0 px-3 py-1 rounded-lg bg-[#00A19A] text-white text-[11px] sm:text-xs md:text-sm font-bold tabular-nums">
              {slide.pageTotal > 1
                ? `Trang ${slide.pageIndex}/${slide.pageTotal}`
                : "Nhóm vinh danh"}
            </span>
          </div>

          <div className="flex-1 p-[3.5%] grid grid-cols-1 sm:grid-cols-2 gap-3 content-center">
            {slide.items.map((item, idx) => (
              <div
                key={idx}
                className={`bg-white rounded-xl border border-slate-200 border-l-4 border-l-[#00A19A] p-3.5 shadow-xs flex flex-col justify-center ${
                  slide.items.length === 1 ? "sm:col-span-2 p-6" : ""
                }`}
              >
                <div className="text-sm sm:text-base md:text-xl font-extrabold text-[#003B3A] leading-snug">
                  {item.studentName}
                </div>
                <div className="text-[11px] sm:text-xs md:text-sm font-semibold text-slate-500 mt-0.5">
                  {item.className} • {item.campusName}
                </div>
                <div className="text-xs sm:text-sm md:text-base font-medium text-slate-800 mt-2 leading-snug">
                  {item.awards.map((a) => formatAwardDetailLine(a)).join(" • ")}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CATEGORY PRESENTER SLIDE */}
      {slide.kind === "category_presenter" && (
        <div className="flex-1 flex items-center justify-center p-[6%]">
          <div className="w-full h-full bg-white rounded-2xl border-2 border-[#C89B3C] shadow-xs px-[6%] py-[5%] flex flex-col items-center justify-center text-center">
            <div className="text-[#C89B3C] text-xs sm:text-sm md:text-base font-extrabold tracking-[0.18em]">
              TRAO THƯỞNG & CHỤP ẢNH LƯU NIỆM
            </div>
            <h3 className="text-lg sm:text-2xl md:text-3xl font-bold text-[#003B3A] mt-3">
              {slide.categoryName}
            </h3>
            <div className="text-xl sm:text-3xl md:text-4xl font-extrabold text-[#00A19A] mt-5">
              {slide.presenterName}
            </div>
            {slide.presenterTitle && (
              <div className="text-xs sm:text-sm md:text-lg font-semibold text-slate-600 mt-1.5">
                {slide.presenterTitle}
              </div>
            )}
            <p className="text-xs sm:text-base md:text-xl text-slate-700 mt-5 max-w-3xl leading-relaxed">
              {slide.invitationText}
            </p>
          </div>
        </div>
      )}

      {/* CLOSING SLIDE */}
      {slide.kind === "closing" && (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-[8%] py-[5%]">
          <h2 className="text-2xl sm:text-4xl md:text-5xl font-extrabold text-[#F6E7C1] tracking-wide">
            CHÚC MỪNG CÁC EM HỌC SINH
          </h2>
          <div className="w-28 h-1.5 bg-[#00A19A] rounded-full my-6" />
          <p className="text-sm sm:text-lg md:text-2xl text-white max-w-4xl leading-relaxed font-medium">
            {slide.message}
          </p>
          <div className="text-xs sm:text-sm md:text-base text-[#5EEAD4] font-semibold mt-6">
            {slide.batchName} • {slide.academicYearName} • {slide.scopeLabel}
          </div>
        </div>
      )}

      {/* Footer bar */}
      <div
        className={`px-[4%] py-2 flex items-center justify-between text-[10px] sm:text-xs shrink-0 tabular-nums ${
          isDark ? "text-teal-100/80" : "text-slate-500"
        }`}
      >
        <span className="truncate">HỆ THỐNG GIÁO DỤC SKY-LINE • {batchName}</span>
        <span className={`font-bold shrink-0 ml-4 ${isDark ? "text-[#F6E7C1]" : "text-[#003B3A]"}`}>
          {slide.slideNumber} / {slide.totalSlides}
        </span>
      </div>
    </div>
  )
}
