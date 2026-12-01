import { Link } from "react-router-dom";
import { MessageCircle, Star, MapPin } from "lucide-react";
import { motion } from "motion/react";
import { Business } from "../types";
import { cn, normalizeImageUrl } from "../lib/utils";
import { isBusinessOpen } from "../lib/businessUtils";
import { extractBusinessKelurahan } from "../lib/locationUtils";
import bizgaCatalogFallback from "../assets/images/bizga_catalog_fallback_1795938287217.jpg";

interface BusinessCardProps {
  business: Business;
  index: number;
}

export default function BusinessCard({ business, index }: BusinessCardProps) {
  const isOpen = isBusinessOpen(business.jamBuka, business.jamTutup);
  const kelurahan = extractBusinessKelurahan(business);
  const imageSrc = normalizeImageUrl(business.photoURL) || bizgaCatalogFallback;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: Math.min(index * 0.04, 0.2) }}
      className="bg-[#FFFEFC] rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 p-2 group hover:-translate-y-0.5 hover:border-[#C59B52] hover:shadow-[0_14px_34px_rgba(34,5,16,0.09)] transition-all duration-200 h-full flex flex-col"
    >
      <Link
        to={`/bisnis/${business.id}`}
        className="block relative overflow-hidden rounded-lg bg-[#EFE8DD] aspect-[4/3]"
      >
        <img
          src={imageSrc}
          alt={business.name}
          referrerPolicy="no-referrer"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
          onError={(e) => {
            const target = e.currentTarget;
            if (target.src !== bizgaCatalogFallback) {
              target.src = bizgaCatalogFallback;
            }
          }}
        />
      </Link>

      <div className="px-3.5 pt-4 pb-3 flex-1 flex flex-col">
        {/* Clean Unboxed Metadata Row (Zero-Pill Discipline) */}
        <div className="flex items-center justify-between gap-2 text-[11px] mb-2">
          <div className="flex items-center gap-1.5 min-w-0 text-[#685A60]">
            <span className="font-semibold tracking-[0.14em] uppercase text-[#9E732F] truncate">
              {business.category}
            </span>
            <span aria-hidden="true" className="text-[#DFD5C8]">
              ·
            </span>
            <span
              className={cn(
                "font-semibold shrink-0",
                isOpen ? "text-[#13573B]" : "text-[#A92828]"
              )}
            >
              {isOpen ? "Buka" : "Tutup"}
            </span>
          </div>
          <div className="flex items-center gap-1 text-[#1C1518] shrink-0 tabular-nums text-xs">
            <Star className="w-3.5 h-3.5 text-[#C59B52] fill-[#C59B52]" />
            <span className="font-semibold">{business.rating || "5.0"}</span>
          </div>
        </div>

        <Link to={`/bisnis/${business.id}`} className="block mb-1.5">
          <h3 className="font-serif text-xl font-semibold text-[#1C1518] group-hover:text-[#5E0D2B] transition-colors leading-snug line-clamp-1">
            {business.name}
          </h3>
        </Link>

        <div className="flex items-center gap-1.5 text-[#685A60] text-xs mb-3 min-w-0">
          <MapPin className="w-3.5 h-3.5 shrink-0 text-[#9E732F]" />
          <span className="truncate">
            {kelurahan ? `Kel. ${kelurahan} · ` : ""}RT {business.rt || "00"}/RW{" "}
            {business.rw || "00"}
          </span>
        </div>

        <p className="text-sm text-[#5A4C52] mb-5 line-clamp-2 leading-relaxed">
          {business.description}
        </p>

        <div className="mt-auto pt-3.5 border-t border-[#DFD5C8] flex justify-between items-center gap-3">
          <span className="text-[#3D071B] font-bold text-sm tabular-nums truncate">
            {business.price ? business.price : "Mulai Rp 15.000"}
          </span>
          <a
            href={`https://wa.me/${business.whatsapp}?text=Halo, saya lihat usaha Anda di Bizga: ${business.name}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 bg-[#13573B] text-[#F8F4EE] px-4 py-2 rounded-lg text-xs font-semibold hover:bg-[#0C3B27] transition-colors whitespace-nowrap shrink-0"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Chat</span>
          </a>
        </div>
      </div>
    </motion.article>
  );
}
