"use client";

import { ExternalLink, X } from "lucide-react";
import { formatRupiah } from "@/lib/utils";
import { Portal } from "@/components/ui/Portal";

interface ReceiptLightboxProps {
  imageUrl: string;
  title: string;
  subtitle?: string;
  amount?: number;
  onClose: () => void;
}

export function ReceiptLightbox({
  imageUrl,
  title,
  subtitle,
  amount,
  onClose,
}: ReceiptLightboxProps) {
  return (
    <Portal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Bukti transaksi ${title}`}
        className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
        onClick={onClose}
      >
      <div
        className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-slate-900">{title}</p>
            <p className="truncate text-xs text-slate-500">
              {subtitle}
              {amount !== undefined && amount > 0
                ? `${subtitle ? " · " : ""}${formatRupiah(amount)}`
                : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <a
              href={imageUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Buka gambar asli di tab baru"
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pratinjau bukti"
              className="rounded-xl p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Receipt Image */}
        <div className="flex flex-1 items-center justify-center overflow-auto bg-slate-900 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl}
            alt={`Bukti transaksi ${title}`}
            className="max-h-[70vh] w-auto rounded-xl object-contain"
          />
        </div>
      </div>
      </div>
    </Portal>
  );
}
