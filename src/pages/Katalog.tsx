import { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Business } from "../types";
import { useCategories } from "../lib/useCategories";
import BusinessCard from "../components/BusinessCard";
import RegisterWAButton from "../components/RegisterWAButton";
import {
  Search,
  Filter,
  X,
  MapPin,
  SlidersHorizontal,
  RotateCcw,
} from "lucide-react";
import { cn } from "../lib/utils";
import {
  DUREN_SAWIT_AREAS,
  extractBusinessKelurahan,
  normalizeRtRw,
} from "../lib/locationUtils";

export default function Katalog() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allBusinesses, setAllBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const { categories } = useCategories();

  // Kelurahan & RT/RW filter states
  const [showRtRwFilter, setShowRtRwFilter] = useState(false);
  const [selectedKelurahan, setSelectedKelurahan] = useState<string>("");
  const [manualRt, setManualRt] = useState<string>("");
  const [manualRw, setManualRw] = useState<string>("");

  const categoryFilter = searchParams.get("cat") || "Semua";

  useEffect(() => {
    async function fetchBusinesses() {
      setLoading(true);
      try {
        let query = supabase
          .from("businesses")
          .select("*")
          .or("status.eq.active,status.is.null")
          .order("created_at", { ascending: false });

        if (categoryFilter !== "Semua") {
          query = query.eq("category", categoryFilter);
        }

        const { data, error } = await query;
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

        setAllBusinesses(docs);
      } catch (err) {
        console.error("Error fetching katalog:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchBusinesses();

    const channel = supabase
      .channel(
        `public-katalog-${categoryFilter}-${Math.random().toString(36).slice(2, 8)}`
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "businesses" },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (deletedId) {
            setAllBusinesses((prev) => prev.filter((b) => b.id !== deletedId));
          } else {
            fetchBusinesses();
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "businesses" },
        () => fetchBusinesses()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [categoryFilter]);

  const handleResetFilters = () => {
    setSelectedKelurahan("");
    setManualRt("");
    setManualRw("");
  };

  const handleCategoryClick = (cat: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (cat === "Semua") {
      nextParams.delete("cat");
    } else {
      nextParams.set("cat", cat);
    }
    setSearchParams(nextParams);
  };

  const availableRtRwPairs = useMemo(() => {
    const seen = new Set<string>();
    const pairs: { rt: string; rw: string }[] = [];

    for (const b of allBusinesses) {
      const rt = normalizeRtRw(b.rt);
      const rw = normalizeRtRw(b.rw);
      if (!rt && !rw) continue;
      const key = `${rt || "00"}/${rw || "00"}`;
      if (!seen.has(key)) {
        seen.add(key);
        pairs.push({ rt: rt || "", rw: rw || "" });
      }
    }
    return pairs.slice(0, 8);
  }, [allBusinesses]);

  const displayedBusinesses = useMemo(() => {
    const lowerQuery = searchQuery.trim().toLowerCase();
    const normRt = normalizeRtRw(manualRt);
    const normRw = normalizeRtRw(manualRw);
    const lowerKel = selectedKelurahan.trim().toLowerCase();

    return allBusinesses.filter((b) => {
      if (lowerQuery) {
        const matchesText =
          b.name.toLowerCase().includes(lowerQuery) ||
          (b.description || "").toLowerCase().includes(lowerQuery) ||
          b.category.toLowerCase().includes(lowerQuery) ||
          (b.alamat || "").toLowerCase().includes(lowerQuery) ||
          (b.address || "").toLowerCase().includes(lowerQuery) ||
          extractBusinessKelurahan(b).toLowerCase().includes(lowerQuery);
        if (!matchesText) return false;
      }

      if (normRt && normalizeRtRw(b.rt) !== normRt) return false;
      if (normRw && normalizeRtRw(b.rw) !== normRw) return false;

      if (lowerKel) {
        const bKel = extractBusinessKelurahan(b).toLowerCase();
        const combinedLocation = [bKel, b.alamat, b.address, b.patokan]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!combinedLocation.includes(lowerKel)) return false;
      }

      return true;
    });
  }, [allBusinesses, searchQuery, manualRt, manualRw, selectedKelurahan]);

  const hasLocationFilters = Boolean(
    selectedKelurahan.trim() || manualRt.trim() || manualRw.trim()
  );

  return (
    <div className="max-w-7xl mx-auto px-4 md:px-8 py-7 md:py-11 space-y-6 md:space-y-8">
      {/* Search Header */}
      <div className="space-y-5 md:space-y-6">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 md:gap-6 pb-5 border-b border-[#DFD5C8]">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-1.5">
              Direktori Bisnis Tetangga
            </p>
            <h1 className="font-serif text-3xl md:text-4xl font-semibold text-[#1C1518]">
              Katalog Duren Sawit
            </h1>
            <p className="text-xs md:text-sm text-[#5A4C52] mt-1">
              Temukan barang dan jasa terpercaya di sekitar lingkungan Anda.
            </p>
          </div>
          <RegisterWAButton
            showSubtext={false}
            className="w-full md:w-auto"
          />
        </div>

        {/* Search Input + Kelurahan Dropdown + RT/RW Filter */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[#7A6B71]" />
            <input
              type="text"
              placeholder="Cari nasi goreng, tukang pijat, atau kelurahan..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-10 py-3.5 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg focus:outline-none focus:border-[#5E0D2B] focus:ring-2 focus:ring-[#5E0D2B]/12 transition-all text-sm md:text-base text-[#1C1518] placeholder:text-[#7A6B71]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-[#7A6B71] hover:text-[#1C1518]"
                aria-label="Hapus pencarian"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1 md:w-56">
              <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#5E0D2B] pointer-events-none" />
              <select
                value={selectedKelurahan}
                onChange={(e) => setSelectedKelurahan(e.target.value)}
                aria-label="Filter Kelurahan"
                className="w-full pl-10 pr-4 py-3.5 bg-[#FFFEFC] border border-[#DFD5C8] rounded-lg text-sm font-semibold text-[#1C1518] focus:outline-none focus:border-[#5E0D2B] focus:ring-2 focus:ring-[#5E0D2B]/12 appearance-none cursor-pointer"
              >
                <option value="">Semua Kelurahan</option>
                {DUREN_SAWIT_AREAS.map((area) => (
                  <option key={area} value={area}>
                    Kel. {area}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setShowRtRwFilter((prev) => !prev)}
              className={cn(
                "inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-lg font-semibold text-sm transition-all border cursor-pointer whitespace-nowrap",
                showRtRwFilter || manualRt.trim() || manualRw.trim()
                  ? "bg-[#F4E9D5] text-[#3D071B] border-[#C59B52]"
                  : "bg-[#FFFEFC] text-[#5A4C52] border-[#DFD5C8] hover:border-[#C59B52]"
              )}
              title="Filter berdasarkan RT/RW"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>RT/RW</span>
            </button>
          </div>
        </div>

        {/* RT/RW Filter Panel */}
        {showRtRwFilter && (
          <div className="bg-[#FFFEFC] border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 rounded-xl p-4 md:p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#9E732F]" />
                <h3 className="text-sm font-semibold text-[#1C1518]">
                  Filter Berdasarkan RT / RW
                </h3>
              </div>
              {hasLocationFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#5A4C52] hover:text-[#5E0D2B] px-2.5 py-1 rounded-md bg-[#F8F4EE] border border-[#DFD5C8] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#5A4C52]">
                  Nomor RT
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 01"
                  value={manualRt}
                  onChange={(e) => setManualRt(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-sm font-medium focus:outline-none focus:border-[#5E0D2B]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#5A4C52]">
                  Nomor RW
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Contoh: 05"
                  value={manualRw}
                  onChange={(e) => setManualRw(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-sm font-medium focus:outline-none focus:border-[#5E0D2B]"
                />
              </div>
            </div>

            {availableRtRwPairs.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-xs text-[#685A60] font-medium mr-1">
                  Pilihan cepat RT/RW:
                </span>
                {availableRtRwPairs.map((pair) => {
                  const isActive =
                    normalizeRtRw(manualRt) === pair.rt &&
                    normalizeRtRw(manualRw) === pair.rw;
                  return (
                    <button
                      key={`${pair.rt}-${pair.rw}`}
                      type="button"
                      onClick={() => {
                        if (isActive) {
                          setManualRt("");
                          setManualRw("");
                        } else {
                          setManualRt(pair.rt);
                          setManualRw(pair.rw);
                        }
                      }}
                      className={cn(
                        "px-2.5 py-1 rounded-md text-xs font-semibold border transition-colors cursor-pointer tabular-nums",
                        isActive
                          ? "bg-[#5E0D2B] text-[#F8F4EE] border-[#5E0D2B]"
                          : "bg-[#F8F4EE] text-[#3D071B] border-[#DFD5C8] hover:border-[#C59B52]"
                      )}
                    >
                      RT {pair.rt || "00"}/RW {pair.rw || "00"}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filter Categories Horizontal */}
      <div className="sticky top-16 z-30 bg-[#F8F4EE]/94 backdrop-blur-md py-3.5 -mx-4 md:-mx-8 px-4 md:px-8 overflow-x-auto hide-scrollbar border-y border-[#DFD5C8]">
        <div className="flex gap-2 min-w-max">
          {["Semua", ...categories].map((cat) => (
            <button
              key={cat}
              onClick={() => handleCategoryClick(cat)}
              className={cn(
                "px-4 py-2 rounded-lg text-xs font-semibold transition-all border cursor-pointer whitespace-nowrap shrink-0",
                categoryFilter === cat
                  ? "bg-[#5E0D2B] text-[#F8F4EE] border-[#5E0D2B] shadow-xs"
                  : "bg-[#FFFEFC] text-[#5A4C52] border-[#DFD5C8] hover:border-[#C59B52] hover:text-[#1C1518]"
              )}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-[#EFE8DD] animate-pulse aspect-[4/5] rounded-xl border border-[#DFD5C8]"
            />
          ))}
        </div>
      ) : displayedBusinesses.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
          {displayedBusinesses.map((business, i) => (
            <BusinessCard key={business.id} business={business} index={i} />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 px-4 bg-[#FFFEFC] rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/15">
          <div className="w-16 h-16 bg-[#F8F4EE] border border-[#DFD5C8] rounded-xl flex items-center justify-center mx-auto mb-4">
            <Filter className="w-7 h-7 text-[#9E732F]" />
          </div>
          <h3 className="font-serif text-xl font-semibold text-[#1C1518]">
            Tidak ada usaha ditemukan
          </h3>
          <p className="text-sm text-[#5A4C52] max-w-md mx-auto mt-1">
            Coba gunakan kata kunci lain, ubah kategori, atau atur ulang filter
            kelurahan dan RT/RW Anda.
          </p>
          {hasLocationFilters && (
            <div className="mt-5">
              <button
                type="button"
                onClick={handleResetFilters}
                className="px-4 py-2 bg-[#F8F4EE] border border-[#DFD5C8] text-[#3D071B] rounded-lg text-xs font-semibold hover:border-[#C59B52] transition-colors cursor-pointer"
              >
                Reset Filter Wilayah
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
