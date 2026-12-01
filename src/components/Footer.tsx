import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useAdminSettings } from "../lib/useAdminSettings";

export default function Footer() {
  const { settings, waMeNumber, displayWhatsapp } = useAdminSettings();

  const waUrl = `https://wa.me/${waMeNumber}?text=${encodeURIComponent(
    "Halo Admin Bizga, saya ingin bertanya mengenai katalog UMKM Duren Sawit."
  )}`;

  return (
    <footer className="bg-[#220510] text-[#F8F4EE] border-t border-[#C59B52]/40 mt-auto">
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-10 space-y-7">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <span className="font-serif text-2xl font-semibold italic text-[#F8F4EE]">
              Bizga
            </span>
            <p className="text-xs text-[#E4C9D2]/85 mt-1 tracking-wide">
              {settings.catalogName || "Direktori Bisnis Tetangga"} · Kecamatan
              Duren Sawit, Jakarta Timur
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6 md:gap-7 text-xs font-semibold tracking-wider uppercase text-[#EAD6AE]">
            <Link to="/katalog" className="hover:text-white transition-colors">
              Katalog Usaha
            </Link>
            <Link to="/riwayat" className="hover:text-white transition-colors">
              Riwayat Pendaftaran
            </Link>
            <Link to="/upload" className="hover:text-white transition-colors">
              Daftarkan Usaha
            </Link>
          </div>
        </div>

        {/* Bottom Admin Contact Strip */}
        <div className="pt-5 border-t border-[#C59B52]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-[#E4C9D2]/90">
            <span className="inline-flex items-center gap-1.5 text-[#EAD6AE] font-semibold">
              <MessageCircle className="w-3.5 h-3.5 text-[#C59B52]" />
              WhatsApp Admin:
            </span>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-[#F8F4EE] hover:text-[#EAD6AE] underline underline-offset-4 decoration-[#C59B52]/60 tabular-nums transition-colors"
            >
              {displayWhatsapp}
            </a>
          </div>

          <span className="text-[11px] text-[#E4C9D2]/65">
            © {new Date().getFullYear()} Bizga Duren Sawit
          </span>
        </div>
      </div>
    </footer>
  );
}
