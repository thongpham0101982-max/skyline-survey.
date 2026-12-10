"use client";

import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { Calendar as CalendarIcon, ChevronDown } from "lucide-react";

export function AcademicYearSelector() {
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [years, setYears] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const pickActiveYear = (list: any[]) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    return (
      list.find((y) => y?.status === "ACTIVE" || y?.isActive === true) ||
      list.find((y) => y?.isOff === false || !y?.isOff) ||
      list[0]
    );
  };

  useEffect(() => {
    setMounted(true);

    const resolveAndPersistYear = (list: any[]) => {
      try {
        const stored = localStorage.getItem("selectedAcademicYear");
        if (stored && list.some((y) => y.id === stored)) {
          setSelectedYear(stored);
          return;
        }
        const active = pickActiveYear(list);
        if (active?.id) {
          setSelectedYear(active.id);
          localStorage.setItem("selectedAcademicYear", active.id);
          document.cookie = "selectedAcademicYear=" + active.id + "; path=/; max-age=31536000; SameSite=Lax";
          window.dispatchEvent(new Event("academicYearChanged"));
        }
      } catch (e) {}
    };

    let hasFreshCache = false;
    try {
      const cached = sessionStorage.getItem("sqms_academic_years_cache");
      const cachedTs = Number(sessionStorage.getItem("sqms_academic_years_cache_ts") || 0);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setYears(parsed);
          setLoading(false);
          resolveAndPersistYear(parsed);
          if (Date.now() - cachedTs < 10 * 60 * 1000) {
            hasFreshCache = true;
          }
        }
      }
    } catch (e) {}

    const fetchYears = async () => {
      if (hasFreshCache) return;
      try {
        const res = await fetch("/api/academic-years").catch(() => null);
        if (res && res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setYears(data);
            try {
              sessionStorage.setItem("sqms_academic_years_cache", JSON.stringify(data));
              sessionStorage.setItem("sqms_academic_years_cache_ts", String(Date.now()));
            } catch (e) {}
            resolveAndPersistYear(data);
          }
        }
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchYears();

    const syncFromExternal = () => {
      try {
        const stored = localStorage.getItem("selectedAcademicYear");
        if (stored) setSelectedYear(stored);
      } catch (e) {}
    };
    window.addEventListener("academicYearChanged", syncFromExternal);
    return () => window.removeEventListener("academicYearChanged", syncFromExternal);
  }, []);

  const handleSelect = (id: string) => {
    setSelectedYear(id || null);
    setIsOpen(false);
    if (id) {
      localStorage.setItem("selectedAcademicYear", id);
      document.cookie = "selectedAcademicYear=" + id + "; path=/; max-age=31536000; SameSite=Lax";
    } else {
      localStorage.removeItem("selectedAcademicYear");
      document.cookie = "selectedAcademicYear=; path=/; max-age=0; SameSite=Lax";
    }
    window.dispatchEvent(new Event("academicYearChanged"));
    window.location.reload();
  };

  const isPortal = pathname ? (
    pathname.startsWith("/admin") ||
    pathname.startsWith("/teacher") ||
    pathname.startsWith("/parent") ||
    pathname.startsWith("/hocsinh")
  ) : false;

  if (!mounted || !isPortal || loading || years.length === 0) return null;

  const activeDefault = pickActiveYear(years);
  const current = (selectedYear ? years.find(y => y.id === selectedYear) : null) || activeDefault;

  return (
    <div className="relative">
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors border border-slate-200 cursor-pointer"
      >
        <CalendarIcon className="w-4 h-4 text-[#00736E]" />
        <span className="text-xs font-semibold text-[#003B3A] tabular-nums">{current ? current.name : "Năm học"}</span>
        <ChevronDown className="w-3 h-3 text-slate-500 transition-transform" />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-200/80 py-1 z-50 animate-in fade-in slide-in-from-top-2">
            {years.map(y => {
              const isSelected = current?.id === y.id;
              const isCurrentActive = y.status === "ACTIVE" || y.isActive === true || (!y.isOff && y.id === activeDefault?.id);
              return (
                <button
                  key={y.id}
                  onClick={() => handleSelect(y.id)}
                  className={`w-full text-left px-3.5 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer tabular-nums ${
                    isSelected
                      ? "bg-[#F0FDFA] text-[#003B3A] font-bold"
                      : "text-slate-700 hover:bg-slate-50 font-medium"
                  }`}
                >
                  <span>{y.name}</span>
                  {isCurrentActive && (
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Hiện hành
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
