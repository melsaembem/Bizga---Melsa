import { useState } from "react";
import { Download, Smartphone, Share, PlusSquare, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { cn } from "../lib/utils";

interface PWAInstallButtonProps {
  variant?: "public" | "dark" | "sidebar";
  compact?: boolean;
  className?: string;
}

export default function PWAInstallButton({
  variant = "public",
  compact = false,
  className,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const buttonClasses =
    variant === "dark"
      ? "bg-white/10 hover:bg-white/20 text-white border border-white/15"
      : variant === "sidebar"
      ? "w-full bg-[#FBF7EF] hover:bg-[#F4E9D5] text-[#5E0D2B] border border-[#DFD5C8]"
      : "bg-[#FFFEFC] hover:bg-[#EFE8DD] text-[#3D071B] border border-[#DFD5C8] shadow-xs";

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        title="Pasang Aplikasi Bizga ke Perangkat"
        className={cn(
          "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap",
          compact && "px-0",
          buttonClasses,
          className
        )}
      >
        <Download className="w-4 h-4 shrink-0" />
        {!compact && <span>Pasang Aplikasi</span>}
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Pasang di iPhone / iPad"
          className={cn(
            "inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap",
            compact && "px-0",
            buttonClasses,
            className
          )}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          {!compact && <span>Install iOS</span>}
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center bg-[#1C1518]/55 backdrop-blur-[2px] p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl bg-[#F8F4EE] p-6 shadow-2xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/20 text-[#1C1518]"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="w-10 h-10 rounded-lg bg-[#F5E8EC] text-[#5E0D2B] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1.5 rounded-lg text-[#685A60] hover:bg-[#EFE8DD] cursor-pointer"
                  aria-label="Tutup panduan"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <h3 className="font-serif text-lg font-semibold text-[#1C1518]">
                Pasang Bizga di iPhone / iPad
              </h3>
              <ol className="mt-3 space-y-2.5 text-xs text-[#5A4C52] leading-relaxed">
                <li className="flex items-center gap-2.5">
                  <Share className="w-4 h-4 text-[#5E0D2B] shrink-0" />
                  <span>
                    1. Ketuk tombol <strong className="text-[#1C1518]">Bagikan (Share)</strong> di bilah Safari.
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <PlusSquare className="w-4 h-4 text-[#5E0D2B] shrink-0" />
                  <span>
                    2. Gulir ke bawah lalu pilih{" "}
                    <strong className="text-[#1C1518]">Tambah ke Layar Utama</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#5E0D2B] py-2.5 text-xs font-semibold text-[#F8F4EE] hover:bg-[#3D071B] transition-colors cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
