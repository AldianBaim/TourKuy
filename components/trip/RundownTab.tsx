"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CalendarPlus,
  Check,
  Clock,
  Copy,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Expense, Itinerary, Participant, Trip } from "@/types/database";
import {
  formatDayDate,
  formatRupiah,
  formatTripDateRange,
  getTripDurationDays,
  normalizeExternalUrl,
  parseLocalDate,
} from "@/lib/utils";
import { getCategoryMeta, getStatusMeta } from "@/lib/itineraryMeta";
import { ItineraryModal } from "@/components/trip/ItineraryModal";
import { ExpenseModal } from "@/components/trip/ExpenseModal";

interface RundownTabProps {
  trip: Trip;
  participants: Participant[];
  itineraries: Itinerary[];
  onLocalUpsert: (item: Itinerary) => void;
  onLocalDelete: (id: string) => void;
  onExpenseUpsert: (expense: Expense) => void;
  onNotify: (text: string, variant?: "success" | "error") => void;
}

interface HighlightInfo {
  item: Itinerary;
  mode: "live" | "next";
  label: string;
}

function getItemDateTime(
  startDate: string,
  dayNumber: number,
  time: string | null,
): Date | null {
  if (!time) return null;
  const parts = time.split(":").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return null;
  }
  const date = parseLocalDate(startDate);
  date.setDate(date.getDate() + Math.max(0, dayNumber - 1));
  date.setHours(parts[0], parts[1], 0, 0);
  return date;
}

