import { useState, useEffect } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { Business, Review } from "../types";
import {
  MessageCircle,
  MapPin,
  Star,
  Clock,
  ChevronLeft,
  Share2,
  ShieldCheck,
  Navigation,
  Send,
  User,
  Maximize2,
  X,
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { cn, normalizeImageUrl } from "../lib/utils";
import ReactMarkdown from "react-markdown";
import { isBusinessOpen } from "../lib/businessUtils";
import { useAuth } from "../App";
import {
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsOpenUrl,
  extractBusinessKelurahan,
  extractCleanMapsUrl,
  isResolvableMapsUrl,
} from "../lib/locationUtils";
import { isBusinessOwnedByDevice } from "../lib/deviceRegistry";
import bizgaCatalogFallback from "../assets/images/bizga_catalog_fallback_1795938287217.jpg";

export default function BusinessDetail() {
  const { id } = useParams();
  const { user, isAdmin } = useAuth();
  const [business, setBusiness] = useState<Business | null>(null);
  const [resolvedMapsUrl, setResolvedMapsUrl] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [photoLightboxOpen, setPhotoLightboxOpen] = useState(false);

  // Review form state
  const [newReview, setNewReview] = useState({
    rating: 5,
    comment: "",
    userName: "",
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSuccess, setShowSuccess] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const showToast = (type: "success" | "error", message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 3200);
  };

  useEffect(() => {
    async function fetchDetail() {
      if (!id) return;
      setResolvedMapsUrl(null);
      try {
        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .eq("id", id)
          .single();

        if (error) throw error;
        if (data) {
          const isPubliclyActive = !data.status || data.status === "active";
          if (!isPubliclyActive && !isAdmin && !isBusinessOwnedByDevice(data.id)) {
            setBusiness(null);
            return;
          }

          const mappedBusiness: Business = {
            ...data,
            photoURL: data.photo_url,
            ownerId: data.owner_id,
            reviewCount: data.review_count,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
            jamBuka: data.jam_buka,
            jamTutup: data.jam_tutup,
            alamat: data.full_address,
            kelurahan: data.kelurahan ?? null,
            linkMaps: data.link_maps,
            latitude: typeof data.latitude === "number" ? data.latitude : null,
            longitude:
              typeof data.longitude === "number" ? data.longitude : null,
          };
          setBusiness(mappedBusiness);

          const cleanedMaps = extractCleanMapsUrl(mappedBusiness.linkMaps);
          if (cleanedMaps && isResolvableMapsUrl(cleanedMaps)) {
            fetch(`/api/maps/resolve?url=${encodeURIComponent(cleanedMaps)}`)
              .then((res) => (res.ok ? res.json() : null))
              .then((payload) => {
                if (!payload) return;
                if (typeof payload.coords === "string" && payload.coords) {
                  setResolvedMapsUrl(
                    `https://www.google.com/maps?q=${payload.coords}`
                  );
                } else if (typeof payload.resolvedUrl === "string") {
                  setResolvedMapsUrl(payload.resolvedUrl);
                }
              })
              .catch(() => {});
          }

          const { data: revData } = await supabase
            .from("reviews")
            .select("*")
            .eq("business_id", id)
            .order("created_at", { ascending: false })
            .limit(5);

          if (revData) {
            setReviews(
              revData.map(
                (r) =>
                  ({
                    ...r,
                    businessId: r.business_id,
                    userId: r.user_id,
                    userName: r.user_name,
                    createdAt: r.created_at,
                  } as Review)
              )
            );
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    fetchDetail();

    if (!id) return;
    const channel = supabase
      .channel(`public-detail-${id}-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "businesses",
          filter: `id=eq.${id}`,
        },
        () => {
          setBusiness(null);
          setReviews([]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, isAdmin]);

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !business) return;
    if (!newReview.comment.trim() || !newReview.userName.trim()) {
      showToast("error", "Mohon isi nama dan ulasan Anda.");
      return;
    }

    setIsSubmitting(true);
    try {
      const reviewData = {
        business_id: id,
        user_name: newReview.userName,
        rating: newReview.rating,
        comment: newReview.comment,
        user_id: user?.id || null,
        created_at: new Date().toISOString(),
      };

      const { data: insertedData, error } = await supabase
        .from("reviews")
        .insert([reviewData])
        .select()
        .single();

      if (error) throw error;

      try {
        const newCount = (business.reviewCount || 0) + 1;
        const newRating =
          (business.rating * (business.reviewCount || 0) + newReview.rating) /
          newCount;

        await supabase
          .from("businesses")
          .update({
            rating: Number(newRating.toFixed(1)),
            review_count: newCount,
          })
          .eq("id", id);

        setBusiness({
          ...business,
          rating: Number(newRating.toFixed(1)),
          reviewCount: newCount,
        });
      } catch (e) {
        console.warn("Could not update business stats, likely RLS restriction.", e);
      }

      const addedReview: Review = {
        id: insertedData?.id || Math.random().toString(),
        businessId: id,
        userName: newReview.userName,
        rating: newReview.rating,
        comment: newReview.comment,
        userId: user?.id || "guest",
        createdAt: new Date().toISOString(),
      };

      setReviews((prev) => [addedReview, ...prev]);
      setNewReview({ rating: 5, comment: "", userName: "" });
      setShowSuccess(true);
      setTimeout(() => setShowSuccess(false), 3000);
    } catch (err) {
      console.error("Submit Error:", err);
      showToast(
        "error",
        "Gagal mengirim ulasan. Pastikan koneksi & izin database aktif."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleShare = async () => {
    if (!business) return;
    const shareData = {
      title: business.name,
      text: `Cek ${business.name} di Katalog Duren Sawit!`,
      url: window.location.href,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        showToast("success", "Link usaha berhasil disalin ke clipboard!");
      }
    } catch (err) {
      console.error("Error sharing:", err);
    }
  };

  if (loading)
    return (
      <div className="flex h-[60vh] items-center justify-center bg-[#F8F4EE]">
        <div className="animate-spin rounded-full h-11 w-11 border-2 border-[#DFD5C8] border-t-[#5E0D2B]"></div>
      </div>
    );

  if (!business)
    return (
      <div className="p-12 text-center space-y-3 bg-[#F8F4EE]">
        <h2 className="font-serif text-2xl font-semibold text-[#1C1518]">
          Usaha tidak ditemukan.
        </h2>
        <Link
          to="/katalog"
          className="text-[#5E0D2B] font-semibold text-sm inline-block hover:underline"
        >
          Kembali ke Katalog
        </Link>
      </div>
    );

  const kelurahan = extractBusinessKelurahan(business);
  const bannerSrc = normalizeImageUrl(business.photoURL) || bizgaCatalogFallback;
  const mapEmbedUrl = buildGoogleMapsEmbedUrl({
    linkMaps: business.linkMaps,
    resolvedMapsUrl,
    latitude: business.latitude,
    longitude: business.longitude,
    name: business.name,
    alamat: business.alamat || business.address,
    kelurahan,
    rt: business.rt,
    rw: business.rw,
  });
  const mapOpenUrl = buildGoogleMapsOpenUrl({
    linkMaps: business.linkMaps,
    resolvedMapsUrl,
    latitude: business.latitude,
    longitude: business.longitude,
    name: business.name,
    alamat: business.alamat || business.address,
    kelurahan,
    rt: business.rt,
    rw: business.rw,
  });
  const isOpen = isBusinessOpen(business.jamBuka, business.jamTutup);

  return (
    <div className="pb-16 space-y-8 md:space-y-10 bg-[#F8F4EE]">
      {/* Header Photography Banner */}
      <div className="relative h-[34vh] sm:h-[44vh] md:h-[54vh] w-full overflow-hidden md:rounded-b-2xl bg-[#220510] border-b border-[#C59B52]/30">
        <img
          src={bannerSrc}
          referrerPolicy="no-referrer"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          onClick={() => setPhotoLightboxOpen(true)}
          className="w-full h-full object-cover object-center cursor-zoom-in"
          alt={business.name}
          onError={(e) => {
            if (e.currentTarget.src !== bizgaCatalogFallback) {
              e.currentTarget.src = bizgaCatalogFallback;
            }
          }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1C1518]/65 via-[#1C1518]/15 to-[#1C1518]/25"></div>
        <Link
          to="/katalog"
          className="absolute top-4 md:top-6 left-4 md:left-6 w-10 h-10 bg-[#1C1518]/50 backdrop-blur-md border border-[#EAD6AE]/30 rounded-lg flex items-center justify-center text-[#F8F4EE] hover:bg-[#1C1518]/75 transition-colors"
          aria-label="Kembali ke katalog"
        >
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <div className="absolute top-4 md:top-6 right-4 md:right-6 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPhotoLightboxOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1C1518]/55 backdrop-blur-md border border-[#EAD6AE]/30 rounded-lg text-[#F8F4EE] text-xs font-semibold hover:bg-[#1C1518]/80 transition-colors cursor-pointer"
            title="Lihat Foto HD Penuh"
          >
            <Maximize2 className="w-3.5 h-3.5 text-[#EAD6AE]" />
            <span>Foto HD</span>
          </button>
          <button
            onClick={handleShare}
            className="w-10 h-10 bg-[#1C1518]/55 backdrop-blur-md border border-[#EAD6AE]/30 rounded-lg flex items-center justify-center text-[#F8F4EE] hover:bg-[#1C1518]/80 transition-colors cursor-pointer"
            aria-label="Bagikan usaha"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Editorial Detail Card */}
      <div className="max-w-4xl mx-auto px-4 md:px-6 -mt-16 md:-mt-24 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-[#FFFEFC] rounded-xl p-6 md:p-9 shadow-[0_18px_48px_rgba(34,5,16,0.09)] border border-[#DFD5C8] ring-1 ring-[#C59B52]/20"
        >
          <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-7">
            <div className="space-y-3">
              {/* Unboxed Editorial Metadata */}
              <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold">
                <span className="tracking-[0.18em] uppercase text-[#9E732F]">
                  {business.category}
                </span>
                <span className="text-[#C59B52]" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1 text-[#3D071B]">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#9E732F]" />
                  Warga Terverifikasi
                </span>
              </div>

              <h1 className="font-serif text-3xl md:text-5xl font-semibold text-[#1C1518] leading-tight">
                {business.name}
              </h1>

              <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs md:text-sm text-[#5A4C52] font-medium pt-1">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#9E732F]" />
                  <span>
                    {kelurahan ? `Kel. ${kelurahan}, ` : ""}RT {business.rt}/RW{" "}
                    {business.rw}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <Star className="w-4 h-4 text-[#C59B52] fill-[#C59B52]" />
                  <span className="text-[#1C1518] font-semibold">
                    {business.rating}
                  </span>
                  <span className="text-[#685A60]">
                    ({business.reviewCount} ulasan)
                  </span>
                </div>
                <div className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-4 h-4 text-[#9E732F]" />
                  <span>
                    {business.jamBuka?.slice(0, 5)} –{" "}
                    {business.jamTutup?.slice(0, 5)}
                  </span>
                  <span aria-hidden="true" className="text-[#DFD5C8]">
                    ·
                  </span>
                  <span
                    className={cn(
                      "font-semibold",
                      isOpen ? "text-[#13573B]" : "text-[#A92828]"
                    )}
                  >
                    {isOpen ? "Sedang Buka" : "Tutup"}
                  </span>
                </div>
              </div>
            </div>

            <div className="w-full md:w-auto text-left md:text-right space-y-3 shrink-0">
              <div>
                <p className="text-[11px] uppercase tracking-[0.14em] text-[#685A60] font-semibold">
                  Kisaran Harga
                </p>
                <div className="text-2xl font-bold text-[#3D071B] tabular-nums mt-0.5">
                  {business.price ? business.price : "Mulai Rp 15.000"}
                </div>
              </div>
              <a
                href={`https://wa.me/${business.whatsapp}?text=Halo, saya lihat di Bizga: ${business.name}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full md:w-auto inline-flex items-center justify-center gap-2.5 bg-[#13573B] text-[#F8F4EE] px-6 md:px-7 py-3.5 rounded-lg font-semibold text-sm md:text-base hover:bg-[#0C3B27] transition-all shadow-[0_6px_18px_rgba(19,87,59,0.22)] whitespace-nowrap"
              >
                <MessageCircle className="w-5 h-5" />
                <span>Chat Tetangga</span>
              </a>
            </div>
          </div>

          <div className="flex items-center gap-3 my-7">
            <div className="h-px flex-1 bg-[#DFD5C8]" />
            <span className="w-1.5 h-1.5 rotate-45 bg-[#C59B52]" />
            <div className="h-px flex-1 bg-[#DFD5C8]" />
          </div>

          <div className="space-y-3">
            <h3 className="font-serif text-xl font-semibold text-[#1C1518]">
              Deskripsi Usaha
            </h3>
            <div className="prose prose-sm max-w-none text-[#46393E] leading-relaxed bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg p-5">
              <ReactMarkdown>{business.description}</ReactMarkdown>
            </div>
          </div>
        </motion.div>
      </div>

      {/* Reviews & Map */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-10">
        <section className="space-y-6">
          <div className="flex items-center justify-between pb-3 border-b border-[#DFD5C8]">
            <h2 className="font-serif text-2xl font-semibold text-[#1C1518]">
              Ulasan Tetangga
            </h2>
            <div className="flex items-center gap-1.5 text-[#1C1518] tabular-nums">
              <Star className="w-4 h-4 text-[#C59B52] fill-[#C59B52]" />
              <span className="font-semibold">{business.rating}</span>
              <span className="text-xs text-[#685A60]">
                ({business.reviewCount})
              </span>
            </div>
          </div>

          {/* Review Form */}
          <div className="bg-[#FFFEFC] p-6 rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 space-y-4">
            <h3 className="text-[11px] font-semibold text-[#9E732F] uppercase tracking-[0.18em]">
              Tulis Ulasan
            </h3>
            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#5A4C52]">
                  Nama Anda
                </label>
                <div className="relative">
                  <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7A6B71]" />
                  <input
                    type="text"
                    placeholder="Masukkan nama..."
                    value={newReview.userName}
                    onChange={(e) =>
                      setNewReview({ ...newReview, userName: e.target.value })
                    }
                    className="w-full pl-10 pr-4 py-2.5 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-sm focus:outline-none focus:border-[#5E0D2B]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#5A4C52]">
                  Rating
                </label>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewReview({ ...newReview, rating: star })}
                      className={cn(
                        "p-1 transition-transform hover:scale-110 cursor-pointer",
                        newReview.rating >= star
                          ? "text-[#C59B52]"
                          : "text-[#DFD5C8]"
                      )}
                    >
                      <Star
                        className={cn(
                          "w-6 h-6",
                          newReview.rating >= star ? "fill-current" : ""
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#5A4C52]">
                  Ulasan
                </label>
                <textarea
                  placeholder="Ceritakan pengalaman Anda..."
                  value={newReview.comment}
                  onChange={(e) =>
                    setNewReview({ ...newReview, comment: e.target.value })
                  }
                  rows={3}
                  className="w-full px-4 py-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-lg text-sm focus:outline-none focus:border-[#5E0D2B] resize-none"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full flex items-center justify-center gap-2 bg-[#5E0D2B] text-[#F8F4EE] py-3 rounded-lg font-semibold text-sm hover:bg-[#3D071B] transition-all disabled:opacity-50 cursor-pointer"
              >
                {isSubmitting ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                ) : (
                  <>
                    <Send className="w-4 h-4 text-[#EAD6AE]" />
                    <span>Kirim Ulasan</span>
                  </>
                )}
              </button>

              <AnimatePresence>
                {showSuccess && (
                  <motion.p
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="text-center text-xs font-semibold text-[#13573B]"
                  >
                    Ulasan berhasil dikirim! Terima kasih tetangga.
                  </motion.p>
                )}
              </AnimatePresence>
            </form>
          </div>

          {reviews.length > 0 ? (
            <div className="space-y-4">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="bg-[#FFFEFC] border border-[#DFD5C8] rounded-xl p-5 space-y-2.5"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h4 className="font-semibold text-[#1C1518] text-sm">
                        {rev.userName}
                      </h4>
                      <p className="text-[11px] text-[#685A60]">
                        {new Date(rev.createdAt).toLocaleDateString("id-ID", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 text-[#C59B52]">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={cn(
                            "w-3.5 h-3.5",
                            i < rev.rating ? "fill-current" : "text-[#DFD5C8]"
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-sm text-[#46393E] leading-relaxed">
                    "{rev.comment}"
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-[#FFFEFC] p-10 rounded-xl text-center border border-[#DFD5C8]">
              <p className="text-sm text-[#685A60]">
                Belum ada ulasan untuk usaha ini. Jadilah tetangga pertama yang
                memberi ulasan!
              </p>
            </div>
          )}
        </section>

        {/* Interactive Google Maps Pin */}
        <section className="space-y-6">
          <div className="pb-3 border-b border-[#DFD5C8]">
            <h2 className="font-serif text-2xl font-semibold text-[#1C1518]">
              Lokasi Usaha
            </h2>
          </div>
          <div className="bg-[#FFFEFC] rounded-xl overflow-hidden border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 flex flex-col">
            <div className="relative w-full h-72 md:h-80 bg-[#EFE8DD]">
              <iframe
                key={mapEmbedUrl}
                title={`Peta Lokasi ${business.name}`}
                src={mapEmbedUrl}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-full border-0"
                allowFullScreen
              />
            </div>
            <div className="p-5 bg-[#FFFEFC] border-t border-[#DFD5C8] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[#9E732F] text-[11px] font-semibold tracking-[0.14em] uppercase mb-1">
                  Alamat &amp; Lokasi
                </p>
                <p className="text-[#1C1518] font-semibold text-sm leading-snug">
                  {business.alamat || `RT ${business.rt}/RW ${business.rw}`}
                  {kelurahan ? `, Kel. ${kelurahan}` : ""}
                </p>
                {business.patokan && (
                  <p className="text-[#5A4C52] text-xs mt-1">
                    Patokan: {business.patokan}
                  </p>
                )}
              </div>
              <a
                href={mapOpenUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#F8F4EE] border border-[#DFD5C8] text-[#3D071B] rounded-lg text-xs font-semibold hover:border-[#C59B52] transition-colors shrink-0 whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 text-[#5E0D2B]" />
                <span>Buka Maps</span>
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Full-Resolution HD Photo Lightbox */}
      <AnimatePresence>
        {photoLightboxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPhotoLightboxOpen(false)}
            className="fixed inset-0 z-[100] bg-[#1C1518]/92 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <button
              type="button"
              onClick={() => setPhotoLightboxOpen(false)}
              className="absolute top-5 right-5 w-11 h-11 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Tutup pratinjau HD"
            >
              <X className="w-6 h-6" />
            </button>
            <img
              src={bannerSrc}
              alt={business.name}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-[95vw] max-h-[88vh] object-contain rounded-xl shadow-2xl border border-[#C59B52]/30"
            />
          </motion.div>
        )}
      </AnimatePresence>
      {/* Inline Toast Feedback */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className={cn(
              "fixed bottom-24 md:bottom-8 left-1/2 -translate-x-1/2 z-[110] px-5 py-3 rounded-xl shadow-xl border text-xs font-semibold flex items-center gap-2.5 max-w-[90vw]",
              toast.type === "success"
                ? "bg-[#13573B] text-[#F8F4EE] border-[#C59B52]/40"
                : "bg-[#5E0D2B] text-[#F8F4EE] border-[#C59B52]/40"
            )}
          >
            <span>{toast.message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
