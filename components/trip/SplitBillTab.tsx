"use client";

import { useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Image as ImageIcon,
  Pencil,
  Plus,
  ReceiptText,
  Sparkles,
  Trash2,
  Wallet,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { deleteReceiptImage } from "@/lib/storage";
import { calculateSplitBill, type SettlementTransfer } from "@/lib/splitBill";
import type { Expense, Participant, Trip } from "@/types/database";
import { formatRupiah, getAvatarColor, getInitials } from "@/lib/utils";
import { ExpenseModal } from "@/components/trip/ExpenseModal";
import { SettlementProofModal } from "@/components/trip/SettlementProofModal";
import { ReceiptLightbox } from "@/components/trip/ReceiptLightbox";

interface SplitBillTabProps {
  trip: Trip;
  participants: Participant[];
  expenses: Expense[];
  onLocalUpsert: (expense: Expense) => void;
  onLocalDelete: (id: string) => void;
  onNotify: (text: string, variant?: "success" | "error") => void;
}

type HistoryFilter = "all" | "expense" | "settlement";

export function SplitBillTab({
  trip,
  participants,
  expenses,
  onLocalUpsert,
  onLocalDelete,
  onNotify,
}: SplitBillTabProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [settlingTransfer, setSettlingTransfer] =
    useState<SettlementTransfer | null>(null);
  const [lightboxExpense, setLightboxExpense] = useState<Expense | null>(null);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");
  const [showBalances, setShowBalances] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const participantMap = useMemo(
    () => new Map(participants.map((p) => [p.id, p])),
    [participants],
  );

  const summary = useMemo(
    () => calculateSplitBill(participants, expenses),
    [participants, expenses],
  );

  const regularExpenseCount = useMemo(
    () => expenses.filter((e) => !e.is_settlement).length,
    [expenses],
  );
  const settlementCount = expenses.length - regularExpenseCount;

  const filteredExpenses = useMemo(() => {
    if (historyFilter === "expense") {
      return expenses.filter((e) => !e.is_settlement);
    }
    if (historyFilter === "settlement") {
      return expenses.filter((e) => e.is_settlement);
    }
    return expenses;
  }, [expenses, historyFilter]);

  const handleCopySummary = async () => {
    const lines = [
      `*Ringkasan Patungan — ${trip.title}*`,
      `Total Pengeluaran: ${formatRupiah(summary.totalExpenses)}`,
      "",
      summary.settlements.length === 0
        ? "Semua patungan sudah lunas / impas!"
        : "Daftar Transfer Penyelesaian:",
      ...summary.settlements.map(
        (s, i) =>
          `${i + 1}. ${s.fromName} -> ${s.toName}: ${formatRupiah(s.amount)}`,
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      onNotify("Ringkasan patungan disalin! Siap ditempel ke grup chat.");
    } catch {
      onNotify("Gagal menyalin ringkasan.", "error");
    }
  };

  const handleDelete = async (expense: Expense) => {
    setBusyId(expense.id);
    const { error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", expense.id);

    setBusyId(null);

    if (error) {
      onNotify(`Gagal menghapus transaksi: ${error.message}`, "error");
      return;
    }

    if (expense.receipt_url) {
      void deleteReceiptImage(expense.receipt_url);
    }

    onLocalDelete(expense.id);
    onNotify(
      expense.is_settlement
        ? "Catatan pelunasan transfer dihapus."
        : "Pengeluaran berhasil dihapus.",
    );
  };

  return (
    <section className="space-y-4">
      {/* Top Card: Penyelesaian Patungan */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-slate-200/80">
        <div className="bg-gradient-to-br from-emerald-50 via-teal-50/70 to-white px-5 pb-4 pt-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <Sparkles className="h-3 w-3" />
                Penyederhanaan Otomatis
              </span>
              <h2 className="mt-1.5 text-base font-extrabold text-slate-900">
                Penyelesaian Patungan
              </h2>
            </div>

            {summary.settlements.length > 0 && (
              <button
                type="button"
                onClick={() => void handleCopySummary()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-xs ring-1 ring-slate-200 transition hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5 text-emerald-600" />
                Salin
              </button>
            )}
          </div>

          {/* Total Metric */}
          <div className="mt-3.5 flex items-baseline justify-between rounded-2xl bg-white px-4 py-3 ring-1 ring-emerald-200/60">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                Total Pengeluaran Trip
              </p>
              <p className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">
                {formatRupiah(summary.totalExpenses)}
              </p>
            </div>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">
              {regularExpenseCount} transaksi
            </span>
          </div>
        </div>

        {/* Transfer List */}
        <div className="px-5 pb-4 pt-2">
          {summary.settlements.length === 0 ? (
            <div className="flex items-center gap-3 rounded-2xl bg-emerald-50/70 p-4 text-emerald-900">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div className="text-xs leading-relaxed">
                <p className="font-bold">
                  {expenses.length === 0
                    ? "Belum ada catatan pengeluaran"
                    : "Semua sudah impas!"}
                </p>
                <p className="text-emerald-700/90">
                  {expenses.length === 0
                    ? "Tambahkan pengeluaran di bawah untuk menghitung patungan secara otomatis."
                    : "Tidak ada transfer yang perlu dilakukan antar peserta."}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-500">
                Cukup{" "}
                <span className="font-bold text-emerald-700">
                  {summary.settlements.length} kali transfer
                </span>{" "}
                untuk melunasi semuanya:
              </p>

              <ul className="space-y-2">
                {summary.settlements.map((transfer) => (
                  <li
                    key={`${transfer.fromId}-${transfer.toId}`}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold ${getAvatarColor(transfer.fromId)}`}
                        >
                          {getInitials(transfer.fromName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-slate-900">
                            <span className="truncate">{transfer.fromName}</span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span className="truncate text-emerald-700">
                              {transfer.toName}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            Transfer patungan
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 rounded-xl bg-emerald-600 px-3 py-1.5 font-mono text-xs font-bold text-white shadow-xs">
                        {formatRupiah(transfer.amount)}
                      </span>
                    </div>

                    <div className="mt-2.5 flex justify-end border-t border-slate-200/70 pt-2">
                      <button
                        type="button"
                        onClick={() => setSettlingTransfer(transfer)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-50 active:scale-[0.98]"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        Bayar &amp; Upload Bukti Transfer
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Expandable Per-Participant Balance Breakdown */}
          {participants.length > 0 && expenses.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowBalances((prev) => !prev)}
                className="flex w-full items-center justify-between text-xs font-semibold text-slate-600 transition hover:text-slate-900"
              >
                <span>Rincian Saldo per Peserta</span>
                {showBalances ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </button>

              {showBalances && (
                <ul className="mt-2.5 space-y-2">
                  {summary.balances.map((b) => {
                    const isPositive = b.netBalance > 0;
                    const isNegative = b.netBalance < 0;

                    return (
                      <li
                        key={b.participantId}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-bold text-slate-800">
                            {b.participantName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Bayar {formatRupiah(b.totalPaid)} · Porsi{" "}
                            {formatRupiah(b.totalShare)}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-bold ${
                            isPositive
                              ? "text-emerald-600"
                              : isNegative
                                ? "text-rose-600"
                                : "text-slate-400"
                          }`}
                        >
                          {isPositive ? "+" : ""}
                          {formatRupiah(b.netBalance)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Section: Expense & Transfer History + Add Button */}
      <div className="overflow-hidden rounded-3xl bg-white shadow-xs ring-1 ring-slate-200/80">
        <div className="border-b border-slate-100 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Riwayat Transaksi &amp; Bukti
              </h3>
              <p className="text-xs text-slate-500">
                Catat biaya bersama beserta foto struk atau bukti transfer.
              </p>
            </div>
            <button
              type="button"
              disabled={participants.length === 0}
              onClick={() => {
                setEditingExpense(null);
                setModalOpen(true);
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>

          {/* Filter Pills when settlements exist */}
          {settlementCount > 0 && (
            <div className="mt-3 flex gap-1.5">
              {(
                [
                  { key: "all", label: `Semua (${expenses.length})` },
                  {
                    key: "expense",
                    label: `Pengeluaran (${regularExpenseCount})`,
                  },
                  {
                    key: "settlement",
                    label: `Pelunasan (${settlementCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setHistoryFilter(tab.key)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    historyFilter === tab.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredExpenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-5 py-10 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Wallet className="h-6 w-6" />
            </div>
            <p className="text-sm font-semibold text-slate-700">
              Belum ada transaksi tercatat
            </p>
            <p className="mt-1 max-w-xs text-xs text-slate-400">
              Catat belanja minimarket, sewa villa, bensin, atau makan bareng lengkap dengan foto struknya.
            </p>
            {participants.length > 0 && historyFilter !== "settlement" && (
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setModalOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200 transition hover:bg-emerald-100"
              >
                <Plus className="h-3.5 w-3.5" />
                Catat Pengeluaran Pertama
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filteredExpenses.map((expense) => {
              const payer = participantMap.get(expense.paid_by);
              const validSplitters = expense.split_among
                .map((id) => participantMap.get(id))
                .filter((p): p is Participant => Boolean(p));
              const isAllParticipants =
                participants.length > 0 &&
                validSplitters.length === participants.length;
              const sharePerPerson =
                validSplitters.length > 0
                  ? Math.round(expense.amount / validSplitters.length)
                  : 0;
              const isSettlement = Boolean(expense.is_settlement);

              return (
                <li
                  key={expense.id}
                  className={`flex items-start justify-between gap-3 px-4 py-3.5 ${
                    isSettlement ? "bg-emerald-50/25" : "bg-white"
                  }`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        isSettlement
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-teal-50 text-teal-600"
                      }`}
                    >
                      {isSettlement ? (
                        <ArrowRightLeft className="h-4 w-4" />
                      ) : (
                        <ReceiptText className="h-4.5 w-4.5" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {expense.title}
                        </p>
                        {isSettlement && (
                          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            Pelunasan
                          </span>
                        )}
                      </div>

                      {isSettlement ? (
                        <p className="mt-0.5 text-xs text-slate-500">
                          Transfer dari{" "}
                          <span className="font-semibold text-slate-700">
                            {payer?.name ?? "Peserta"}
                          </span>{" "}
                          ke{" "}
                          <span className="font-semibold text-emerald-700">
                            {validSplitters[0]?.name ?? "Peserta"}
                          </span>
                        </p>
                      ) : (
                        <>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Dibayar{" "}
                            <span className="font-semibold text-slate-700">
                              {payer?.name ?? "Peserta"}
                            </span>{" "}
                            · {formatRupiah(sharePerPerson)}/org
                          </p>

                          {/* Split among badges */}
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            {isAllParticipants ? (
                              <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                                Semua peserta ({validSplitters.length})
                              </span>
                            ) : (
                              validSplitters.map((member) => (
                                <span
                                  key={member.id}
                                  className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                                >
                                  {member.name}
                                </span>
                              ))
                            )}
                          </div>
                        </>
                      )}

                      {/* Receipt Proof Preview Button */}
                      {expense.receipt_url && (
                        <button
                          type="button"
                          onClick={() => setLightboxExpense(expense)}
                          className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700 ring-1 ring-inset ring-slate-200 transition hover:bg-emerald-50 hover:text-emerald-800 hover:ring-emerald-200"
                        >
                          <ImageIcon className="h-3.5 w-3.5 text-emerald-600" />
                          Lihat Bukti
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    <span
                      className={`font-mono text-sm font-extrabold ${
                        isSettlement ? "text-emerald-700" : "text-slate-900"
                      }`}
                    >
                      {formatRupiah(expense.amount)}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {!isSettlement && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingExpense(expense);
                            setModalOpen(true);
                          }}
                          aria-label={`Edit ${expense.title}`}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === expense.id}
                        onClick={() => void handleDelete(expense)}
                        aria-label={`Hapus ${expense.title}`}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Add / Edit Expense Modal */}
      {modalOpen && (
        <ExpenseModal
          tripId={trip.id}
          participants={participants}
          editingExpense={editingExpense}
          onClose={() => setModalOpen(false)}
          onSaved={(saved, isEdit) => {
            onLocalUpsert(saved);
            onNotify(
              isEdit
                ? "Pengeluaran diperbarui & patungan dihitung ulang."
                : "Pengeluaran dicatat & patungan diperbarui!",
            );
          }}
          onError={(msg) => onNotify(msg, "error")}
        />
      )}

      {/* Record Settlement Transfer + Proof Modal */}
      {settlingTransfer && (
        <SettlementProofModal
          tripId={trip.id}
          transfer={settlingTransfer}
          onClose={() => setSettlingTransfer(null)}
          onSaved={(saved) => {
            onLocalUpsert(saved);
            onNotify("Transfer pelunasan & bukti berhasil dicatat!");
          }}
          onError={(msg) => onNotify(msg, "error")}
        />
      )}

      {/* Fullscreen Receipt Lightbox */}
      {lightboxExpense?.receipt_url && (
        <ReceiptLightbox
          imageUrl={lightboxExpense.receipt_url}
          title={lightboxExpense.title}
          subtitle={
            participantMap.get(lightboxExpense.paid_by)?.name
              ? `Dibayar oleh ${participantMap.get(lightboxExpense.paid_by)?.name}`
              : undefined
          }
          amount={lightboxExpense.amount}
          onClose={() => setLightboxExpense(null)}
        />
      )}
    </section>
  );
}
