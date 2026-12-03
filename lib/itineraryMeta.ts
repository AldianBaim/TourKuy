import {
  BedDouble,
  Camera,
  Car,
  Compass,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { ItineraryCategory, ItineraryStatus } from "@/types/database";

export interface CategoryMeta {
  value: ItineraryCategory;
  label: string;
  emoji: string;
  icon: LucideIcon;
  nodeClass: string;
  pillClass: string;
  activeClass: string;
}

export const ITINERARY_CATEGORIES: CategoryMeta[] = [
  {
    value: "activity",
    label: "Wisata",
    emoji: "🏔️",
    icon: Compass,
    nodeClass: "bg-emerald-100 text-emerald-700 border-emerald-300",
    pillClass: "bg-emerald-50 text-emerald-700",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-800",
  },
  {
    value: "food",
    label: "Kuliner",
    emoji: "🍜",
    icon: Utensils,
    nodeClass: "bg-amber-100 text-amber-700 border-amber-300",
    pillClass: "bg-amber-50 text-amber-700",
    activeClass: "border-amber-500 bg-amber-50 text-amber-800",
  },
  {
    value: "stay",
    label: "Penginapan",
    emoji: "🏡",
    icon: BedDouble,
    nodeClass: "bg-indigo-100 text-indigo-700 border-indigo-300",
    pillClass: "bg-indigo-50 text-indigo-700",
    activeClass: "border-indigo-500 bg-indigo-50 text-indigo-800",
  },
  {
    value: "transport",
    label: "Transport",
    emoji: "🚗",
    icon: Car,
    nodeClass: "bg-sky-100 text-sky-700 border-sky-300",
    pillClass: "bg-sky-50 text-sky-700",
    activeClass: "border-sky-500 bg-sky-50 text-sky-800",
  },
  {
    value: "chill",
    label: "Santai",
    emoji: "📸",
    icon: Camera,
    nodeClass: "bg-rose-100 text-rose-700 border-rose-300",
    pillClass: "bg-rose-50 text-rose-700",
    activeClass: "border-rose-500 bg-rose-50 text-rose-800",
  },
];

export interface StatusMeta {
  value: ItineraryStatus;
  label: string;
  description: string;
  badgeClass: string;
  activeClass: string;
}

export const ITINERARY_STATUSES: StatusMeta[] = [
  {
    value: "confirmed",
    label: "Fix",
    description: "Jadwal pasti",
    badgeClass: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    activeClass: "border-emerald-500 bg-emerald-50 text-emerald-800",
  },
  {
    value: "optional",
    label: "Opsional",
    description: "Kondisional",
    badgeClass: "bg-amber-50 text-amber-700 ring-amber-200/80",
    activeClass: "border-amber-500 bg-amber-50 text-amber-800",
  },
  {
    value: "backup",
    label: "Backup",
    description: "Plan cadangan",
    badgeClass: "bg-violet-50 text-violet-700 ring-violet-200/80",
    activeClass: "border-violet-500 bg-violet-50 text-violet-800",
  },
];

export function getCategoryMeta(category?: string | null): CategoryMeta {
  return (
    ITINERARY_CATEGORIES.find((c) => c.value === category) ??
    ITINERARY_CATEGORIES[0]
  );
}

export function getStatusMeta(status?: string | null): StatusMeta {
  return (
    ITINERARY_STATUSES.find((s) => s.value === status) ?? ITINERARY_STATUSES[0]
  );
}
