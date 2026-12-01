import { ArrowRight, Store } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../lib/utils";

interface RegisterWAButtonProps {
  className?: string;
  showSubtext?: boolean;
}

export default function RegisterWAButton({
  className,
  showSubtext = true,
}: RegisterWAButtonProps) {
  return (
    <div className={cn("inline-flex flex-col items-start gap-2", className)}>
      <Link
        to="/upload"
        className="w-full inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-lg bg-[#5E0D2B] text-[#F8F4EE] font-semibold text-sm tracking-wide border border-[#C59B52]/30 shadow-[0_6px_20px_rgba(34,5,16,0.2)] hover:bg-[#3D071B] active:scale-[0.99] transition-all duration-200 whitespace-nowrap"
      >
        <Store className="w-4 h-4 text-[#EAD6AE] shrink-0" />
        <span>Daftarkan Usaha Anda</span>
        <ArrowRight className="w-4 h-4 shrink-0" />
      </Link>
      {showSubtext && (
        <p className="text-xs text-[#685A60] leading-relaxed">
          Pendaftaran langsung atau melalui bantuan Admin Bizga.
        </p>
      )}
    </div>
  );
}
