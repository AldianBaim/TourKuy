"use client";

import { memo } from "react";
import { CalendarDays, ReceiptText, Users } from "lucide-react";
import { motion } from "motion/react";

export type TripTabKey = "rundown" | "patungan" | "peserta";

interface TripTabsProps {
  activeTab: TripTabKey;
  onChange: (tab: TripTabKey) => void;
  counts: {
    rundown: number;
    patungan: number;
    peserta: number;
  };
}

const TAB_ITEMS: Array<{
  key: TripTabKey;
  label: string;
  icon: typeof CalendarDays;
}> = [
  { key: "rundown", label: "Rundown", icon: CalendarDays },
  { key: "patungan", label: "Patungan", icon: ReceiptText },
  { key: "peserta", label: "Peserta", icon: Users },
];

export const TripTabs = memo(function TripTabs({
  activeTab,
  onChange,
  counts,
}: TripTabsProps) {
  const activeIndex = Math.max(
    0,
    TAB_ITEMS.findIndex((item) => item.key === activeTab),
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 flex justify-center px-4 will-change-transform [transform:translate3d(0,0,0)]">
      <nav
        aria-label="Navigasi Utama Trip"
        className="pointer-events-auto relative w-full max-w-[448px] rounded-[1.75rem] border border-white/80 bg-gradient-to-b from-white/75 via-white/60 to-white/50 p-1.5 shadow-[0_14px_36px_-10px_rgba(6,78,59,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] ring-1 ring-slate-900/[0.06] backdrop-blur-2xl backdrop-saturate-150 [backface-visibility:hidden]"
      >
        {/* Subtle top specular glass reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white to-transparent"
        />

        <div className="relative grid grid-cols-3">
          {/* Permanent GPU-accelerated sliding glass pill (never unmounts -> zero blink) */}
          <motion.div
            aria-hidden="true"
            initial={false}
            animate={{ x: `${activeIndex * 100}%` }}
            transition={{
              type: "spring",
              stiffness: 420,
              damping: 34,
              mass: 0.75,
            }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 p-0.5 will-change-transform"
          >
            <div className="h-full w-full rounded-[1.35rem] bg-gradient-to-b from-emerald-500/22 to-teal-500/12 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] ring-1 ring-emerald-500/25" />
          </motion.div>

          {TAB_ITEMS.map(({ key, label, icon: Icon }) => {
            const isActive = activeTab === key;
            const count = counts[key];

            return (
              <button
                key={key}
                type="button"
                onClick={() => onChange(key)}
                aria-current={isActive ? "page" : undefined}
                className={`group relative z-10 flex flex-col items-center justify-center gap-0.5 rounded-[1.35rem] py-2 transition-transform duration-150 active:scale-95 ${
                  isActive
                    ? "text-emerald-800"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span className="relative flex items-center justify-center">
                  <Icon
                    className={`h-5 w-5 transition-transform duration-200 ${
                      isActive
                        ? "scale-105 stroke-[2.4] text-emerald-700"
                        : "stroke-[2]"
                    }`}
                  />

                  {count > 0 && (
                    <span
                      className={`absolute -right-3 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-extrabold leading-none transition-colors duration-200 ${
                        isActive
                          ? "bg-emerald-600 text-white shadow-xs"
                          : "bg-slate-800/15 text-slate-700"
                      }`}
                    >
                      {count > 99 ? "99+" : count}
                    </span>
                  )}
                </span>

                <span
                  className={`text-[11px] leading-tight transition-colors duration-200 ${
                    isActive
                      ? "font-extrabold text-emerald-800"
                      : "font-semibold text-slate-600"
                  }`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
});
