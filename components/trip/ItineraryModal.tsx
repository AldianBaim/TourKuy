"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  X,
  Clock,
  MapPin,
  FileText,
  CalendarDays,
  Loader2,
  Wallet,
  Tag,
  AlertCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import type {
  Itinerary,
  ItineraryCategory,
  ItineraryStatus,
} from "@/types/database";
import {
  formatDayDate,
  formatNumberInput,
  normalizeExternalUrl,
  parseNumberInput,
} from "@/lib/utils";
import { ITINERARY_CATEGORIES, ITINERARY_STATUSES } from "@/lib/itineraryMeta";
import { Portal } from "@/components/ui/Portal";

interface ItineraryModalProps {
  tripId: string;
  startDate: string;
  totalDays: number;
  defaultDay: number;
  existingItineraries: Itinerary[];
  editingItem: Itinerary | null;
  onClose: () => void;
  onSaved: (item: Itinerary, isEdit: boolean) => void;
  onError: (message: string) => void;
}

function addMinutesToTime(timeStr: string, minutesToAdd: number): string | null {
  const parts = timeStr.split(":").map(Number);
  if (parts.length < 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
    return null;
  }
  const total = Math.min(23 * 60 + 59, parts[0] * 60 + parts[1] + minutesToAdd);
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function ItineraryModal({
  tripId,
  startDate,
  totalDays,
  defaultDay,
  existingItineraries,
  editingItem,
  onClose,
  onSaved,
  onError,
}: ItineraryModalProps) {
  const maxDayOption = Math.max(
    totalDays,
    editingItem?.day_number ?? 1,
    defaultDay,
  );

  const [dayNumber, setDayNumber] = useState<number>(
    editingItem?.day_number ?? defaultDay,
  );
  const [time, setTime] = useState<string>(editingItem?.time ?? "");
  const [title, setTitle] = useState<string>(editingItem?.title ?? "");
  const [category, setCategory] = useState<ItineraryCategory>(
    editingItem?.category ?? "activity",
  );
  const [status, setStatus] = useState<ItineraryStatus>(
    editingItem?.status ?? "confirmed",
  );
  const [estimatedCostInput, setEstimatedCostInput] = useState<string>(
    editingItem?.estimated_cost && editingItem.estimated_cost > 0
      ? formatNumberInput(String(Math.round(editingItem.estimated_cost)))
      : "",
  );
  const [mapsUrl, setMapsUrl] = useState<string>(editingItem?.maps_url ?? "");
  const [notes, setNotes] = useState<string>(editingItem?.notes ?? "");
  const [saving, setSaving] = useState(false);

  const daySchedule = useMemo(() => {
    return existingItineraries
      .filter(
        (item) =>
          item.day_number === dayNumber && item.id !== editingItem?.id,
      )
      .sort((a, b) => (a.time || "99:99").localeCompare(b.time || "99:99"));
  }, [existingItineraries, dayNumber, editingItem?.id]);

  const lastTimedItem = useMemo(() => {
    const timed = daySchedule.filter((item) => Boolean(item.time));
    return timed.length > 0 ? timed[timed.length - 1] : null;
  }, [daySchedule]);

  const conflictingItem = useMemo(() => {
    const normalized = time.trim();
    if (!normalized) return null;
    return daySchedule.find((item) => item.time === normalized) ?? null;
  }, [daySchedule, time]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (!cleanedTitle) return;

    setSaving(true);

    const parsedCost = parseNumberInput(estimatedCostInput);
    const payload = {
      day_number: Math.max(1, dayNumber),
      time: time.trim() || null,
      title: cleanedTitle,
      category,
      status,
      estimated_cost: parsedCost > 0 ? parsedCost : null,
      maps_url: mapsUrl.trim() ? normalizeExternalUrl(mapsUrl) : null,
      notes: notes.trim() || null,
    };

    try {
      if (editingItem) {
        const { data, error } = await supabase
          .from("itineraries")
          .update(payload)
          .eq("id", editingItem.id)
          .select("*")
          .single();

        if (error || !data) {
          throw new Error(error?.message || "Gagal memperbarui jadwal.");
        }
        onSaved(data, true);
      } else {
        const { data, error } = await supabase
          .from("itineraries")
          .insert({
            trip_id: tripId,
            ...payload,
            is_completed: false,
          })
          .select("*")
          .single();

        if (error || !data) {
          throw new Error(error?.message || "Gagal menambahkan jadwal.");
        }
        onSaved(data, false);
      }
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      setSaving(false);
    }
  };

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="itinerary-modal-title"
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        onClick={onClose}
      >
      <div
        className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              id="itinerary-modal-title"
              className="text-base font-bold text-slate-900"
            >
              {editingItem ? "Edit Kegiatan" : "Tambah Jadwal Rundown"}
            </h2>
            <p className="text-xs text-slate-500">
              Langsung tersinkron ke semua peserta trip.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* Kategori */}
          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Tag className="h-3.5 w-3.5 text-emerald-600" />
              Kategori
            </span>
            <div className="grid grid-cols-5 gap-1.5">
              {ITINERARY_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = category === cat.value;
                return (
                  <button
                    key={cat.value}
                    type="button"
                    onClick={() => setCategory(cat.value)}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1 py-2 text-[11px] font-semibold transition ${
                      isSelected
                        ? cat.activeClass
                        : "border-slate-200 bg-slate-50/70 text-slate-500 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Hari & Jam */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="itin-day"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <CalendarDays className="h-3.5 w-3.5 text-emerald-600" />
                Hari
              </label>
              <select
                id="itin-day"
                value={dayNumber}
                onChange={(e) => setDayNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              >
                {Array.from({ length: maxDayOption + 1 }, (_, i) => i + 1).map(
                  (day) => (
                    <option key={day} value={day}>
                      Hari {day} ({formatDayDate(startDate, day)})
                    </option>
                  ),
                )}
              </select>
            </div>

            <div>
              <label
                htmlFor="itin-time"
                className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <Clock className="h-3.5 w-3.5 text-teal-600" />
                Jam (Opsional)
              </label>
              <input
                id="itin-time"
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          </div>

          {/* Referensi Jadwal Hari yang Dipilih */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/80 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700">
                Jadwal di Hari {dayNumber} ({daySchedule.length})
              </span>
              {lastTimedItem?.time && (
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-slate-400">
                    Dari {lastTimedItem.time}:
                  </span>
                  {[
                    { label: "+30m", mins: 30 },
                    { label: "+1j", mins: 60 },
                    { label: "+2j", mins: 120 },
                  ].map((opt) => {
                    const suggested = addMinutesToTime(
                      lastTimedItem.time!,
                      opt.mins,
                    );
                    if (!suggested) return null;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setTime(suggested)}
                        title={`Isi jam ${suggested}`}
                        className="rounded-md bg-emerald-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-800 transition hover:bg-emerald-200"
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {daySchedule.length === 0 ? (
              <p className="mt-1 text-[11px] text-slate-400">
                Belum ada kegiatan lain di Hari {dayNumber}.
              </p>
            ) : (
              <ul className="mt-2 max-h-24 space-y-1 overflow-y-auto pr-1">
                {daySchedule.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-2 text-[11px]"
                  >
                    <span className="w-11 shrink-0 rounded bg-white px-1.5 py-0.5 text-center font-mono font-bold text-teal-700 ring-1 ring-slate-200/80">
                      {item.time || "--:--"}
                    </span>
                    <span className="truncate font-medium text-slate-600">
                      {item.title}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {conflictingItem && (
              <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200/80">
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span className="truncate">
                  Jam {time} sama dengan &ldquo;{conflictingItem.title}&rdquo;
                </span>
              </div>
            )}
          </div>

          {/* Nama Kegiatan */}
          <div>
            <label
              htmlFor="itin-title"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Nama Kegiatan
            </label>
            <input
              id="itin-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Check-in Villa & Coffee Break"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>

          {/* Status Kegiatan: Fix / Opsional / Backup */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">
              Status Rencana
            </span>
            <div className="grid grid-cols-3 gap-2">
              {ITINERARY_STATUSES.map((st) => {
                const isSelected = status === st.value;
                return (
                  <button
                    key={st.value}
                    type="button"
                    onClick={() => setStatus(st.value)}
                    className={`rounded-xl border px-2.5 py-2 text-center transition ${
                      isSelected
                        ? st.activeClass
                        : "border-slate-200 bg-slate-50/70 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    <p className="text-xs font-bold">{st.label}</p>
                    <p className="text-[10px] opacity-75">{st.description}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Estimasi Biaya */}
          <div>
            <label
              htmlFor="itin-cost"
              className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700"
            >
              <span className="flex items-center gap-1.5">
                <Wallet className="h-3.5 w-3.5 text-teal-600" />
                Estimasi Biaya Total
              </span>
              <span className="font-normal text-slate-400">Opsional</span>
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                Rp
              </span>
              <input
                id="itin-cost"
                type="text"
                inputMode="numeric"
                value={estimatedCostInput}
                onChange={(e) =>
                  setEstimatedCostInput(formatNumberInput(e.target.value))
                }
                placeholder="0 (mis. tiket masuk / makan bareng)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3.5 font-mono text-sm font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          </div>

          {/* URL Google Maps */}
          <div>
            <label
              htmlFor="itin-maps"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-600" />
              Link Google Maps (Opsional)
            </label>
            <input
              id="itin-maps"
              type="text"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.app.goo.gl/..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>

          {/* Catatan */}
          <div>
            <label
              htmlFor="itin-notes"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <FileText className="h-3.5 w-3.5 text-slate-500" />
              Catatan (Opsional)
            </label>
            <textarea
              id="itin-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Mis. Kumpul di lobi 15 menit sebelumnya, bawa jaket"
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving || !title.trim()}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingItem ? "Simpan Perubahan" : "Tambah Jadwal"}
            </button>
          </div>
        </form>
      </div>
      </div>
    </Portal>
  );
}
