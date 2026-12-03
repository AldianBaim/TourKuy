"use client";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  Camera,
  Check,
  Loader2,
  ReceiptText,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { deleteReceiptImage, uploadReceiptImage } from "@/lib/storage";
import type { Expense, Participant } from "@/types/database";
import {
  formatNumberInput,
  formatRupiah,
  parseNumberInput,
} from "@/lib/utils";
import { Portal } from "@/components/ui/Portal";

interface ExpenseModalProps {
  tripId: string;
  participants: Participant[];
  editingExpense: Expense | null;
  prefill?: {
    title?: string;
    amount?: number | null;
  } | null;
  onClose: () => void;
  onSaved: (expense: Expense, isEdit: boolean) => void;
  onError: (message: string) => void;
}

export function ExpenseModal({
  tripId,
  participants,
  editingExpense,
  prefill,
  onClose,
  onSaved,
  onError,
}: ExpenseModalProps) {
  const initialAmount = editingExpense?.amount ?? prefill?.amount ?? null;
  const [title, setTitle] = useState(
    editingExpense?.title ?? prefill?.title ?? "",
  );
  const [amountInput, setAmountInput] = useState(
    initialAmount && initialAmount > 0
      ? formatNumberInput(String(Math.round(initialAmount)))
      : "",
  );
  const [paidBy, setPaidBy] = useState<string>(
    editingExpense?.paid_by ?? participants[0]?.id ?? "",
  );
  const [splitAmong, setSplitAmong] = useState<string[]>(
    editingExpense?.split_among?.length
      ? editingExpense.split_among
      : participants.map((p) => p.id),
  );

  // Receipt upload state
  const [existingReceiptUrl, setExistingReceiptUrl] = useState<string | null>(
    editingExpense?.receipt_url ?? null,
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const activePreviewUrl = localPreviewUrl ?? existingReceiptUrl;
  const numericAmount = parseNumberInput(amountInput);
  const allSelected =
    participants.length > 0 && splitAmong.length === participants.length;
  const perPersonEstimate =
    splitAmong.length > 0 && numericAmount > 0
      ? Math.round(numericAmount / splitAmong.length)
      : 0;

  const toggleSplitMember = (participantId: string) => {
    setSplitAmong((prev) =>
      prev.includes(participantId)
        ? prev.filter((id) => id !== participantId)
        : [...prev, participantId],
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSplitAmong([]);
    } else {
      setSplitAmong(participants.map((p) => p.id));
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError("File bukti transaksi harus berupa gambar (JPG, PNG, atau WebP).");
      return;
    }
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setSelectedFile(file);
    setLocalPreviewUrl(URL.createObjectURL(file));
  };

  const handleRemoveReceipt = () => {
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    setSelectedFile(null);
    setLocalPreviewUrl(null);
    setExistingReceiptUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();

    if (!cleanedTitle) {
      onError("Nama pengeluaran wajib diisi.");
      return;
    }
    if (numericAmount <= 0) {
      onError("Nominal pengeluaran harus lebih dari Rp 0.");
      return;
    }
    if (!paidBy) {
      onError("Pilih siapa yang membayarkan pengeluaran ini.");
      return;
    }
    if (splitAmong.length === 0) {
      onError("Pilih minimal 1 peserta yang ikut patungan.");
      return;
    }

    setSaving(true);

    try {
      let finalReceiptUrl: string | null = existingReceiptUrl;
      const oldReceiptUrl = editingExpense?.receipt_url ?? null;

      if (selectedFile) {
        setStatusLabel("Mengunggah bukti...");
        finalReceiptUrl = await uploadReceiptImage(tripId, selectedFile);
      }

      setStatusLabel("Menyimpan...");
      const payload = {
        title: cleanedTitle,
        amount: numericAmount,
        paid_by: paidBy,
        split_among: splitAmong,
        receipt_url: finalReceiptUrl,
      };

      if (editingExpense) {
        const { data, error } = await supabase
          .from("expenses")
          .update(payload)
          .eq("id", editingExpense.id)
          .select("*")
          .single();

        if (error || !data) {
          throw new Error(error?.message || "Gagal memperbarui pengeluaran.");
        }

        // Clean up old replaced/removed receipt image in background
        if (oldReceiptUrl && oldReceiptUrl !== finalReceiptUrl) {
          void deleteReceiptImage(oldReceiptUrl);
        }

        onSaved(data, true);
      } else {
        const { data, error } = await supabase
          .from("expenses")
          .insert({
            trip_id: tripId,
            ...payload,
            is_settlement: false,
          })
          .select("*")
          .single();

        if (error || !data) {
          throw new Error(error?.message || "Gagal menyimpan pengeluaran.");
        }
        onSaved(data, false);
      }
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      setSaving(false);
      setStatusLabel("");
    }
  };

  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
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
              id="expense-modal-title"
              className="text-base font-bold text-slate-900"
            >
              {editingExpense ? "Edit Pengeluaran" : "Tambah Pengeluaran Patungan"}
            </h2>
            <p className="text-xs text-slate-500">
              Penyelesaian transfer akan otomatis dihitung ulang.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nama Item */}
          <div>
            <label
              htmlFor="expense-title"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <ReceiptText className="h-3.5 w-3.5 text-emerald-600" />
              Nama Item / Pengeluaran
            </label>
            <input
              id="expense-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Belanja Indomaret, Booking Villa, Makan BBQ"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            />
          </div>

          {/* Nominal */}
          <div>
            <label
              htmlFor="expense-amount"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Wallet className="h-3.5 w-3.5 text-teal-600" />
              Nominal (Rupiah)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                Rp
              </span>
              <input
                id="expense-amount"
                type="text"
                inputMode="numeric"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(formatNumberInput(e.target.value))}
                placeholder="0"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-11 pr-3.5 font-mono text-base font-bold text-slate-900 placeholder:text-slate-300 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          </div>

          {/* Dibayar Oleh */}
          <div>
            <label
              htmlFor="expense-paid-by"
              className="mb-1 block text-xs font-semibold text-slate-700"
            >
              Dibayar Oleh Siapa?
            </label>
            <select
              id="expense-paid-by"
              value={paidBy}
              onChange={(e) => setPaidBy(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
            >
              {participants.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          {/* Checkbox Peserta yang Ikut Patungan */}
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <Users className="h-3.5 w-3.5 text-emerald-600" />
                Ikut Patungan ({splitAmong.length}/{participants.length})
              </span>
              <button
                type="button"
                onClick={toggleSelectAll}
                className="text-xs font-semibold text-emerald-600 hover:text-emerald-700"
              >
                {allSelected ? "Hapus Semua" : "Pilih Semua"}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {participants.map((p) => {
                const checked = splitAmong.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleSplitMember(p.id)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition ${
                      checked
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "border-emerald-600 bg-emerald-600 text-white"
                          : "border-slate-300 bg-white text-transparent"
                      }`}
                    >
                      <Check className="h-3 w-3 stroke-[3]" />
                    </span>
                    <span className="truncate">{p.name}</span>
                  </button>
                );
              })}
            </div>

            {perPersonEstimate > 0 && (
              <p className="mt-2 rounded-xl bg-teal-50/80 px-3 py-2 text-xs font-medium text-teal-800">
                Estimasi patungan:{" "}
                <span className="font-bold">
                  {formatRupiah(perPersonEstimate)}
                </span>{" "}
                / orang ({splitAmong.length} peserta)
              </p>
            )}
          </div>

          {/* Bukti Transaksi / Struk Belanja */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-emerald-600" />
                Foto Struk / Bukti Transaksi
              </span>
              <span className="font-normal text-slate-400">Opsional</span>
            </label>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />

            {activePreviewUrl ? (
              <div className="overflow-hidden rounded-2xl border border-emerald-200 bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={activePreviewUrl}
                  alt="Pratinjau bukti transaksi"
                  className="max-h-44 w-full bg-slate-900/5 object-contain p-2"
                />
                <div className="flex items-center justify-between border-t border-slate-200 bg-white px-3 py-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    Ganti foto
                  </button>
                  <button
                    type="button"
                    onClick={handleRemoveReceipt}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus bukti
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-3.5 py-3 text-left transition hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Camera className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-700">
                    Upload Struk Belanja / Bukti Transfer
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Ambil foto atau pilih dari galeri (maks. 5 MB)
                  </p>
                </div>
              </button>
            )}
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                !title.trim() ||
                numericAmount <= 0 ||
                splitAmong.length === 0
              }
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {saving
                ? statusLabel || "Menyimpan..."
                : editingExpense
                  ? "Simpan"
                  : "Simpan Pengeluaran"}
            </button>
          </div>
        </form>
      </div>
      </div>
    </Portal>
  );
}
