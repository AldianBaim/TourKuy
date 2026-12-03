"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Loader2,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { uploadReceiptImage } from "@/lib/storage";
import type { SettlementTransfer } from "@/lib/splitBill";
import type { Expense } from "@/types/database";
import { formatNumberInput, parseNumberInput } from "@/lib/utils";
import { Portal } from "@/components/ui/Portal";

interface SettlementProofModalProps {
  tripId: string;
  transfer: SettlementTransfer;
  onClose: () => void;
  onSaved: (expense: Expense) => void;
  onError: (message: string) => void;
}

export function SettlementProofModal({
  tripId,
  transfer,
  onClose,
  onSaved,
  onError,
}: SettlementProofModalProps) {
  const [amountInput, setAmountInput] = useState(
    formatNumberInput(String(Math.round(transfer.amount))),
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const numericAmount = parseNumberInput(amountInput);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      onError("Pilih file gambar (JPG, PNG, atau WebP) untuk bukti transfer.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const clearSelectedFile = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) {
      onError("Nominal transfer harus lebih dari Rp 0.");
      return;
    }

    setSaving(true);
    try {
      let receiptUrl: string | null = null;

      if (selectedFile) {
        setStatusLabel("Mengunggah bukti transfer...");
        receiptUrl = await uploadReceiptImage(tripId, selectedFile);
      }

      setStatusLabel("Menyimpan pelunasan...");
      const { data, error } = await supabase
        .from("expenses")
        .insert({
          trip_id: tripId,
          title: `Transfer Pelunasan: ${transfer.fromName} → ${transfer.toName}`,
          amount: numericAmount,
          paid_by: transfer.fromId,
          split_among: [transfer.toId],
          receipt_url: receiptUrl,
          is_settlement: true,
        })
        .select("*")
        .single();

      if (error || !data) {
        throw new Error(error?.message || "Gagal mencatat transfer pelunasan.");
      }

      onSaved(data);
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
        aria-labelledby="settlement-modal-title"
        className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        onClick={onClose}
      >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2
              id="settlement-modal-title"
              className="text-base font-bold text-slate-900"
            >
              Catat Transfer &amp; Bukti Bayar
            </h2>
            <p className="text-xs text-slate-500">
              Otomatis mengurangi sisa tagihan secara real-time.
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

        {/* Transfer Direction Summary */}
        <div className="mb-4 flex items-center justify-center gap-2 rounded-2xl bg-emerald-50 px-4 py-3 text-sm font-bold text-emerald-950 ring-1 ring-emerald-200/80">
          <span>{transfer.fromName}</span>
          <ArrowRight className="h-4 w-4 text-emerald-600" />
          <span className="text-emerald-700">{transfer.toName}</span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nominal Transfer */}
          <div>
            <label
              htmlFor="settlement-amount"
              className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Wallet className="h-3.5 w-3.5 text-teal-600" />
              Nominal Ditransfer (Rupiah)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                Rp
              </span>
              <input
                id="settlement-amount"
                type="text"
                inputMode="numeric"
                required
                value={amountInput}
                onChange={(e) => setAmountInput(formatNumberInput(e.target.value))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-11 pr-3.5 font-mono text-base font-bold text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-emerald-500/10"
              />
            </div>
          </div>

          {/* Bukti Transfer Upload */}
          <div>
            <label className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Camera className="h-3.5 w-3.5 text-emerald-600" />
                Upload Bukti Transfer / QRIS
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

            {previewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-emerald-200 bg-slate-50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Pratinjau bukti transfer"
                  className="max-h-48 w-full object-contain bg-slate-900/5 p-2"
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
                    onClick={clearSelectedFile}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center transition hover:border-emerald-400 hover:bg-emerald-50/40"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Camera className="h-5 w-5" />
                </div>
                <p className="text-xs font-bold text-slate-700">
                  Pilih Screenshot / Foto Bukti Transfer
                </p>
                <p className="text-[11px] text-slate-400">
                  JPG, PNG, WebP · Otomatis dikompres agar cepat
                </p>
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
              disabled={saving || numericAmount <= 0}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {statusLabel || "Menyimpan..."}
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Tandai Lunas
                </>
              )}
            </button>
          </div>
        </form>
      </div>
      </div>
    </Portal>
  );
}
