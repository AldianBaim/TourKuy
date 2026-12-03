"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Radio,
  Users,
} from "lucide-react";
import type { Trip } from "@/types/database";
import {
  formatTripDateRange,
  getTripDurationDays,
  normalizeExternalUrl,
} from "@/lib/utils";

interface TripHeaderProps {
  trip: Trip;
  participantCount: number;
  realtimeStatus: "connecting" | "live" | "offline";
  onCopySuccess: (message: string) => void;
}

export function TripHeader({
  trip,
  participantCount,
  realtimeStatus,
  onCopySuccess,
}: TripHeaderProps) {
  const [copied, setCopied] = useState(false);

  const durationDays = getTripDurationDays(trip.start_date, trip.end_date);
  const durationLabel =
    durationDays > 1
      ? `${durationDays} Hari ${durationDays - 1} Malam`
      : "1 Hari";

  const handleCopyInvite = async () => {
    const shareUrl = `${window.location.origin}/trip/${trip.share_code}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      onCopySuccess("Link undangan berhasil disalin! Kirim ke grup rombongan.");
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback for restricted clipboard contexts
      const textarea = document.createElement("textarea");
      textarea.value = shareUrl;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      onCopySuccess("Link undangan berhasil disalin!");
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <header className="relative overflow-hidden rounded-b-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-teal-700 px-4 pb-5 pt-4 text-white shadow-lg shadow-emerald-950/10">
      {/* Decorative soft glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/10 blur-2xl"
      />

      {/* Top Row: Back + Share Code + Live Sync Indicator */}
      <div className="relative flex items-center justify-between gap-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/25"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          TourKuy
        </Link>

        <div className="flex items-center gap-2">
          <span className="rounded-full bg-black/15 px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-emerald-50 ring-1 ring-white/15">
            #{trip.share_code}
          </span>

          <span
            title={
              realtimeStatus === "live"
                ? "Sinkronisasi real-time aktif"
                : realtimeStatus === "connecting"
                  ? "Menghubungkan real-time..."
                  : "Mode offline"
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium text-emerald-50 ring-1 ring-white/15"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                realtimeStatus === "live"
                  ? "animate-pulse bg-emerald-300"
                  : realtimeStatus === "connecting"
                    ? "bg-amber-300"
                    : "bg-slate-300"
              }`}
            />
            <Radio className="h-3 w-3" />
            {realtimeStatus === "live"
              ? "Live"
              : realtimeStatus === "connecting"
                ? "Sync..."
                : "Offline"}
          </span>
        </div>
      </div>

      {/* Trip Title & Metadata */}
      <div className="relative mt-4">
        <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-white">
          {trip.title}
        </h1>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs font-medium text-emerald-50/95">
          <span className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
            {trip.destination}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
            {formatTripDateRange(trip.start_date, trip.end_date)} ({durationLabel})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 shrink-0 text-emerald-200" />
            {participantCount} peserta
          </span>
        </div>
      </div>

      {/* Action Buttons: Copy Invite Link + Optional Google Maps */}
      <div
        className={`relative mt-4 grid gap-2 ${
          trip.maps_url ? "grid-cols-1 sm:grid-cols-[1fr_auto]" : "grid-cols-1"
        }`}
      >
        <button
          type="button"
          onClick={handleCopyInvite}
          className={`flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold shadow-sm transition active:scale-[0.99] ${
            copied
              ? "bg-emerald-950 text-emerald-100 ring-1 ring-emerald-400/40"
              : "bg-white text-emerald-700 hover:bg-emerald-50"
          }`}
        >
          {copied ? (
            <>
              <Check className="h-4 w-4 text-emerald-400" />
              Link Undangan Tersalin!
            </>
          ) : (
            <>
              <Copy className="h-4 w-4" />
              Salin Link Undangan
            </>
          )}
        </button>

        {trip.maps_url && (
          <a
            href={normalizeExternalUrl(trip.maps_url)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-white/15 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/25 backdrop-blur-sm transition hover:bg-white/25 active:scale-[0.99]"
          >
            <MapPin className="h-4 w-4 text-emerald-200" />
            Buka Maps
            <ExternalLink className="h-3.5 w-3.5 text-emerald-200" />
          </a>
        )}
      </div>
    </header>
  );
}
