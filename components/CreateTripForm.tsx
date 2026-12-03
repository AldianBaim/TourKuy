"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  MapPin,
  Link2,
  Calendar,
  Users,
  Plus,
  X,
  ArrowRight,
  Loader2,
  AlertTriangle,
  Sparkles,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import {
  generateShareCode,
  getAvatarColor,
  getInitials,
  normalizeExternalUrl,
} from "@/lib/utils";

function getDefaultDates() {
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() + 1);
  const end = new Date(start);
  end.setDate(start.getDate() + 2);

  const fmt = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  return { start: fmt(start), end: fmt(end) };
}

export function CreateTripForm() {
  const router = useRouter();

  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const defaults = getDefaultDates();
      setStartDate((prev) => prev || defaults.start);
      setEndDate((prev) => prev || defaults.end);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const [participantInput, setParticipantInput] = useState("");
  const [participants, setParticipants] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addParticipant = () => {
    const cleaned = participantInput.trim();
    if (!cleaned) return;

    // Support comma-separated quick entry (e.g., "Budi, Sari, Andi")
    const entries = cleaned
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const existingLower = new Set(participants.map((p) => p.toLowerCase()));
    const toAdd: string[] = [];

    for (const entry of entries) {
      if (!existingLower.has(entry.toLowerCase())) {
        existingLower.add(entry.toLowerCase());
        toAdd.push(entry);
      }
    }

    if (toAdd.length > 0) {
      setParticipants((prev) => [...prev, ...toAdd]);
      setError(null);
    }
    setParticipantInput("");
  };

  const removeParticipant = (index: number) => {
    setParticipants((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleStartDateChange = (value: string) => {
    setStartDate(value);
    if (endDate && value > endDate) {
      setEndDate(value);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim();
    const trimmedDest = destination.trim();

    // Auto-include text still sitting in participant input box
    const finalParticipants = [...participants];
    if (participantInput.trim()) {
      const extras = participantInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const existingLower = new Set(finalParticipants.map((p) => p.toLowerCase()));
      for (const extra of extras) {
        if (!existingLower.has(extra.toLowerCase())) {
          existingLower.add(extra.toLowerCase());
          finalParticipants.push(extra);
        }
      }
    }

    if (!trimmedTitle) {
      setError("Nama trip wajib diisi.");
      return;
    }
    if (!trimmedDest) {
      setError("Destinasi wajib diisi.");
      return;
    }
    if (!startDate || !endDate) {
      setError("Tanggal mulai dan selesai wajib diisi.");
      return;
    }
    if (endDate < startDate) {
      setError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai.");
      return;
    }
    if (finalParticipants.length === 0) {
      setError("Tambahkan minimal 1 peserta untuk memulai trip.");
      return;
    }
    if (!isSupabaseConfigured) {
      setError(
        "Supabase belum dikonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY di .env.local.",
      );
      return;
    }

    setSubmitting(true);

    try {
      // Retry up to 5 times in the rare event of a 6-char share_code collision
      let createdTripId: string | null = null;
      let shareCode = "";

      for (let attempt = 0; attempt < 5; attempt++) {
        const candidateCode = generateShareCode(6);
        const normalizedMapsUrl = mapsUrl.trim()
          ? normalizeExternalUrl(mapsUrl)
          : null;

        const { data: tripData, error: tripError } = await supabase
          .from("trips")
          .insert({
            share_code: candidateCode,
            title: trimmedTitle,
            destination: trimmedDest,
            ...(normalizedMapsUrl ? { maps_url: normalizedMapsUrl } : {}),
            start_date: startDate,
            end_date: endDate,
          })
          .select("id, share_code")
          .single();

        if (!tripError && tripData) {
          createdTripId = tripData.id;
          shareCode = tripData.share_code;
          break;
        }

        // Postgres unique violation code is 23505
        if (tripError?.code === "23505") {
          continue;
        }

        throw new Error(tripError?.message || "Gagal menyimpan data trip.");
      }

      if (!createdTripId || !shareCode) {
        throw new Error("Gagal membuat kode undangan unik. Silakan coba lagi.");
      }

      const participantRows = finalParticipants.map((name) => ({
        trip_id: createdTripId,
        name,
        allocation_note: null,
      }));

      const { error: participantsError } = await supabase
        .from("participants")
        .insert(participantRows);

      if (participantsError) {
        throw new Error(
          `Trip dibuat, tetapi gagal menyimpan peserta: ${participantsError.message}`,
        );
      }

      router.push(`/trip/${shareCode}`);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Terjadi kesalahan saat membuat trip.";
      setError(message);
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-3xl bg-white p-5 shadow-xl shadow-emerald-950/5 ring-1 ring-slate-200/80 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            Buat Trip Baru
          </h2>
          <p className="text-xs text-slate-500">
            Isi detail singkat, langsung dapat Magic Link untuk rombongan.
          </p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
          <Sparkles className="h-5 w-5" />
        </div>
      </div>

      {!isSupabaseConfigured && (
        <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="leading-relaxed">
            <p className="font-semibold">Konfigurasi Supabase belum terdeteksi</p>
            <p className="mt-0.5 text-amber-800/90">
              Salin <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.example</code> ke{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code> dan jalankan{" "}
              <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">supabase/schema.sql</code> di SQL Editor Supabase.
            </p>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {/* Nama Trip */}
        <div>
          <label
            htmlFor="trip-title"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Nama Trip
          </label>
          <input
            id="trip-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Staycation Villa Lembang"
            required
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
          />
        </div>

        {/* Destinasi */}
        <div>
          <label
            htmlFor="trip-destination"
            className="mb-1.5 block text-xs font-semibold text-slate-700"
          >
            Destinasi
          </label>
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-600" />
            <input
              id="trip-destination"
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Contoh: Bandung, Jawa Barat"
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
        </div>

        {/* Link Google Maps (Opsional) */}
        <div>
          <label
            htmlFor="trip-maps-url"
            className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700"
          >
            <span>Link Google Maps</span>
            <span className="font-normal text-slate-400">Opsional</span>
          </label>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600" />
            <input
              id="trip-maps-url"
              type="text"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.app.goo.gl/... (lokasi villa / titik kumpul)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
        </div>

        {/* Tanggal Mulai & Selesai */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="start-date"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Calendar className="h-3.5 w-3.5 text-emerald-600" />
              Mulai
            </label>
            <input
              id="start-date"
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
          <div>
            <label
              htmlFor="end-date"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Calendar className="h-3.5 w-3.5 text-teal-600" />
              Selesai
            </label>
            <input
              id="end-date"
              type="date"
              min={startDate}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm text-slate-900 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>
        </div>

        {/* Daftar Peserta */}
        <div>
          <label
            htmlFor="participant-input"
            className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700"
          >
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-emerald-600" />
              Daftar Peserta
            </span>
            <span className="font-normal text-slate-400">
              {participants.length} orang ditambahkan
            </span>
          </label>
          <div className="flex gap-2">
            <input
              id="participant-input"
              type="text"
              value={participantInput}
              onChange={(e) => setParticipantInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addParticipant();
                }
              }}
              placeholder="Ketik nama (pisahkan koma untuk banyak)"
              className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
            <button
              type="button"
              onClick={addParticipant}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-emerald-50 px-3.5 py-2.5 text-sm font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100 active:scale-[0.98]"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>

          {participants.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {participants.map((name, idx) => (
                <span
                  key={`${name}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 py-1 pl-1.5 pr-2.5 text-xs font-medium text-slate-700"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${getAvatarColor(name)}`}
                  >
                    {getInitials(name)}
                  </span>
                  <span>{name}</span>
                  <button
                    type="button"
                    onClick={() => removeParticipant(idx)}
                    aria-label={`Hapus ${name}`}
                    className="ml-0.5 rounded-full p-0.5 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-400">
              Tip: Kamu bisa ketik <span className="font-medium text-slate-500">Budi, Rani, Dimas</span> lalu klik Tambah.
            </p>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition hover:from-emerald-500 hover:to-teal-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Membuat Trip & Magic Link...
            </>
          ) : (
            <>
              Buat Trip & Dapatkan Link
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
