import {
  Compass,
  CalendarCheck2,
  ReceiptText,
  Users,
  Link2,
} from "lucide-react";
import { CreateTripForm } from "@/components/CreateTripForm";
import { QuickJoinForm } from "@/components/QuickJoinForm";

const HIGHLIGHTS = [
  {
    icon: CalendarCheck2,
    title: "Rundown Real-Time",
    desc: "Susun jadwal per hari lengkap dengan link Google Maps & status selesai.",
  },
  {
    icon: ReceiptText,
    title: "Patungan Otomatis",
    desc: "Algoritma split bill meminimalkan jumlah transfer antar peserta.",
  },
  {
    icon: Users,
    title: "Kamar & Checklist",
    desc: "Atur pembagian kamar, kendaraan, dan perlengkapan bersama.",
  },
];

export default function HomePage() {
  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-50 pb-14">
      {/* Subtle emerald/teal ambient header backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-emerald-600 via-teal-600 to-slate-50"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-emerald-300/25 blur-3xl"
      />

      <div className="relative mx-auto flex w-full max-w-lg flex-col px-4 pt-8 sm:pt-12">
        {/* Brand Header */}
        <header className="mb-6 text-center text-white">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-emerald-50 ring-1 ring-white/25 backdrop-blur-md">
            <Link2 className="h-3.5 w-3.5" />
            Tanpa Wajib Login · Cukup Bagikan Link
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-emerald-600 shadow-lg shadow-emerald-950/15">
              <Compass className="h-6 w-6" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">TourKuy</h1>
          </div>

          <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-emerald-50/95">
            Planner trip &amp; staycation kolaboratif untuk rombongan. Semua sinkron otomatis di HP masing-masing.
          </p>
        </header>

        {/* Main Form Card */}
        <CreateTripForm />

        {/* Quick Join Existing Trip */}
        <div className="mt-4">
          <QuickJoinForm />
        </div>

        {/* Feature Highlights */}
        <section className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs"
            >
              <div className="mb-2.5 inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">{desc}</p>
            </div>
          ))}
        </section>

        <footer className="mt-8 text-center text-xs text-slate-400">
          TourKuy · Dibuat untuk liburan bareng tanpa drama patungan
        </footer>
      </div>
    </main>
  );
}
