"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_STORAGE_KEY = "tourkuy_pwa_install_dismissed";

export function PwaManager() {
  const pathname = usePathname();
  const hasBottomNav = pathname.startsWith("/trip/");

  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showIosPrompt, setShowIosPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  // Register Service Worker & detect install eligibility
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/", updateViaCache: "none" })
        .catch(() => {
          // Silently ignore registration errors in unsupported/private contexts
        });
    }

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone ===
        true;

    if (isStandalone) return;

    let alreadyDismissed = false;
    try {
      alreadyDismissed = window.localStorage.getItem(DISMISS_STORAGE_KEY) === "1";
    } catch {
      alreadyDismissed = false;
    }

    if (alreadyDismissed) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);

    if (isIos && isSafari) {
      const timer = window.setTimeout(() => {
        setShowIosPrompt(true);
        setDismissed(false);
      }, 1500);
      return () => window.clearTimeout(timer);
    }

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setDismissed(false);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setDismissed(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        handleBeforeInstallPrompt,
      );
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    setShowIosGuide(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
        setDismissed(true);
      }
      return;
    }

    if (showIosPrompt) {
      setShowIosGuide((prev) => !prev);
    }
  };

  if (dismissed || (!deferredPrompt && !showIosPrompt)) {
    return null;
  }

  return (
    <div
      className={`fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 ${
        hasBottomNav
          ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))]"
          : "bottom-[calc(1rem+env(safe-area-inset-bottom))]"
      }`}
    >
      <div className="rounded-2xl bg-slate-900/95 p-3 text-white shadow-xl ring-1 ring-white/15 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30">
              <Download className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">
                Pasang TourKuy di HP
              </p>
              <p className="truncate text-[11px] text-slate-300">
                Akses lebih cepat seperti aplikasi native
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              {showIosPrompt ? "Cara" : "Install"}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Tutup banner install"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {showIosGuide && (
          <div className="mt-2.5 rounded-xl bg-white/10 px-3 py-2 text-[11px] leading-relaxed text-emerald-50">
            <p className="flex items-center gap-1.5">
              <span>1. Ketuk ikon</span>
              <Share className="inline h-3.5 w-3.5 text-emerald-300" />
              <strong>Share</strong>
              <span>di bagian bawah Safari.</span>
            </p>
            <p className="mt-0.5">
              2. Pilih <strong>Add to Home Screen</strong> (Tambah ke Layar Utama).
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