function getTripDayForDate(startDate: string, now: Date): number {
  const start = parseLocalDate(startDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round(
    (today.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
  );
  return diffDays + 1;
}

function formatRelativeCountdown(targetMs: number, nowMs: number): string {
  const diffMins = Math.round((targetMs - nowMs) / 60_000);
  if (diffMins <= 1) return "Sebentar lagi";
  if (diffMins < 60) return `${diffMins} menit lagi`;
  const hours = Math.floor(diffMins / 60);
  const mins = diffMins % 60;
  if (hours < 24) {
    return mins > 0 ? `${hours} jam ${mins} mnt lagi` : `${hours} jam lagi`;
  }
  const days = Math.floor(hours / 24);
  return `${days} hari lagi`;
}

export function RundownTab({
  trip,
  participants,
  itineraries,
  onLocalUpsert,
  onLocalDelete,
  onExpenseUpsert,
  onNotify,
}: RundownTabProps) {
  const [selectedDay, setSelectedDay] = useState<number | "all">("all");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Itinerary | null>(null);
  const [defaultDay, setDefaultDay] = useState<number>(1);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Quick "Catat ke Patungan" modal state
  const [expensePrefill, setExpensePrefill] = useState<{
    title: string;
    amount: number | null;
  } | null>(null);

  // Client-side clock for live/next activity highlight (SSR-safe)
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      setNow(new Date());
    });
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 30_000);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(timer);
    };
  }, []);

  const durationDays = getTripDurationDays(trip.start_date, trip.end_date);
  const todayTripDay = useMemo(
    () => (now ? getTripDayForDate(trip.start_date, now) : null),
    [now, trip.start_date],
  );

  const groupedDays = useMemo(() => {
    const map = new Map<number, Itinerary[]>();
    const maxDay = Math.max(
      durationDays,
      ...itineraries.map((item) => item.day_number),
    );

    for (let day = 1; day <= maxDay; day++) {
      map.set(day, []);
    }

    for (const item of itineraries) {
      const list = map.get(item.day_number) ?? [];
      list.push(item);
      map.set(item.day_number, list);
    }

    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [durationDays, itineraries]);

  const visibleDays = useMemo(() => {
    if (selectedDay === "all") return groupedDays;
    return groupedDays.filter(([day]) => day === selectedDay);
  }, [groupedDays, selectedDay]);

  const completedCount = itineraries.filter((i) => i.is_completed).length;
  const totalEstimatedCost = useMemo(
    () =>
      itineraries.reduce((sum, item) => {
        if (item.status === "backup") return sum;
        return sum + (item.estimated_cost ?? 0);
      }, 0),
    [itineraries],
  );

  // Compute "Sedang Berlangsung" or "Berikutnya" highlight
  const highlight: HighlightInfo | null = useMemo(() => {
    if (!now || itineraries.length === 0) return null;

    const nowMs = now.getTime();
    const candidates = itineraries
      .filter((item) => !item.is_completed && item.status !== "backup")
      .map((item) => ({
        item,
        dt: getItemDateTime(trip.start_date, item.day_number, item.time),
      }))
      .filter(
        (entry): entry is { item: Itinerary; dt: Date } => entry.dt !== null,
      )
      .sort((a, b) => a.dt.getTime() - b.dt.getTime());

    if (candidates.length === 0) {
      // Fallback: first uncompleted non-backup item without time
      const untimed = itineraries.find(
        (i) => !i.is_completed && i.status !== "backup",
      );
      if (!untimed) return null;
      return {
        item: untimed,
        mode: "next",
        label: `Hari ${untimed.day_number} · ${formatDayDate(trip.start_date, untimed.day_number)}`,
      };
    }

    // Check if an activity is currently ongoing (started within last 90 mins and before next item)
    for (let i = 0; i < candidates.length; i++) {
      const curr = candidates[i];
      const currMs = curr.dt.getTime();
      const nextSameDay = candidates[i + 1];
      const nextStartMs =
        nextSameDay && nextSameDay.item.day_number === curr.item.day_number
          ? nextSameDay.dt.getTime()
          : currMs + 90 * 60_000;
      const effectiveEndMs = Math.min(currMs + 90 * 60_000, nextStartMs);

      if (nowMs >= currMs && nowMs < effectiveEndMs) {
        return {
          item: curr.item,
          mode: "live",
          label: `Sedang berlangsung · Mulai ${curr.item.time}`,
        };
      }
    }

    // Otherwise find the nearest upcoming activity
    const upcoming = candidates.find((c) => c.dt.getTime() > nowMs);
    if (upcoming) {
      return {
        item: upcoming.item,
        mode: "next",
        label: `${formatRelativeCountdown(upcoming.dt.getTime(), nowMs)} · Hari ${upcoming.item.day_number} (${upcoming.item.time})`,
      };
    }

    // If all timed items are already in the past, point to the first uncompleted item
    const fallback = candidates[0];
    return {
      item: fallback.item,
      mode: "next",
      label: `Belum dicentang · Hari ${fallback.item.day_number} (${fallback.item.time})`,
    };
  }, [itineraries, now, trip.start_date]);

  const openAddModal = (day?: number) => {
    setEditingItem(null);
    setDefaultDay(day ?? (selectedDay === "all" ? 1 : selectedDay));
    setModalOpen(true);
  };

  const openEditModal = (item: Itinerary) => {
    setEditingItem(item);
    setDefaultDay(item.day_number);
    setModalOpen(true);
  };

  const handleToggleCompleted = async (item: Itinerary) => {
    const nextState = !item.is_completed;
    onLocalUpsert({ ...item, is_completed: nextState });

    const { error } = await supabase
      .from("itineraries")
      .update({ is_completed: nextState })
      .eq("id", item.id);

    if (error) {
      onLocalUpsert(item);
      onNotify(`Gagal mengubah status: ${error.message}`, "error");
    }
  };

  const handleDelete = async (item: Itinerary) => {
    setBusyId(item.id);
    const { error } = await supabase
      .from("itineraries")
      .delete()
      .eq("id", item.id);

    setBusyId(null);

    if (error) {
      onNotify(`Gagal menghapus jadwal: ${error.message}`, "error");
      return;
    }

    onLocalDelete(item.id);
    onNotify("Kegiatan dihapus dari rundown.");
  };

  const handleCopyWhatsApp = async () => {
    const daysToExport = visibleDays.filter(([, items]) => items.length > 0);
    if (daysToExport.length === 0) {
      onNotify("Belum ada jadwal untuk disalin.", "error");
      return;
    }

    const lines: string[] = [
      `*Rundown Trip — ${trip.title}*`,
      `📍 ${trip.destination} | 📅 ${formatTripDateRange(trip.start_date, trip.end_date)}`,
    ];

    if (trip.maps_url) {
      lines.push(`🗺️ Lokasi Utama: ${normalizeExternalUrl(trip.maps_url)}`);
    }

    if (totalEstimatedCost > 0) {
      lines.push(`💰 Estimasi Total Rundown: ${formatRupiah(totalEstimatedCost)}`);
    }

    for (const [dayNum, items] of daysToExport) {
      lines.push("");
      lines.push(
        `*Hari ${dayNum} (${formatDayDate(trip.start_date, dayNum)})*`,
      );

      for (const item of items) {
        const cat = getCategoryMeta(item.category);
        const st = getStatusMeta(item.status);
        const timeText = item.time ? `${item.time} ` : "";
        const statusTag = item.status !== "confirmed" ? ` [${st.label}]` : "";
        const costTag =
          item.estimated_cost && item.estimated_cost > 0
            ? ` (Est. ${formatRupiah(item.estimated_cost)})`
            : "";
        const doneMark = item.is_completed ? " ✅" : "";

        lines.push(
          `• ${timeText}${cat.emoji} ${item.title}${statusTag}${costTag}${doneMark}`,
        );

        if (item.notes) {
          lines.push(`  ↳ ${item.notes}`);
        }
        if (item.maps_url) {
          lines.push(`  📍 ${normalizeExternalUrl(item.maps_url)}`);
        }
      }
    }

    lines.push("");
    lines.push(`🔗 Link TourKuy: ${window.location.origin}/trip/${trip.share_code}`);

    const text = lines.join("\n");

    try {
      await navigator.clipboard.writeText(text);
      onNotify(
        selectedDay === "all"
          ? "Seluruh rundown format WhatsApp berhasil disalin!"
          : `Rundown Hari ${selectedDay} format WhatsApp berhasil disalin!`,
      );
    } catch {
      onNotify("Gagal menyalin rundown.", "error");
    }
  };

  return (
    <section className="space-y-4">
      {/* Top Overview & Actions Card */}
      <div className="rounded-3xl bg-white p-4 shadow-xs ring-1 ring-slate-200/80">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Jadwal Rundown
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {itineraries.length === 0
                ? "Susun timeline kegiatan rombongan di sini"
                : `${completedCount}/${itineraries.length} kegiatan selesai`}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {itineraries.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopyWhatsApp()}
                title="Salin rundown dalam format WhatsApp"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-100 active:scale-[0.98]"
              >
                <Copy className="h-3.5 w-3.5 text-emerald-600" />
                Salin WA
              </button>
            )}
            <button
              type="button"
              onClick={() => openAddModal()}
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-500 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              Jadwal
            </button>
          </div>
        </div>

        {/* Progress Bar & Estimated Budget Strip */}
        {(itineraries.length > 0 || totalEstimatedCost > 0) && (
          <div className="mt-3 space-y-2.5">
            {itineraries.length > 0 && (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 transition-all duration-300"
                  style={{
                    width: `${(completedCount / itineraries.length) * 100}%`,
                  }}
                />
              </div>
            )}

            {totalEstimatedCost > 0 && (
              <div className="flex items-center justify-between rounded-2xl bg-emerald-50/70 px-3.5 py-2 text-xs ring-1 ring-emerald-200/60">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                  <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                  Est. Budget Rundown
                </span>
                <div className="text-right">
                  <span className="font-mono font-extrabold text-emerald-900">
                    {formatRupiah(totalEstimatedCost)}
                  </span>
                  {participants.length > 1 && (
                    <span className="ml-1.5 text-[11px] font-medium text-emerald-700">
                      (~{formatRupiah(totalEstimatedCost / participants.length)}/org)
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live / Next Activity Spotlight */}
      {highlight && (
        <div
          className={`relative overflow-hidden rounded-3xl p-4 shadow-xs ring-1 ${
            highlight.mode === "live"
              ? "bg-gradient-to-br from-emerald-600 to-teal-700 text-white ring-emerald-500/40"
              : "bg-gradient-to-br from-teal-50 via-emerald-50/80 to-white text-slate-900 ring-emerald-200/80"
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${
                    highlight.mode === "live"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {highlight.mode === "live" ? (
                    <span className="h-1.5 w-1.5 animate-ping rounded-full bg-emerald-200" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  {highlight.mode === "live"
                    ? "Sedang Berlangsung"
                    : "Berikutnya"}
                </span>
                <span
                  className={`truncate text-[11px] font-semibold ${
                    highlight.mode === "live"
                      ? "text-emerald-100"
                      : "text-emerald-700"
                  }`}
                >
                  {highlight.label}
                </span>
              </div>

              <p
                className={`mt-2 text-sm font-extrabold leading-snug ${
                  highlight.mode === "live" ? "text-white" : "text-slate-900"
                }`}
              >
                {getCategoryMeta(highlight.item.category).emoji}{" "}
                {highlight.item.title}
              </p>

              {highlight.item.notes && (
                <p
                  className={`mt-0.5 line-clamp-1 text-xs ${
                    highlight.mode === "live"
                      ? "text-emerald-50/90"
                      : "text-slate-500"
                  }`}
                >
                  {highlight.item.notes}
                </p>
              )}
            </div>

            {highlight.item.maps_url && (
              <a
                href={normalizeExternalUrl(highlight.item.maps_url)}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex shrink-0 items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold transition ${
                  highlight.mode === "live"
                    ? "bg-white text-emerald-700 hover:bg-emerald-50"
                    : "bg-emerald-600 text-white hover:bg-emerald-500"
                }`}
              >
                <MapPin className="h-3.5 w-3.5" />
                Maps
              </a>
            )}
          </div>
        </div>
      )}

      {/* Day Filter Pills */}
      {groupedDays.length > 1 && (
        <div
          role="tablist"
          aria-label="Filter hari rundown"
          data-no-tab-swipe="true"
          className="no-scrollbar flex gap-2 overflow-x-auto pb-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedDay === "all"}
            onClick={() => setSelectedDay("all")}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              selectedDay === "all"
                ? "bg-slate-900 text-white shadow-xs"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
            }`}
          >
            Semua
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                selectedDay === "all"
                  ? "bg-white/20 text-white"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {itineraries.length}
            </span>
          </button>

          {groupedDays.map(([dayNumber, items]) => {
            const isSelected = selectedDay === dayNumber;
            const isToday = todayTripDay === dayNumber;
            return (
              <button
                key={dayNumber}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedDay(dayNumber)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  isSelected
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100"
                }`}
              >
                {isToday && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isSelected ? "bg-emerald-200" : "bg-emerald-500"
                    }`}
                  />
                )}
                Hari {dayNumber}
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    isSelected
                      ? "bg-white/20 text-white"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {items.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Visual Timeline Grouped by Day */}
      <div className="space-y-4">
        {visibleDays.map(([dayNumber, items]) => {
          const dayDone = items.filter((i) => i.is_completed).length;
          const isToday = todayTripDay === dayNumber;
          const dayCost = items.reduce(
            (sum, item) =>
              item.status === "backup" ? sum : sum + (item.estimated_cost ?? 0),
            0,
          );

          return (
            <div
              key={dayNumber}
              className="overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80"
            >
              {/* Day Header */}
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/75 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-7 shrink-0 items-center rounded-lg bg-emerald-600 px-2.5 text-xs font-extrabold text-white">
                    Hari {dayNumber}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-slate-800">
                        {formatDayDate(trip.start_date, dayNumber)}
                      </p>
                      {isToday && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          Hari Ini
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                      {items.length > 0 && (
                        <span>
                          {dayDone}/{items.length} selesai
                        </span>
                      )}
                      {dayCost > 0 && (
                        <span className="font-mono font-semibold text-teal-700">
                          · Est. {formatRupiah(dayCost)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openAddModal(dayNumber)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </div>

              {/* Day Timeline Body */}
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-8 text-center">
                  <CalendarPlus className="mb-2 h-6 w-6 text-slate-300" />
                  <p className="text-xs font-medium text-slate-400">
                    Belum ada kegiatan untuk Hari {dayNumber}.
                  </p>
                  <button
                    type="button"
                    onClick={() => openAddModal(dayNumber)}
                    className="mt-2.5 text-xs font-semibold text-emerald-600 hover:text-emerald-700"
                  >
                    + Tambah kegiatan pertama
                  </button>
                </div>
              ) : (
                <div className="px-4 py-4">
                  <ol className="relative space-y-3">
                    {items.map((item, idx) => {
                      const cat = getCategoryMeta(item.category);
                      const statusMeta = getStatusMeta(item.status);
                      const CatIcon = cat.icon;
                      const isLast = idx === items.length - 1;
                      const isHighlighted = highlight?.item.id === item.id;
                      const isLive = isHighlighted && highlight?.mode === "live";

                      return (
                        <li
                          key={item.id}
                          className="relative flex items-stretch gap-3"
                        >
                          {/* Timeline Rail + Category Node */}
                          <div className="relative flex flex-col items-center">
                            {!isLast && (
                              <span
                                aria-hidden="true"
                                className={`absolute bottom-[-14px] top-8 w-0.5 ${
                                  item.is_completed
                                    ? "bg-emerald-200"
                                    : "bg-slate-200"
                                }`}
                              />
                            )}

                            <button
                              type="button"
                              onClick={() => void handleToggleCompleted(item)}
                              title={
                                item.is_completed
                                  ? "Tandai belum selesai"
                                  : "Tandai selesai"
                              }
                              aria-label={
                                item.is_completed
                                  ? `Tandai ${item.title} belum selesai`
                                  : `Tandai ${item.title} selesai`
                              }
                              className={`relative z-10 mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 transition active:scale-95 ${
                                item.is_completed
                                  ? "border-emerald-600 bg-emerald-600 text-white"
                                  : isLive
                                    ? "border-emerald-500 bg-emerald-600 text-white ring-4 ring-emerald-200"
                                    : cat.nodeClass
                              }`}
                            >
                              {item.is_completed ? (
                                <Check className="h-4 w-4 stroke-[3]" />
                              ) : (
                                <CatIcon className="h-4 w-4" />
                              )}
                            </button>
                          </div>

                          {/* Activity Card */}
                          <div
                            className={`min-w-0 flex-1 rounded-2xl border p-3 transition ${
                              item.is_completed
                                ? "border-slate-100 bg-slate-50/70"
                                : isLive
                                  ? "border-emerald-400 bg-emerald-50/40 shadow-xs ring-1 ring-emerald-200"
                                  : isHighlighted
                                    ? "border-teal-300 bg-teal-50/25"
                                    : "border-slate-200/80 bg-white"
                            }`}
                          >
                            {/* Top Meta Row */}
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.time && (
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                                      item.is_completed
                                        ? "bg-slate-100 text-slate-400"
                                        : isLive
                                          ? "bg-emerald-600 text-white"
                                          : "bg-slate-900 text-white"
                                    }`}
                                  >
                                    <Clock className="h-3 w-3" />
                                    {item.time}
                                  </span>
                                )}

                                <span
                                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${
                                    item.is_completed
                                      ? "bg-slate-100 text-slate-400 ring-slate-200"
                                      : statusMeta.badgeClass
                                  }`}
                                >
                                  {statusMeta.label}
                                </span>

                                <span
                                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                    item.is_completed
                                      ? "bg-slate-100 text-slate-400"
                                      : cat.pillClass
                                  }`}
                                >
                                  {cat.label}
                                </span>

                                {isHighlighted && !item.is_completed && (
                                  <span
                                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                                      isLive
                                        ? "bg-emerald-600 text-white"
                                        : "bg-teal-600 text-white"
                                    }`}
                                  >
                                    {isLive ? "Live" : "Next"}
                                  </span>
                                )}
                              </div>

                              {/* Edit & Delete */}
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => openEditModal(item)}
                                  aria-label={`Edit ${item.title}`}
                                  className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={() => void handleDelete(item)}
                                  aria-label={`Hapus ${item.title}`}
                                  className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Title & Notes */}
                            <p
                              onClick={() => void handleToggleCompleted(item)}
                              className={`mt-1.5 cursor-pointer text-sm font-bold leading-snug ${
                                item.is_completed
                                  ? "text-slate-400 line-through"
                                  : "text-slate-900"
                              }`}
                            >
                              {item.title}
                            </p>

                            {item.notes && (
                              <p
                                className={`mt-1 text-xs leading-relaxed ${
                                  item.is_completed
                                    ? "text-slate-400"
                                    : "text-slate-500"
                                }`}
                              >
                                {item.notes}
                              </p>
                            )}

                            {/* Action Chips Row: Estimate + Maps + Quick Split Bill */}
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {item.estimated_cost &&
                                item.estimated_cost > 0 && (
                                  <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-mono text-[11px] font-bold text-slate-700">
                                    <Wallet className="h-3 w-3 text-teal-600" />
                                    Est. {formatRupiah(item.estimated_cost)}
                                  </span>
                                )}

                              {item.maps_url && (
                                <a
                                  href={normalizeExternalUrl(item.maps_url)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200/70 transition hover:bg-emerald-100"
                                >
                                  <MapPin className="h-3 w-3" />
                                  Maps
                                  <ExternalLink className="h-2.5 w-2.5" />
                                </a>
                              )}

                              {participants.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpensePrefill({
                                      title: item.title,
                                      amount: item.estimated_cost,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200/80 bg-white px-2.5 py-1 text-[11px] font-bold text-teal-700 transition hover:bg-teal-50"
                                >
                                  <ReceiptText className="h-3 w-3" />
                                  Catat Patungan
                                </button>
                              )}
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add / Edit Itinerary Modal */}
      {modalOpen && (
        <ItineraryModal
          tripId={trip.id}
          startDate={trip.start_date}
          totalDays={durationDays}
          defaultDay={defaultDay}
          existingItineraries={itineraries}
          editingItem={editingItem}
          onClose={() => setModalOpen(false)}
          onSaved={(saved, isEdit) => {
            onLocalUpsert(saved);
            onNotify(
              isEdit
                ? "Jadwal kegiatan berhasil diperbarui."
                : "Jadwal kegiatan ditambahkan ke rundown!",
            );
          }}
          onError={(msg) => onNotify(msg, "error")}
        />
      )}

      {/* Quick Record to Split Bill Modal */}
      {expensePrefill && (
        <ExpenseModal
          tripId={trip.id}
          participants={participants}
          editingExpense={null}
          prefill={expensePrefill}
          onClose={() => setExpensePrefill(null)}
          onSaved={(saved) => {
            onExpenseUpsert(saved);
            onNotify(`"${saved.title}" berhasil dicatat ke tab Patungan!`);
          }}
          onError={(msg) => onNotify(msg, "error")}
        />
      )}
    </section>
  );
}
