import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../App";
import {
  Store,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  MessageCircle,
  CreditCard,
} from "lucide-react";
import { ADMIN_WHATSAPP } from "../constants";
import { cn, normalizeImageUrl } from "../lib/utils";
import {
  BILLING_SETTINGS_ID,
  BusinessBillingMap,
  DEFAULT_MONTHLY_PLATFORM_FEE,
  computeBusinessBillingInfo,
  formatBillingDate,
  formatRupiah,
} from "../lib/billingUtils";
import {
  getDeviceRegisteredIds,
  removeDeviceRegisteredId,
  setDeviceRegisteredIds,
} from "../lib/deviceRegistry";
import QRCode from "react-qr-code";
import { motion } from "motion/react";
import bizgaCatalogFallback from "../assets/images/bizga_catalog_fallback_1795938287217.jpg";

type AdminHistoryFilter = "all" | "pending" | "awaiting_payment" | "active" | "rejected";

export default function Riwayat() {
  const { isAdmin } = useAuth();
  const [businesses, setBusinesses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [qrisImage, setQrisImage] = useState<string | null>(null);
  const [selectedQris, setSelectedQris] = useState<string | null>(null);
  const [billingMap, setBillingMap] = useState<BusinessBillingMap>({});
  const [monthlyFee, setMonthlyFee] = useState(DEFAULT_MONTHLY_PLATFORM_FEE);
  const [adminWhatsapp, setAdminWhatsapp] = useState(ADMIN_WHATSAPP);
  const [statusFilter, setStatusFilter] = useState<AdminHistoryFilter>("all");
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    async function fetchRiwayat() {
      setLoading(true);
      if (isAdmin) {
        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) {
          console.error("Error fetching admin riwayat:", error);
        } else {
          setBusinesses(data || []);
        }
      } else {
        const deviceIds = getDeviceRegisteredIds();
        if (deviceIds.length === 0) {
          if (active) {
            setBusinesses([]);
            setLoading(false);
          }
          return;
        }

        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .in("id", deviceIds)
          .order("created_at", { ascending: false });

        if (!active) return;
        if (error) {
          console.error("Error fetching device riwayat:", error);
        } else {
          const liveRows = data || [];
          setBusinesses(liveRows);
          const existingIds = new Set(liveRows.map((b) => b.id));
          const pruned = deviceIds.filter((id) => existingIds.has(id));
          if (pruned.length !== deviceIds.length) {
            setDeviceRegisteredIds(pruned);
          }
        }
      }

      const { data: settingsRows } = await supabase.from("settings").select("*");
      if (!active) return;
      if (settingsRows) {
        const qrisRow = settingsRows.find((r) => r.id === "qris_image");
        if (qrisRow?.value?.url) {
          setQrisImage(qrisRow.value.url);
        }

        const adminRow = settingsRows.find((r) => r.id === "admin_settings");
        if (adminRow?.value) {
          if (
            typeof adminRow.value.monthlyFee === "number" &&
            adminRow.value.monthlyFee >= 0
          ) {
            setMonthlyFee(adminRow.value.monthlyFee);
          }
          if (adminRow.value.whatsapp) {
            const cleanWa = String(adminRow.value.whatsapp)
              .replace(/\D/g, "")
              .replace(/^0/, "62");
            if (cleanWa) setAdminWhatsapp(cleanWa);
          }
        }

        const billingRow = settingsRows.find(
          (r) => r.id === BILLING_SETTINGS_ID
        );
        if (billingRow?.value && typeof billingRow.value === "object") {
          setBillingMap(billingRow.value as BusinessBillingMap);
        }
      }

      setLoading(false);
    }

    fetchRiwayat();

    const channel = supabase
      .channel(
        `riwayat-businesses-${isAdmin ? "admin" : "device"}-${Math.random()
          .toString(36)
          .slice(2, 8)}`
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "businesses" },
        (payload) => {
          const deletedId = (payload.old as { id?: string })?.id;
          if (!deletedId) return;
          setBusinesses((prev) => prev.filter((b) => b.id !== deletedId));
          if (!isAdmin) {
            removeDeviceRegisteredId(deletedId);
          }
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "businesses" },
        (payload) => {
          const updatedId = (payload.new as { id?: string })?.id;
          if (!isAdmin && updatedId && !getDeviceRegisteredIds().includes(updatedId)) {
            return;
          }
          fetchRiwayat();
        }
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "businesses" },
        () => {
          if (isAdmin) {
            fetchRiwayat();
          }
        }
      )
      .subscribe();

    const handleStorageChange = () => {
      if (!isAdmin) {
        fetchRiwayat();
      }
    };
    window.addEventListener("storage", handleStorageChange);

    return () => {
      active = false;
      window.removeEventListener("storage", handleStorageChange);
      supabase.removeChannel(channel);
    };
  }, [isAdmin]);

  const displayedBusinesses = useMemo(() => {
    if (!isAdmin) {
      const ownedIds = new Set(getDeviceRegisteredIds());
      return businesses.filter((b) => ownedIds.has(b.id));
    }
    if (statusFilter === "all") return businesses;
    return businesses.filter((b) => b.status === statusFilter);
  }, [businesses, isAdmin, statusFilter]);

  if (loading) {
    return (
      <div className="min-h-screen pt-20 flex flex-col items-center justify-center bg-[#F8F4EE]">
        <div className="animate-spin rounded-full h-11 w-11 border-2 border-[#DFD5C8] border-t-[#5E0D2B]"></div>
        <p className="mt-4 text-sm text-[#685A60] font-medium">
          Memuat Riwayat...
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 min-h-screen">
      {/* Editorial Header */}
      <div className="mb-8 sm:mb-10 pb-6 border-b border-[#DFD5C8]">
        <p className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#9E732F] mb-2">
          {isAdmin ? "Arsip Pengelola · Semua Perangkat" : "Catatan Perangkat Ini"}
        </p>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1C1518] tracking-tight">
              Riwayat Pendaftaran
            </h1>
            <p className="text-sm text-[#685A60] mt-1.5 max-w-2xl leading-relaxed">
              {isAdmin
                ? "Menampilkan seluruh pendaftaran usaha dari semua perangkat warga."
                : "Hanya menampilkan usaha yang didaftarkan melalui perangkat (gadget) ini."}
            </p>
          </div>

          {isAdmin && businesses.length > 0 && (
            <div className="flex flex-wrap gap-1.5 p-1 bg-[#EFE8DD] border border-[#DFD5C8] rounded-xl shrink-0">
              {(
                [
                  { id: "all", label: `Semua (${businesses.length})` },
                  {
                    id: "pending",
                    label: `Menunggu (${
                      businesses.filter((b) => b.status === "pending").length
                    })`,
                  },
                  {
                    id: "awaiting_payment",
                    label: `Belum Bayar (${
                      businesses.filter((b) => b.status === "awaiting_payment")
                        .length
                    })`,
                  },
                  {
                    id: "active",
                    label: `Tayang (${
                      businesses.filter((b) => b.status === "active").length
                    })`,
                  },
                  {
                    id: "rejected",
                    label: `Ditolak (${
                      businesses.filter((b) => b.status === "rejected").length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap tabular-nums",
                    statusFilter === tab.id
                      ? "bg-[#5E0D2B] text-[#F8F4EE]"
                      : "text-[#46393E] hover:text-[#1C1518]"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {displayedBusinesses.length === 0 ? (
        <div className="bg-[#FFFEFC] rounded-xl p-8 sm:p-14 text-center border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 flex flex-col items-center shadow-[0_12px_36px_rgba(34,5,16,0.05)]">
          <div className="w-16 h-16 bg-[#F8F4EE] border border-[#DFD5C8] rounded-xl flex items-center justify-center mb-5 text-[#5E0D2B]">
            <Store className="w-7 h-7" />
          </div>
          <h3 className="font-serif text-2xl font-semibold text-[#1C1518] mb-2">
            Belum Ada Riwayat
          </h3>
          <p className="text-sm text-[#685A60] mb-7 max-w-md mx-auto leading-relaxed">
            {isAdmin
              ? "Belum ada pendaftaran usaha pada filter yang dipilih."
              : "Belum ada usaha yang didaftarkan dari perangkat ini. Pendaftaran dari perangkat lain tidak ditampilkan demi privasi."}
          </p>
          <Link
            to="/upload"
            className="px-7 py-3 bg-[#5E0D2B] text-[#F8F4EE] rounded-lg font-semibold text-sm tracking-wide shadow-[0_6px_18px_rgba(94,13,43,0.22)] hover:bg-[#3D071B] transition-all"
          >
            Daftarkan Usaha
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {displayedBusinesses.map((business, index) => (
            <motion.div
              key={business.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(index * 0.05, 0.2) }}
              className="bg-[#FFFEFC] border border-[#DFD5C8] ring-1 ring-[#C59B52]/12 rounded-xl overflow-hidden shadow-[0_8px_28px_rgba(34,5,16,0.05)] flex flex-col p-2"
            >
              <div className="relative aspect-[4/3] bg-[#EFE8DD] rounded-lg overflow-hidden">
                <img
                  src={normalizeImageUrl(business.photo_url) || bizgaCatalogFallback}
                  alt={business.name}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    if (e.currentTarget.src !== bizgaCatalogFallback) {
                      e.currentTarget.src = bizgaCatalogFallback;
                    }
                  }}
                />
              </div>

              <div className="p-4 sm:p-5 flex-1 flex flex-col">
                <div className="flex items-center justify-between gap-2 text-xs mb-2">
                  <span className="font-semibold tracking-wider uppercase text-[11px] text-[#9E732F]">
                    {business.category}
                  </span>
                  {business.status === "active" && (
                    <span className="inline-flex items-center gap-1 text-[#0F4730] font-semibold">
                      <CheckCircle className="w-3.5 h-3.5" /> Telah Tayang
                    </span>
                  )}
                  {business.status === "awaiting_payment" && (
                    <span className="inline-flex items-center gap-1 text-[#1B385D] font-semibold">
                      <Clock className="w-3.5 h-3.5" /> Menunggu Bayar
                    </span>
                  )}
                  {business.status === "pending" && (
                    <span className="inline-flex items-center gap-1 text-[#875D1D] font-semibold">
                      <Clock className="w-3.5 h-3.5" /> Menunggu Review
                    </span>
                  )}
                  {business.status === "rejected" && (
                    <span className="inline-flex items-center gap-1 text-[#992222] font-semibold">
                      <XCircle className="w-3.5 h-3.5" /> Ditolak / Revisi
                    </span>
                  )}
                </div>

                <h3 className="font-serif text-xl font-semibold text-[#1C1518] mb-1">
                  {business.name}
                </h3>

                {isAdmin && business.registrant_name && (
                  <p className="text-xs text-[#685A60] mb-2">
                    Pendaftar: {business.registrant_name}
                  </p>
                )}

                {business.status === "rejected" && business.rejection_reason && (
                  <div className="mt-2 mb-4 p-3 bg-[#FCF1F1] text-[#992222] rounded-lg text-xs border border-[#F7DADA]">
                    <span className="font-semibold block">Alasan Admin:</span>
                    {business.rejection_reason}
                  </div>
                )}

                {business.status === "awaiting_payment" && (
                  <div className="mt-3 mb-3 p-4 bg-[#EFF4F9] rounded-lg flex flex-col gap-3 border border-[#BCCFE5]">
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() =>
                          setSelectedQris(`Pembayaran Katalog ${business.name}`)
                        }
                        className="bg-white p-1.5 rounded-lg shrink-0 border border-[#DFD5C8] flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer"
                      >
                        {qrisImage ? (
                          <img
                            src={qrisImage}
                            alt="QRIS"
                            className="w-[56px] h-[56px] object-cover"
                          />
                        ) : (
                          <QRCode
                            value={`Pembayaran Katalog ${business.name}`}
                            size={56}
                          />
                        )}
                      </button>
                      <div>
                        <p className="text-xs font-semibold text-[#1B385D] mb-1 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />{" "}
                          Pembayaran Wajib
                        </p>
                        <p className="text-[11px] text-[#1B385D] font-semibold tabular-nums">
                          Disetujui Admin · {formatRupiah(monthlyFee)}
                        </p>
                        <p className="text-[11px] text-[#2F5482] leading-relaxed mt-1">
                          Scan QRIS lalu konfirmasi ke Admin agar usaha tayang.
                        </p>
                      </div>
                    </div>
                    <a
                      href={`https://wa.me/${adminWhatsapp}?text=${encodeURIComponent(
                        `Halo Admin, saya ingin konfirmasi pembayaran awal katalog untuk usaha ${business.name}`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full flex items-center justify-center gap-2 py-2 bg-[#13573B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B3624] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Konfirmasi via WhatsApp
                    </a>
                  </div>
                )}

                {business.status === "active" &&
                  (() => {
                    const billingRecord = billingMap[business.id];
                    const billing = computeBusinessBillingInfo({
                      approvedAt:
                        business.approved_at || billingRecord?.approvedAt,
                      createdAt: business.created_at,
                      lastPaymentDate:
                        business.last_payment_date ||
                        billingRecord?.lastPaymentDate,
                    });

                    if (billing.state === "paid") {
                      return (
                        <div className="mt-3 mb-3 p-3.5 bg-[#ECF6F0] rounded-lg border border-[#ACD8C2] space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-[#0F4730] flex items-center gap-1.5">
                              <CreditCard className="w-3.5 h-3.5" /> Platform
                              Aktif (Lunas)
                            </span>
                            <span className="text-[11px] font-semibold text-[#0B3624] tabular-nums">
                              {formatRupiah(monthlyFee)}/bln
                            </span>
                          </div>
                          <p className="text-[11px] text-[#0F4730] leading-relaxed">
                            Disetujui {formatBillingDate(billing.approvedAt)} ·
                            Tagihan berikutnya{" "}
                            <strong>
                              {formatBillingDate(billing.nextDueDate)}
                            </strong>
                          </p>
                        </div>
                      );
                    }

                    const isOverdue = billing.state === "overdue";
                    return (
                      <div
                        className={`mt-3 mb-3 p-4 rounded-lg flex flex-col gap-3 border ${
                          isOverdue
                            ? "bg-[#FCF1F1] border-[#F7DADA]"
                            : "bg-[#FBF7EF] border-[#E1C89B]"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            onClick={() =>
                              setSelectedQris(
                                `Tagihan Platform Bizga - ${business.name}`
                              )
                            }
                            className="bg-white p-1.5 rounded-lg shrink-0 border border-[#DFD5C8] flex items-center justify-center overflow-hidden hover:scale-105 transition-transform cursor-pointer"
                          >
                            {qrisImage ? (
                              <img
                                src={qrisImage}
                                alt="QRIS"
                                className="w-[56px] h-[56px] object-cover"
                              />
                            ) : (
                              <QRCode
                                value={`Tagihan Platform Bizga - ${business.name}`}
                                size={56}
                              />
                            )}
                          </button>
                          <div>
                            <p
                              className={`text-xs font-semibold mb-1 flex items-center gap-1 ${
                                isOverdue ? "text-[#992222]" : "text-[#875D1D]"
                              }`}
                            >
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />{" "}
                              {billing.statusLabel}
                            </p>
                            <p
                              className={`text-[11px] font-semibold tabular-nums ${
                                isOverdue ? "text-[#992222]" : "text-[#875D1D]"
                              }`}
                            >
                              Tagihan: {formatRupiah(monthlyFee)}
                            </p>
                            <p
                              className={`text-[11px] leading-relaxed mt-0.5 ${
                                isOverdue ? "text-[#992222]" : "text-[#46393E]"
                              }`}
                            >
                              Jatuh tempo tgl {billing.anchorDay} (
                              {formatBillingDate(billing.nextDueDate)}).
                            </p>
                          </div>
                        </div>
                        <a
                          href={`https://wa.me/${adminWhatsapp}?text=${encodeURIComponent(
                            `Halo Admin Bizga, saya ingin konfirmasi pembayaran platform bulanan (${formatRupiah(
                              monthlyFee
                            )}) untuk usaha *${business.name}* (jatuh tempo ${formatBillingDate(
                              billing.nextDueDate
                            )}).`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="w-full flex items-center justify-center gap-2 py-2 bg-[#13573B] text-white text-xs font-semibold rounded-lg hover:bg-[#0B3624] transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Konfirmasi via WhatsApp
                        </a>
                      </div>
                    );
                  })()}

                <div className="mt-auto pt-4 border-t border-[#DFD5C8] flex gap-2">
                  <button
                    onClick={() => navigate(`/upload?edit=${business.id}`)}
                    className="flex-1 py-2 text-center border border-[#5E0D2B] text-[#5E0D2B] text-xs font-semibold rounded-lg hover:bg-[#F8F4EE] transition-colors cursor-pointer"
                  >
                    Detail / Edit
                  </button>
                  {business.status === "active" && (
                    <Link
                      to={`/bisnis/${business.id}`}
                      className="flex-1 py-2 text-center bg-[#5E0D2B] text-[#F8F4EE] text-xs font-semibold rounded-lg hover:bg-[#3D071B] transition-colors"
                    >
                      Lihat Tayang
                    </Link>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* QR Modal */}
      {selectedQris && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#1C1518]/80 backdrop-blur-sm"
          onClick={() => setSelectedQris(null)}
        >
          <div
            className="relative max-w-sm w-full bg-[#F8F4EE] border border-[#DFD5C8] ring-1 ring-[#C59B52]/25 rounded-xl p-6 flex flex-col items-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedQris(null)}
              className="absolute top-4 right-4 p-2 rounded-full text-[#685A60] hover:bg-[#EFE8DD] transition-colors cursor-pointer"
              aria-label="Tutup QRIS"
            >
              <XCircle className="w-5 h-5" />
            </button>
            <h3 className="font-serif text-xl font-semibold text-[#1C1518] mb-4">
              Scan QRIS
            </h3>
            <div className="w-full aspect-square rounded-lg overflow-hidden bg-white flex items-center justify-center p-4 border border-[#DFD5C8]">
              {qrisImage ? (
                <img
                  src={qrisImage}
                  alt="QRIS"
                  className="w-full h-full object-contain"
                />
              ) : (
                <QRCode
                  value={selectedQris}
                  size={256}
                  className="w-full h-full"
                />
              )}
            </div>
            <p className="text-center text-xs text-[#685A60] mt-4 leading-relaxed">
              Silakan scan QRIS di atas menggunakan aplikasi m-Banking atau
              e-Wallet Anda.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
