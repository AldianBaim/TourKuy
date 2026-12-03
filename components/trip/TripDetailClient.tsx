"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import Link from "next/link";
import { AlertCircle, Compass, RefreshCw } from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type {
  ChecklistItem,
  Expense,
  Itinerary,
  Participant,
  Trip,
} from "@/types/database";
import { TripHeader } from "@/components/trip/TripHeader";
import { TripTabs, type TripTabKey } from "@/components/trip/TripTabs";
import { RundownTab } from "@/components/trip/RundownTab";
import { SplitBillTab } from "@/components/trip/SplitBillTab";
import { ParticipantsInfoTab } from "@/components/trip/ParticipantsInfoTab";
import { Toast, type ToastMessage } from "@/components/ui/Toast";

interface TripDetailClientProps {
  shareCode: string;
}

function normalizeExpense(raw: Expense): Expense {
  return {
    ...raw,
    amount: Number(raw.amount),
    split_among: Array.isArray(raw.split_among) ? raw.split_among : [],
    receipt_url: raw.receipt_url ?? null,
    is_settlement: Boolean(raw.is_settlement),
  };
}

function normalizeItinerary(raw: Itinerary): Itinerary {
  const parsedCost =
    raw.estimated_cost === null || raw.estimated_cost === undefined
      ? null
      : Number(raw.estimated_cost);

  return {
    ...raw,
    category: raw.category ?? "activity",
    status: raw.status ?? "confirmed",
    estimated_cost:
      parsedCost !== null && Number.isFinite(parsedCost) ? parsedCost : null,
  };
}

function sortItineraries(list: Itinerary[]): Itinerary[] {
  return [...list].sort((a, b) => {
    if (a.day_number !== b.day_number) return a.day_number - b.day_number;
    const timeA = a.time || "99:99";
    const timeB = b.time || "99:99";
    if (timeA !== timeB) return timeA.localeCompare(timeB);
    return a.created_at.localeCompare(b.created_at);
  });
}

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((existing) => existing.id === item.id);
  if (index === -1) return [...list, item];
  const next = [...list];
  next[index] = item;
  return next;
}

const TAB_ORDER: TripTabKey[] = ["rundown", "patungan", "peserta"];

