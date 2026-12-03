/**
 * Format angka menjadi format mata uang Rupiah Indonesia (contoh: Rp 150.000)
 */
export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const prefix = safe < 0 ? "-Rp " : "Rp ";
  const formatted = new Intl.NumberFormat("id-ID").format(Math.abs(safe));
  return `${prefix}${formatted}`;
}

/**
 * Generate 6-character uppercase alphanumeric share code
 * Excludes ambiguous characters (0, O, I, 1, L) for easy sharing via chat.
 */
export function generateShareCode(length = 6): string {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let result = "";

  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint32Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      result += alphabet[bytes[i] % alphabet.length];
    }
    return result;
  }

  for (let i = 0; i < length; i++) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

/**
 * Parse YYYY-MM-DD safely as a local calendar date (avoids timezone off-by-one shifts).
 */
export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

/**
 * Format rentang tanggal trip dalam bahasa Indonesia yang ringkas.
 * Contoh: "12–14 Des 2026" atau "29 Des 2026 – 2 Jan 2027"
 */
export function formatTripDateRange(startDate: string, endDate: string): string {
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);

  const monthFmt = new Intl.DateTimeFormat("id-ID", { month: "short" });
  const fullFmt = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  if (startDate === endDate) {
    return fullFmt.format(start);
  }

  if (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth()
  ) {
    return `${start.getDate()}–${end.getDate()} ${monthFmt.format(end)} ${end.getFullYear()}`;
  }

  if (start.getFullYear() === end.getFullYear()) {
    return `${start.getDate()} ${monthFmt.format(start)} – ${end.getDate()} ${monthFmt.format(end)} ${end.getFullYear()}`;
  }

  return `${fullFmt.format(start)} – ${fullFmt.format(end)}`;
}

/**
 * Hitung jumlah hari inklusif dari startDate sampai endDate (minimal 1 hari).
 */
export function getTripDurationDays(startDate: string, endDate: string): number {
  const start = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  const diffMs = end.getTime() - start.getTime();
  const days = Math.round(diffMs / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, days);
}

/**
 * Ambil label tanggal untuk hari ke-N pada rundown (contoh: "Sab, 12 Des").
 */
export function formatDayDate(startDate: string, dayNumber: number): string {
  const date = parseLocalDate(startDate);
  date.setDate(date.getDate() + Math.max(0, dayNumber - 1));
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(date);
}

/**
 * Ambil 1-2 huruf inisial nama peserta untuk avatar.
 */
export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_PALETTES = [
  "bg-emerald-100 text-emerald-800 border-emerald-200",
  "bg-teal-100 text-teal-800 border-teal-200",
  "bg-cyan-100 text-cyan-800 border-cyan-200",
  "bg-sky-100 text-sky-800 border-sky-200",
  "bg-amber-100 text-amber-800 border-amber-200",
  "bg-indigo-100 text-indigo-800 border-indigo-200",
  "bg-rose-100 text-rose-800 border-rose-200",
];

/**
 * Warna avatar deterministik berdasarkan string ID atau nama peserta.
 */
export function getAvatarColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
}

/**
 * Normalize URL eksternal (pastikan punya protokol http/https).
 */
export function normalizeExternalUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/**
 * Format input angka nominal saat mengetik (contoh: "150000" -> "150.000").
 */
export function formatNumberInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  return new Intl.NumberFormat("id-ID").format(Number(digits));
}

export function parseNumberInput(formatted: string): number {
  const digits = formatted.replace(/\D/g, "");
  return digits ? Number(digits) : 0;
}
