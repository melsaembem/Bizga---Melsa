import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Business } from "../types";
import { useCategories } from "../lib/useCategories";
import BusinessCard from "../components/BusinessCard";
import { ArrowRight, Store } from "lucide-react";
import { motion } from "motion/react";
import heroArtisanImg from "../assets/images/hero_bizga_artisan_1795938287549.jpg";

export default function Home() {
  const [featured, setFeatured] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const { categories } = useCategories();

  useEffect(() => {
    async function fetchFeatured() {
      try {
        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .or("status.eq.active,status.is.null")
          .order("created_at", { ascending: false })
          .limit(6);

        if (error) throw error;

        const docs = (data || []).map(
          (item) =>
            ({
              ...item,
              photoURL: item.photo_url,
              ownerId: item.owner_id,
              reviewCount: item.review_count,
              createdAt: item.created_at,
              updatedAt: item.updated_at,
              jamBuka: item.jam_buka,
              jamTutup: item.jam_tutup,
              alamat: item.full_address,
              kelurahan: item.kelurahan ?? null,
              linkMaps: item.link_maps,
            } as Business)
        );

        setFeatured(docs);
      } catch (err) {
        console.error("Error fetching featured:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchFeatured();

    const channel = supabase
      .channel(`public-home-businesses-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "businesses" },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setFeatured((prev) => prev.filter((b) => b.id !== deletedId));
          } else {
            fetchFeatured();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "businesses" },
        () => fetchFeatured()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="bg-[#F8F4EE]">
      {/* Section 1: Classic Editorial Split Hero */}
      <section className="border-b border-[#DFD5C8] bg-gradient-to-b from-[#F8F4EE] via-[#F8F4EE] to-[#EFE8DD]/55">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-9 lg:gap-14 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35 }}
              className="lg:col-span-6 flex flex-col justify-center space-y-6"
            >
              <div className="flex items-center gap-3">
                <span className="w-1.5 h-1.5 rotate-45 bg-[#C59B52] shrink-0" />
                <p className="text-[11px] font-semibold text-[#9E732F] tracking-[0.2em] uppercase">
                  Duren Sawit · Jakarta Timur
                </p>
                <div className="h-px w-12 bg-[#DFD5C8]" />
              </div>

              <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.85rem] font-semibold text-[#1C1518] leading-[1.06] tracking-tight">
                Cari Jasa &amp; Produk{" "}
                <span className="italic text-[#5E0D2B] block sm:inline">
                  Tetangga Pilihan
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#5A4C52] max-w-xl leading-relaxed">
                Kurasi direktori kuliner rumahan, kriya lokal, hingga jasa
                terpercaya di lingkungan Duren Sawit. Tertata rapi dan terhubung
                langsung ke WhatsApp pemilik usaha.
              </p>

              {/* Classic Ornamental Hairline Rule */}
              <div className="flex items-center gap-3 max-w-xs pt-1">
                <div className="h-px flex-1 bg-[#DFD5C8]" />
                <span className="w-1.5 h-1.5 rotate-45 bg-[#C59B52]" />
                <div className="h-px flex-1 bg-[#DFD5C8]" />
              </div>

              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <Link
                  to="/katalog"
                  className="inline-flex items-center justify-center gap-2.5 bg-[#5E0D2B] text-[#F8F4EE] font-semibold text-sm tracking-wide px-7 py-3.5 rounded-lg border border-[#C59B52]/30 shadow-[0_10px_26px_rgba(34,5,16,0.2)] hover:bg-[#3D071B] transition-all whitespace-nowrap"
                >
                  <span>Jelajahi Katalog</span>
                  <ArrowRight className="w-4 h-4 text-[#EAD6AE]" />
                </Link>
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#FFFEFC] border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 text-[#3D071B] font-semibold text-sm hover:border-[#C59B52] transition-colors whitespace-nowrap"
                >
                  <span>Daftarkan Usaha</span>
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.4 }}
              className="lg:col-span-6"
            >
              {/* Museum Mat Frame */}
              <div className="h-full p-2.5 bg-[#FFFEFC] border border-[#DFD5C8] ring-1 ring-[#C59B52]/25 rounded-xl shadow-[0_22px_54px_rgba(34,5,16,0.12)]">
                <div className="relative h-64 sm:h-80 lg:h-full min-h-[290px] lg:min-h-[410px] rounded-lg overflow-hidden bg-[#220510]">
                  <img
                    src={heroArtisanImg}
                    alt="Etalase usaha warga dan kuliner lokal Duren Sawit"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#1C1518]/82 via-[#1C1518]/18 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 text-[#F8F4EE]">
                    <p className="text-[10px] font-semibold tracking-[0.22em] text-[#EAD6AE] uppercase">
                      Komunitas UMKM Duren Sawit
                    </p>
                    <p className="font-serif text-lg sm:text-xl italic font-medium leading-snug mt-1">
                      Kualitas lokal, pelayanan tulus langsung dari tetangga.
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="max-w-7xl mx-auto px-4 md:px-8 py-12 sm:py-16 space-y-16 sm:space-y-20">
        {/* Section 2: Categories */}
        <section>
          <div className="flex justify-between items-end mb-7 pb-4 border-b border-[#DFD5C8]">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-1.5">
                01 · Eksplorasi Direktori
              </p>
              <h2 className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1518]">
                Kategori Pilihan
              </h2>
            </div>
            <Link
              to="/katalog"
              className="text-[#5E0D2B] font-semibold text-xs md:text-sm inline-flex items-center gap-1.5 hover:text-[#3D071B] group whitespace-nowrap shrink-0"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-4 h-4 text-[#9E732F] group-hover:translate-x-0.5 transition-transform" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5 sm:gap-4">
            {categories.map((cat) => (
              <Link
                key={cat}
                to={`/katalog?cat=${encodeURIComponent(cat)}`}
                className="bg-[#FFFEFC] p-5 rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/12 flex flex-col items-start gap-3.5 hover:border-[#C59B52] hover:shadow-[0_10px_28px_rgba(34,5,16,0.07)] transition-all group"
              >
                <div className="w-10 h-10 rounded-lg bg-[#F8F4EE] border border-[#DFD5C8] flex items-center justify-center text-[#5E0D2B] group-hover:bg-[#5E0D2B] group-hover:text-[#EAD6AE] group-hover:border-[#5E0D2B] transition-colors">
                  <Store className="w-4 h-4" />
                </div>
                <span className="font-serif text-base font-semibold text-[#1C1518] group-hover:text-[#5E0D2B] transition-colors line-clamp-1">
                  {cat}
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Section 3: Featured Businesses */}
        <section>
          <div className="flex justify-between items-end mb-7 pb-4 border-b border-[#DFD5C8]">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-1.5">
                02 · Etalase Terkini
              </p>
              <h2 className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1518]">
                Usaha Baru Bergabung
              </h2>
            </div>
            <Link
              to="/katalog"
              className="text-[#5E0D2B] font-semibold text-xs md:text-sm inline-flex items-center gap-1.5 hover:text-[#3D071B] whitespace-nowrap shrink-0"
            >
              <span>Semua Katalog</span>
              <ArrowRight className="w-4 h-4 text-[#9E732F]" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="bg-[#EFE8DD] animate-pulse aspect-[4/5] rounded-xl border border-[#DFD5C8]"
                />
              ))}
            </div>
          ) : featured.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
              {featured.map((b, i) => (
                <BusinessCard key={b.id} business={b} index={i} />
              ))}
            </div>
          ) : (
            <div className="text-center py-14 bg-[#FFFEFC] rounded-xl border border-[#DFD5C8]">
              <p className="text-[#685A60] font-medium">
                Belum ada usaha terdaftar di wilayah ini.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