export function TripDetailClient({ shareCode }: TripDetailClientProps) {
  const normalizedCode = shareCode.trim().toUpperCase();

  const [trip, setTrip] = useState<Trip | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [itineraries, setItineraries] = useState<Itinerary[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [checklists, setChecklists] = useState<ChecklistItem[]>([]);

  const [activeTab, setActiveTab] = useState<TripTabKey>("rundown");
  const [isSliding, setIsSliding] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [realtimeStatus, setRealtimeStatus] = useState<
    "connecting" | "live" | "offline"
  >(isSupabaseConfigured ? "connecting" : "offline");
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = useCallback(
    (text: string, variant: "success" | "error" = "success") => {
      setToast({ id: Date.now(), text, variant });
    },
    [],
  );

  const handleTabChange = useCallback((nextTab: TripTabKey) => {
    setActiveTab((prev) => {
      if (prev === nextTab) return prev;
      setIsSliding(true);
      if (typeof window !== "undefined" && window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return nextTab;
    });
  }, []);

  const tabCounts = useMemo(
    () => ({
      rundown: itineraries.length,
      patungan: expenses.length,
      peserta: participants.length,
    }),
    [itineraries.length, expenses.length, participants.length],
  );

  const handleRetryLoad = () => {
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    setReloadNonce((n) => n + 1);
  };

  useEffect(() => {
    let active = true;

    async function fetchTripBundle() {
      if (!isSupabaseConfigured) {
        if (!active) return;
        setLoadError(
          "Supabase belum dikonfigurasi. Pastikan NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY sudah diisi di .env.local.",
        );
        setLoading(false);
        return;
      }

      try {
        const { data: tripData, error: tripError } = await supabase
          .from("trips")
          .select("*")
          .eq("share_code", normalizedCode)
          .maybeSingle();

        if (!active) return;
        if (tripError) {
          throw new Error(tripError.message);
        }

        if (!tripData) {
          setNotFound(true);
          setLoading(false);
          return;
        }

        setTrip(tripData);

        const [partRes, itinRes, expRes, checkRes] = await Promise.all([
          supabase
            .from("participants")
            .select("*")
            .eq("trip_id", tripData.id)
            .order("created_at", { ascending: true }),
          supabase
            .from("itineraries")
            .select("*")
            .eq("trip_id", tripData.id)
            .order("day_number", { ascending: true })
            .order("time", { ascending: true, nullsFirst: false })
            .order("created_at", { ascending: true }),
          supabase
            .from("expenses")
            .select("*")
            .eq("trip_id", tripData.id)
            .order("created_at", { ascending: false }),
          supabase
            .from("checklists")
            .select("*")
            .eq("trip_id", tripData.id)
            .order("created_at", { ascending: true }),
        ]);

        if (!active) return;
        if (partRes.error) throw new Error(partRes.error.message);
        if (itinRes.error) throw new Error(itinRes.error.message);
        if (expRes.error) throw new Error(expRes.error.message);
        if (checkRes.error) throw new Error(checkRes.error.message);

        setParticipants(partRes.data ?? []);
        setItineraries(
          sortItineraries((itinRes.data ?? []).map(normalizeItinerary)),
        );
        setExpenses((expRes.data ?? []).map(normalizeExpense));
        setChecklists(checkRes.data ?? []);
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error ? err.message : "Gagal memuat data trip.";
        setLoadError(message);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void fetchTripBundle();

    return () => {
      active = false;
    };
  }, [normalizedCode, reloadNonce]);

  // Subscribe to Supabase Realtime for all 5 tables scoped to this trip
  useEffect(() => {
    if (!trip?.id || !isSupabaseConfigured) return;

    const tripId = trip.id;

    const channel = supabase
      .channel(`tourkuy-trip-${tripId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "trips",
          filter: `id=eq.${tripId}`,
        },
        (payload) => {
          if (payload.new) {
            setTrip(payload.new as Trip);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "participants",
          filter: `trip_id=eq.${tripId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as Partial<Participant>).id;
            if (deletedId) {
              setParticipants((prev) => prev.filter((p) => p.id !== deletedId));
            }
          } else if (payload.new) {
            const row = payload.new as Participant;
            setParticipants((prev) =>
              upsertById(prev, row).sort((a, b) =>
                a.created_at.localeCompare(b.created_at),
              ),
            );
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "itineraries",
          filter: `trip_id=eq.${tripId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as Partial<Itinerary>).id;
            if (deletedId) {
              setItineraries((prev) => prev.filter((i) => i.id !== deletedId));
            }
          } else if (payload.new) {
            const row = normalizeItinerary(payload.new as Itinerary);
            setItineraries((prev) => sortItineraries(upsertById(prev, row)));
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "expenses",
          filter: `trip_id=eq.${tripId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as Partial<Expense>).id;
            if (deletedId) {
              setExpenses((prev) => prev.filter((e) => e.id !== deletedId));
            }
          } else if (payload.new) {
            const row = normalizeExpense(payload.new as Expense);
            setExpenses((prev) =>
              upsertById(prev, row).sort((a, b) =>
                b.created_at.localeCompare(a.created_at),
              ),
            );
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "checklists",
          filter: `trip_id=eq.${tripId}`,
        },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as Partial<ChecklistItem>).id;
            if (deletedId) {
              setChecklists((prev) => prev.filter((c) => c.id !== deletedId));
            }
          } else if (payload.new) {
            const row = payload.new as ChecklistItem;
            setChecklists((prev) =>
              upsertById(prev, row).sort((a, b) =>
                a.created_at.localeCompare(b.created_at),
              ),
            );
          }
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setRealtimeStatus("live");
        } else if (
          status === "CLOSED" ||
          status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT"
        ) {
          setRealtimeStatus("offline");
        }
      });

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [trip?.id]);

  // Loading Skeleton
  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100/80">
        <div className="mx-auto min-h-screen w-full max-w-[480px] bg-slate-50 pb-24 sm:border-x sm:border-slate-200/80">
          <div className="h-52 animate-pulse rounded-b-3xl bg-gradient-to-br from-emerald-600/80 to-teal-700/80" />
          <div className="mt-4 space-y-3 px-4">
            <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
            <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
            <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
          </div>
        </div>
      </div>
    );
  }

  // Error State
  if (loadError) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="w-full rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Gagal Memuat Data Trip
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            {loadError}
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={handleRetryLoad}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
            >
              <RefreshCw className="h-4 w-4" />
              Coba Lagi
            </button>
            <Link
              href="/"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              Kembali ke Beranda
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // Not Found State
  if (notFound || !trip) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-4 text-center">
        <div className="w-full rounded-3xl bg-white p-7 shadow-sm ring-1 ring-slate-200">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Compass className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Trip Tidak Ditemukan
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
            Kode undangan{" "}
            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-800">
              {normalizedCode}
            </span>{" "}
            tidak cocok dengan trip mana pun. Pastikan link dari temanmu sudah benar.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-500 hover:to-teal-500"
          >
            Buat Trip Baru
          </Link>
        </div>
      </main>
    );
  }

  const activeTabIndex = TAB_ORDER.indexOf(activeTab);

  const handleTouchStart = (e: TouchEvent<HTMLElement>) => {
    const target = e.target as HTMLElement | null;
    const ignore = Boolean(
      target?.closest(
        '[data-no-tab-swipe="true"], input, textarea, select, [role="dialog"]',
      ),
    );
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY, ignore };
  };

  const handleTouchEnd = (e: TouchEvent<HTMLElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start || start.ignore) return;

    const touch = e.changedTouches[0];
    if (!touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    // Require an intentional horizontal swipe so vertical scrolling is untouched
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.6) return;

    const currentIdx = TAB_ORDER.indexOf(activeTab);
    if (dx < 0 && currentIdx < TAB_ORDER.length - 1) {
      handleTabChange(TAB_ORDER[currentIdx + 1]);
    } else if (dx > 0 && currentIdx > 0) {
      handleTabChange(TAB_ORDER[currentIdx - 1]);
    }
  };

  const getPanelClass = (tabKey: TripTabKey) => {
    if (activeTab === tabKey) {
      return "w-1/3 shrink-0 px-4";
    }
    return isSliding
      ? "w-1/3 shrink-0 px-4 max-h-[80vh] overflow-hidden opacity-70 pointer-events-none"
      : "w-1/3 shrink-0 px-4 h-0 overflow-hidden pointer-events-none";
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-slate-100/80">
        <div className="mx-auto min-h-screen w-full max-w-[480px] bg-slate-50 pb-[calc(6.5rem+env(safe-area-inset-bottom))] sm:border-x sm:border-slate-200/80 sm:shadow-xl sm:shadow-slate-900/5">
          <TripHeader
            trip={trip}
            participantCount={participants.length}
            realtimeStatus={realtimeStatus}
            onCopySuccess={(msg) => showToast(msg, "success")}
          />

          <div className="mt-4 overflow-x-hidden">
            <main
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
              className="relative"
            >
              {/* Native ViewPager-style GPU horizontal track (all 3 tabs stay mounted) */}
              <motion.div
                initial={false}
                animate={{ x: `-${activeTabIndex * (100 / 3)}%` }}
                transition={{
                  type: "spring",
                  stiffness: 340,
                  damping: 34,
                  mass: 0.85,
                }}
                onAnimationComplete={() => setIsSliding(false)}
                className="flex w-[300%] items-start will-change-transform"
              >
                <div
                  aria-hidden={activeTab !== "rundown"}
                  className={getPanelClass("rundown")}
                >
                  <RundownTab
                    trip={trip}
                    participants={participants}
                    itineraries={itineraries}
                    onLocalUpsert={(item) =>
                      setItineraries((prev) =>
                        sortItineraries(
                          upsertById(prev, normalizeItinerary(item)),
                        ),
                      )
                    }
                    onLocalDelete={(id) =>
                      setItineraries((prev) =>
                        prev.filter((item) => item.id !== id),
                      )
                    }
                    onExpenseUpsert={(expense) =>
                      setExpenses((prev) =>
                        upsertById(prev, normalizeExpense(expense)).sort(
                          (a, b) => b.created_at.localeCompare(a.created_at),
                        ),
                      )
                    }
                    onNotify={showToast}
                  />
                </div>

                <div
                  aria-hidden={activeTab !== "patungan"}
                  className={getPanelClass("patungan")}
                >
                  <SplitBillTab
                    trip={trip}
                    participants={participants}
                    expenses={expenses}
                    onLocalUpsert={(item) =>
                      setExpenses((prev) =>
                        upsertById(prev, normalizeExpense(item)).sort((a, b) =>
                          b.created_at.localeCompare(a.created_at),
                        ),
                      )
                    }
                    onLocalDelete={(id) =>
                      setExpenses((prev) =>
                        prev.filter((item) => item.id !== id),
                      )
                    }
                    onNotify={showToast}
                  />
                </div>

                <div
                  aria-hidden={activeTab !== "peserta"}
                  className={getPanelClass("peserta")}
                >
                  <ParticipantsInfoTab
                    trip={trip}
                    participants={participants}
                    checklists={checklists}
                    onLocalParticipantUpsert={(item) =>
                      setParticipants((prev) =>
                        upsertById(prev, item).sort((a, b) =>
                          a.created_at.localeCompare(b.created_at),
                        ),
                      )
                    }
                    onLocalChecklistUpsert={(item) =>
                      setChecklists((prev) =>
                        upsertById(prev, item).sort((a, b) =>
                          a.created_at.localeCompare(b.created_at),
                        ),
                      )
                    }
                    onLocalChecklistDelete={(id) =>
                      setChecklists((prev) =>
                        prev.filter((item) => item.id !== id),
                      )
                    }
                    onNotify={showToast}
                  />
                </div>
              </motion.div>
            </main>
          </div>
        </div>

        <TripTabs
          activeTab={activeTab}
          onChange={handleTabChange}
          counts={tabCounts}
        />

        <Toast toast={toast} onDismiss={() => setToast(null)} />
      </div>
    </MotionConfig>
  );
}
