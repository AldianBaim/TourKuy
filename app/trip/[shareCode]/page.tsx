import { Suspense } from "react";
import { TripDetailClient } from "@/components/trip/TripDetailClient";

async function TripDetailLoader({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  const { shareCode } = await params;
  return <TripDetailClient shareCode={shareCode} />;
}

function TripPageFallback() {
  return (
    <div className="min-h-screen bg-slate-100/80">
      <div className="mx-auto min-h-screen w-full max-w-[480px] bg-slate-50 pb-24 sm:border-x sm:border-slate-200/80">
        <div className="h-52 animate-pulse rounded-b-3xl bg-gradient-to-br from-emerald-600/80 to-teal-700/80" />
        <div className="mt-4 space-y-3 px-4">
          <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
          <div className="h-24 animate-pulse rounded-2xl bg-white ring-1 ring-slate-200/80" />
        </div>
      </div>
    </div>
  );
}

export default function TripDetailPage({
  params,
}: {
  params: Promise<{ shareCode: string }>;
}) {
  return (
    <Suspense fallback={<TripPageFallback />}>
      <TripDetailLoader params={params} />
    </Suspense>
  );
}
