import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Building2,
  Tag,
  MessageSquare,
  Eye,
  ArrowRight,
  ExternalLink,
  Edit,
  PlusCircle,
  Pencil,
  Trash2,
  Star,
  Clock,
  Store,
  CheckCircle,
  XCircle,
  CreditCard,
  FileSpreadsheet,
} from "lucide-react";
import { Business } from "../../types";
import { cn, normalizeImageUrl } from "../../lib/utils";
import { extractBusinessKelurahan } from "../../lib/locationUtils";
import {
  BusinessBillingMap,
  computeBusinessBillingInfo,
  formatBillingDate,
  formatRupiah,
} from "../../lib/billingUtils";
import { AdminActivityItem, ReviewWithBusiness } from "./adminTypes";

interface DashboardOverviewProps {
  businesses: Business[];
  categories: string[];
  reviews: ReviewWithBusiness[];
  loading: boolean;
  sessionActivities: AdminActivityItem[];
  billingMap: BusinessBillingMap;
  monthlyFee: number;
  unreadUpdatesCount?: number;
  onViewAllBusinesses: () => void;
  onGoToPending: () => void;
  onGoToDueBills: () => void;
  onMarkAllUpdatesRead?: () => void;
  onApproveBusiness: (b: Business) => void;
  onRejectBusiness: (b: Business) => void;
  onDownloadExcel?: () => void;
}

const DONUT_COLORS = [
  "#5E0D2B",
  "#9E732F",
  "#A23A5C",
  "#C59B52",
  "#3D071B",
  "#D9B87E",
  "#7D4256",
];

function formatShortDate(dateStr?: string): string {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatActivityTime(dateStr?: string): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getStatusMeta(status?: string): { label: string; className: string } {
  switch (status) {
    case "active":
      return { label: "Aktif", className: "text-[#15803D] bg-[#F0FDF4]" };
    case "pending":
      return { label: "Menunggu", className: "text-[#B45309] bg-[#FFFBEB]" };
    case "awaiting_payment":
      return {
        label: "Menunggu Bayar",
        className: "text-[#1D4ED8] bg-[#EFF6FF]",
      };
    case "rejected":
      return { label: "Ditolak", className: "text-[#B91C1C] bg-[#FEF2F2]" };
    case "archived":
      return { label: "Arsip", className: "text-[#89818B] bg-[#F4F1F4]" };
    default:
      return { label: "Aktif", className: "text-[#15803D] bg-[#F0FDF4]" };
  }
}

export default function DashboardOverview({
  businesses,
  categories,
  reviews,
  loading,
  sessionActivities,
  billingMap,
  monthlyFee,
  unreadUpdatesCount = 0,
  onViewAllBusinesses,
  onGoToPending,
  onGoToDueBills,
  onMarkAllUpdatesRead,
  onApproveBusiness,
  onRejectBusiness,
  onDownloadExcel,
}: DashboardOverviewProps) {
  const [hoveredMonthKey, setHoveredMonthKey] = useState<string | null>(null);
  const [hoveredCatIndex, setHoveredCatIndex] = useState<number | null>(null);

  const pendingBusinessesCount = useMemo(
    () => businesses.filter((b) => b.status === "pending").length,
    [businesses]
  );

  const awaitingPaymentCount = useMemo(
    () => businesses.filter((b) => b.status === "awaiting_payment").length,
    [businesses]
  );

  const monthlyDueCount = useMemo(() => {
    return businesses.filter((b) => {
      if (b.status !== "active") return false;
      const record = billingMap[b.id];
      const info = computeBusinessBillingInfo({
        approvedAt: b.approved_at || record?.approvedAt,
        createdAt: b.createdAt,
        lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
      });
      return info.state === "due_soon" || info.state === "overdue";
    }).length;
  }, [businesses, billingMap]);

  const paymentActionCount = awaitingPaymentCount + monthlyDueCount;

  // Check if real visit tracking data exists in the database records
  const totalVisitsInfo = useMemo(() => {
    let hasTrackingField = false;
    let total = 0;

    for (const b of businesses as Array<
      Business & { views?: number; visit_count?: number; visits?: number }
    >) {
      const val =
        typeof b.views === "number"
          ? b.views
          : typeof b.visit_count === "number"
          ? b.visit_count
          : typeof b.visits === "number"
          ? b.visits
          : null;

      if (val !== null && Number.isFinite(val)) {
        hasTrackingField = true;
        total += val;
      }
    }

    return { hasTrackingField, total };
  }, [businesses]);

  // A. Monthly Business Growth (6 months derived from real createdAt timestamps)
  const monthlyGrowth = useMemo(() => {
    const validDates = businesses
      .map((b) => new Date(b.createdAt))
      .filter((d) => !Number.isNaN(d.getTime()))
      .sort((a, b) => a.getTime() - b.getTime());

    const anchorDate =
      validDates.length > 0 ? validDates[validDates.length - 1] : new Date();

    const months: { key: string; label: string; count: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth() - i,
        1
      );
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;
      const label = d.toLocaleDateString("id-ID", { month: "short" });
      months.push({ key, label, count: 0 });
    }

    const monthMap = new Map(months.map((m) => [m.key, m]));
    for (const b of businesses) {
      const d = new Date(b.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}`;
      const bucket = monthMap.get(key);
      if (bucket) {
        bucket.count += 1;
      }
    }

    const maxCount = Math.max(...months.map((m) => m.count), 1);
    return { months, maxCount };
  }, [businesses]);

  // B. Category Distribution (real counts for Donut Chart)
  const categoryBreakdown = useMemo(() => {
    const countsMap = new Map<string, number>();
    for (const cat of categories) {
      countsMap.set(cat, 0);
    }
    for (const b of businesses) {
      const cat = b.category || "Lainnya";
      countsMap.set(cat, (countsMap.get(cat) || 0) + 1);
    }

    const entries = Array.from(countsMap.entries())
      .map(([name, count], idx) => ({
        name,
        count,
        color: DONUT_COLORS[idx % DONUT_COLORS.length],
      }))
      .filter((e) => e.count > 0 || businesses.length === 0)
      .sort((a, b) => b.count - a.count);

    const total = businesses.length;
    return { entries, total };
  }, [businesses, categories]);

  // Donut SVG geometry
  const donutSegments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    const total = categoryBreakdown.total;
    if (total === 0) return [];

    let cumulativeOffset = 0;
    return categoryBreakdown.entries.map((entry, idx) => {
      const fraction = entry.count / total;
      const dashLength = fraction * circumference;
      const segment = {
        ...entry,
        idx,
        radius,
        circumference,
        dashArray: `${dashLength} ${circumference - dashLength}`,
        dashOffset: -cumulativeOffset,
        percent: Math.round(fraction * 100),
      };
      cumulativeOffset += dashLength;
      return segment;
    });
  }, [categoryBreakdown]);

  // Latest 5 businesses
  const latestBusinesses = useMemo(() => {
    return [...businesses]
      .sort((a, b) => {
        const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      })
      .slice(0, 5);
  }, [businesses]);

  // Real Recent Activities from database timestamps + real in-session admin actions
  const recentActivities = useMemo(() => {
    const dbActivities: AdminActivityItem[] = [];

    for (const b of businesses) {
      if (b.createdAt) {
        dbActivities.push({
          id: `biz-create-${b.id}`,
          type: "create",
          title: "Usaha baru ditambahkan",
          detail: b.name,
          timestamp: b.createdAt,
        });
      }

      if (b.updatedAt && b.createdAt) {
        const createdMs = new Date(b.createdAt).getTime();
        const updatedMs = new Date(b.updatedAt).getTime();
        if (
          Number.isFinite(createdMs) &&
          Number.isFinite(updatedMs) &&
          updatedMs - createdMs > 120000
        ) {
          dbActivities.push({
            id: `biz-update-${b.id}`,
            type: "update",
            title: "Informasi usaha diperbarui",
            detail: b.name,
            timestamp: b.updatedAt,
          });
        }
      }
    }

    for (const r of reviews) {
      if (r.createdAt) {
        dbActivities.push({
          id: `rev-${r.id}`,
          type: "review",
          title: `Ulasan baru (${r.rating}★)`,
          detail: `${r.userName} · ${r.businessName || "Usaha"}`,
          timestamp: r.createdAt,
        });
      }
    }

    const combined = [...sessionActivities, ...dbActivities];
    const seenIds = new Set<string>();
    const deduped = combined.filter((item) => {
      if (seenIds.has(item.id)) return false;
      seenIds.add(item.id);
      return true;
    });

    return deduped
      .sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
      })
      .slice(0, 6);
  }, [businesses, reviews, sessionActivities]);

  return (
    <div className="space-y-6 md:space-y-8">
      {/* Greeting Banner */}
      <section className="bg-[#FFFEFC] rounded-xl border border-[#DFD5C8] ring-1 ring-[#C59B52]/15 p-6 md:p-7 shadow-[0_4px_20px_rgba(34,5,16,0.04)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl md:text-3xl font-semibold text-[#1C1518] tracking-tight">
            Selamat Datang, Admin Bizga!
          </h2>
          <p className="text-sm text-[#5A4C52] mt-1.5 max-w-2xl leading-relaxed">
            Kelola persetujuan usaha warga Duren Sawit serta pantau tagihan
            platform bulanan ({formatRupiah(monthlyFee)}/bulan) melalui
            dashboard Bizga.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {pendingBusinessesCount > 0 && (
            <button
              type="button"
              onClick={onGoToPending}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] text-xs font-bold hover:bg-[#FEF3C7] transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4" />
              <span>{pendingBusinessesCount} Menunggu Persetujuan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {paymentActionCount > 0 && (
            <button
              type="button"
              onClick={onGoToDueBills}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5E8EC] border border-[#E4C9D2] text-[#5E0D2B] text-xs font-bold hover:bg-[#EDD8DF] transition-colors cursor-pointer"
            >
              <CreditCard className="w-4 h-4" />
              <span>
                {awaitingPaymentCount > 0 && monthlyDueCount > 0
                  ? `${awaitingPaymentCount} Belum Bayar & ${monthlyDueCount} Jatuh Tempo`
                  : awaitingPaymentCount > 0
                  ? `${awaitingPaymentCount} Disetujui · Belum Bayar`
                  : `${monthlyDueCount} Tagihan Jatuh Tempo`}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
          {unreadUpdatesCount > 0 && (
            <button
              type="button"
              onClick={() => onMarkAllUpdatesRead?.()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4ED8] text-xs font-bold hover:bg-[#DBEAFE] transition-colors cursor-pointer"
              title="Klik untuk menandai semua update sudah terbaca"
            >
              <Pencil className="w-4 h-4" />
              <span>{unreadUpdatesCount} Update Belum Terbaca</span>
              <CheckCircle className="w-3.5 h-3.5" />
            </button>
          )}
          {onDownloadExcel && (
            <button
              type="button"
              onClick={onDownloadExcel}
              disabled={loading || businesses.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#13573B] text-[#F8F4EE] border border-[#C59B52]/30 text-xs font-semibold hover:bg-[#0C3B27] transition-colors cursor-pointer disabled:opacity-50"
              title="Download seluruh data usaha dalam format Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#EAD6AE]" />
              <span>Download Excel</span>
            </button>
          )}
        </div>
      </section>

      {/* 4 KPI Stat Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-5">
        {/* Card 1: Total Usaha */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] hover:border-[#E9A8C6] transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#89818B]">
                Total Usaha
              </p>
              <p className="text-2xl md:text-3xl font-extrabold text-[#29232A] tabular-nums">
                {loading ? "—" : businesses.length}
              </p>
              <p className="text-[11px] text-[#89818B]">
                {businesses.filter((b) => b.status === "active").length} aktif
                di katalog
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Card 2: Kategori Usaha */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] hover:border-[#E9A8C6] transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#89818B]">
                Kategori Usaha
              </p>
              <p className="text-2xl md:text-3xl font-extrabold text-[#29232A] tabular-nums">
                {categories.length}
              </p>
              <p className="text-[11px] text-[#89818B]">
                Kategori aktif direktori
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Card 3: Total Ulasan */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] hover:border-[#E9A8C6] transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#89818B]">
                Total Ulasan
              </p>
              <p className="text-2xl md:text-3xl font-extrabold text-[#29232A] tabular-nums">
                {loading ? "—" : reviews.length}
              </p>
              <p className="text-[11px] text-[#89818B]">
                Ulasan pengunjung tersimpan
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0">
              <MessageSquare className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Card 4: Total Kunjungan */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] hover:border-[#E9A8C6] transition-colors">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#89818B]">
                Total Kunjungan
              </p>
              {totalVisitsInfo.hasTrackingField ? (
                <>
                  <p className="text-2xl md:text-3xl font-extrabold text-[#29232A] tabular-nums">
                    {totalVisitsInfo.total.toLocaleString("id-ID")}
                  </p>
                  <p className="text-[11px] text-[#89818B]">
                    Kunjungan profil usaha
                  </p>
                </>
              ) : (
                <>
                  <p className="text-lg md:text-xl font-bold text-[#29232A] pt-1">
                    Belum tersedia
                  </p>
                  <p className="text-[11px] text-[#89818B]">
                    Tracking kunjungan belum aktif
                  </p>
                </>
              )}
            </div>
            <div className="w-11 h-11 rounded-xl bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0">
              <Eye className="w-5 h-5" />
            </div>
          </div>
        </div>
      </section>

      {/* 2 Charts: Pertumbuhan Usaha & Kategori Usaha */}
      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5 md:gap-6">
        {/* A. Grafik Pertumbuhan Usaha */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-6 shadow-[0_2px_10px_rgba(41,35,42,0.03)] flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h3 className="text-base font-bold text-[#29232A]">
                Pertumbuhan Usaha
              </h3>
              <p className="text-xs text-[#89818B] mt-0.5">
                Jumlah usaha baru per bulan berdasarkan tanggal pendaftaran
              </p>
            </div>
            <span className="text-xs font-semibold text-[#B8175A] bg-[#FFF2F7] px-2.5 py-1 rounded-lg tabular-nums shrink-0">
              6 Bulan
            </span>
          </div>

          {businesses.length === 0 ? (
            <div className="flex-1 min-h-[200px] flex items-center justify-center text-xs text-[#89818B]">
              Belum ada data usaha untuk ditampilkan.
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-end pt-4">
              <div className="grid grid-cols-6 gap-3 items-end h-44 border-b border-[#EFE9EE] pb-3">
                {monthlyGrowth.months.map((m) => {
                  const heightPct = Math.max(
                    8,
                    Math.round((m.count / monthlyGrowth.maxCount) * 100)
                  );
                  const isHovered = hoveredMonthKey === m.key;

                  return (
                    <div
                      key={m.key}
                      onMouseEnter={() => setHoveredMonthKey(m.key)}
                      onMouseLeave={() => setHoveredMonthKey(null)}
                      className="flex flex-col items-center justify-end h-full gap-2 group"
                    >
                      <span
                        className={cn(
                          "text-xs font-bold tabular-nums transition-colors",
                          m.count > 0 || isHovered
                            ? "text-[#B8175A]"
                            : "text-[#89818B]"
                        )}
                      >
                        {m.count}
                      </span>
                      <div className="w-full max-w-[40px] flex-1 flex items-end">
                        <div
                          style={{
                            height: m.count === 0 ? "6px" : `${heightPct}%`,
                          }}
                          className={cn(
                            "w-full rounded-t-lg transition-all duration-200",
                            m.count === 0
                              ? "bg-[#EFE8DD]"
                              : isHovered
                              ? "bg-[#5E0D2B]"
                              : "bg-[#C59B52]"
                          )}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="grid grid-cols-6 gap-3 pt-2.5">
                {monthlyGrowth.months.map((m) => (
                  <span
                    key={m.key}
                    className="text-center text-[11px] font-medium text-[#89818B]"
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* B. Grafik Kategori Usaha (Donut Chart) */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] p-6 shadow-[0_2px_10px_rgba(41,35,42,0.03)] flex flex-col">
          <div className="mb-6">
            <h3 className="text-base font-bold text-[#29232A]">
              Kategori Usaha
            </h3>
            <p className="text-xs text-[#89818B] mt-0.5">
              Distribusi usaha warga berdasarkan kategori
            </p>
          </div>

          {categoryBreakdown.total === 0 ? (
            <div className="flex-1 min-h-[200px] flex items-center justify-center text-xs text-[#89818B]">
              Belum ada data kategori usaha untuk ditampilkan.
            </div>
          ) : (
            <div className="flex-1 flex flex-col sm:flex-row items-center gap-6">
              {/* Donut SVG */}
              <div className="relative w-40 h-40 shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 140 140"
                  className="w-full h-full -rotate-90"
                  aria-label="Grafik donat kategori usaha"
                >
                  <circle
                    cx="70"
                    cy="70"
                    r="56"
                    fill="none"
                    stroke="#FAF9FB"
                    strokeWidth="18"
                  />
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.name}
                      cx="70"
                      cy="70"
                      r={seg.radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={hoveredCatIndex === seg.idx ? 21 : 18}
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      className="transition-all duration-200 cursor-pointer"
                      onMouseEnter={() => setHoveredCatIndex(seg.idx)}
                      onMouseLeave={() => setHoveredCatIndex(null)}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                  <span className="text-2xl font-extrabold text-[#29232A] tabular-nums leading-none">
                    {hoveredCatIndex !== null && donutSegments[hoveredCatIndex]
                      ? donutSegments[hoveredCatIndex].count
                      : categoryBreakdown.total}
                  </span>
                  <span className="text-[11px] font-medium text-[#89818B] mt-1 max-w-[84px] truncate px-1">
                    {hoveredCatIndex !== null && donutSegments[hoveredCatIndex]
                      ? donutSegments[hoveredCatIndex].name
                      : "Total Usaha"}
                  </span>
                </div>
              </div>

              {/* Legend */}
              <div className="flex-1 w-full space-y-2.5">
                {donutSegments.map((seg) => (
                  <div
                    key={seg.name}
                    onMouseEnter={() => setHoveredCatIndex(seg.idx)}
                    onMouseLeave={() => setHoveredCatIndex(null)}
                    className={cn(
                      "flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-lg transition-colors cursor-default",
                      hoveredCatIndex === seg.idx && "bg-[#FFF2F7]"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: seg.color }}
                      />
                      <span className="text-xs font-medium text-[#29232A] truncate">
                        {seg.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs tabular-nums shrink-0">
                      <span className="font-bold text-[#29232A]">
                        {seg.count}
                      </span>
                      <span className="text-[#89818B] w-9 text-right">
                        {seg.percent}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Bottom Row: Usaha Terbaru + Aktivitas Terbaru */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-5 md:gap-6 items-start">
        {/* Usaha Terbaru (Max 5) */}
        <div className="xl:col-span-2 bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFE9EE] flex items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#29232A]">
                Usaha Terbaru
              </h3>
              <p className="text-xs text-[#89818B]">
                Maksimal 5 usaha yang paling baru terdaftar
              </p>
            </div>
            <button
              type="button"
              onClick={onViewAllBusinesses}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B8175A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Lihat Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#EFE9EE] text-[11px] font-semibold text-[#89818B] bg-[#FAF9FB]">
                  <th className="px-5 py-3">Usaha</th>
                  <th className="px-4 py-3">Kategori</th>
                  <th className="px-4 py-3">RT/RW</th>
                  <th className="px-4 py-3">Tanggal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFE9EE]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-[#89818B]"
                    >
                      Memuat daftar usaha terbaru...
                    </td>
                  </tr>
                ) : latestBusinesses.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-5 py-12 text-center text-xs text-[#89818B]"
                    >
                      Belum ada usaha terdaftar di database.
                    </td>
                  </tr>
                ) : (
                  latestBusinesses.map((b) => {
                    const statusMeta = getStatusMeta(b.status);
                    return (
                      <tr
                        key={b.id}
                        className="hover:bg-[#FAF9FB] transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3 min-w-[160px]">
                            <div className="w-9 h-9 rounded-lg overflow-hidden bg-[#FFF2F7] flex items-center justify-center shrink-0 border border-[#EFE9EE]">
                              {b.photoURL ? (
                                <img
                                  src={normalizeImageUrl(b.photoURL)}
                                  alt={b.name}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                  onError={(e) => {
                                    e.currentTarget.style.display = "none";
                                  }}
                                />
                              ) : (
                                <Store className="w-4 h-4 text-[#B8175A]" />
                              )}
                            </div>
                            <span className="font-semibold text-sm text-[#29232A] truncate max-w-[180px]">
                              {b.name}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#89818B] whitespace-nowrap">
                          {b.category}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#29232A] font-medium tabular-nums whitespace-nowrap">
                          {(() => {
                            const kel = extractBusinessKelurahan(b);
                            return kel
                              ? `Kel. ${kel} · RT ${b.rt || "00"}/RW ${b.rw || "00"}`
                              : `RT ${b.rt || "00"}/RW ${b.rw || "00"}`;
                          })()}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#89818B] tabular-nums whitespace-nowrap">
                          {formatShortDate(b.createdAt)}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {(() => {
                            const billing =
                              b.status === "active"
                                ? computeBusinessBillingInfo({
                                    approvedAt:
                                      b.approved_at ||
                                      billingMap[b.id]?.approvedAt,
                                    createdAt: b.createdAt,
                                    lastPaymentDate:
                                      b.last_payment_date ||
                                      billingMap[b.id]?.lastPaymentDate,
                                  })
                                : null;
                            return (
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={cn(
                                    "inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold",
                                    statusMeta.className
                                  )}
                                >
                                  {statusMeta.label}
                                </span>
                                {billing && billing.nextDueDate && (
                                  <span
                                    className={cn(
                                      "text-[10px] font-medium tabular-nums",
                                      billing.state === "overdue"
                                        ? "text-[#B91C1C]"
                                        : billing.state === "due_soon"
                                        ? "text-[#B45309]"
                                        : "text-[#89818B]"
                                    )}
                                  >
                                    Tagihan: {formatBillingDate(billing.nextDueDate)}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {b.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onApproveBusiness(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-[11px] font-bold transition-colors cursor-pointer"
                                  title="Setujui (Lanjut ke Pembayaran)"
                                >
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onRejectBusiness(b)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] text-[11px] font-bold transition-colors cursor-pointer"
                                  title="Tolak Usaha"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Tolak
                                </button>
                              </>
                            )}
                            {b.status === "awaiting_payment" && (
                              <button
                                type="button"
                                onClick={onGoToDueBills}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-[11px] font-bold transition-colors cursor-pointer"
                                title="Verifikasi Pembayaran di Menu Pembayaran"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Pembayaran
                              </button>
                            )}
                            <Link
                              to={`/admin/edit/${b.id}`}
                              className="p-1.5 rounded-lg text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] transition-colors"
                              title="Edit usaha"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </Link>
                            <Link
                              to={`/bisnis/${b.id}`}
                              className="p-1.5 rounded-lg text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] transition-colors"
                              title="Lihat profil usaha"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Aktivitas Terbaru */}
        <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#EFE9EE]">
            <h3 className="text-base font-bold text-[#29232A]">
              Aktivitas Terbaru
            </h3>
            <p className="text-xs text-[#89818B]">
              Catatan aktivitas berdasarkan data terbaru
            </p>
          </div>

          {loading ? (
            <div className="p-6 text-center text-xs text-[#89818B]">
              Memuat aktivitas...
            </div>
          ) : recentActivities.length === 0 ? (
            <div className="p-8 text-center space-y-1.5">
              <Clock className="w-6 h-6 text-[#89818B]/40 mx-auto" />
              <p className="text-xs font-medium text-[#89818B]">
                Belum ada aktivitas tercatat.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#EFE9EE]">
              {recentActivities.map((item) => {
                const Icon =
                  item.type === "create"
                    ? PlusCircle
                    : item.type === "update"
                    ? Pencil
                    : item.type === "delete"
                    ? Trash2
                    : Star;

                return (
                  <div
                    key={item.id}
                    className="px-5 py-3.5 flex items-start gap-3 hover:bg-[#FAF9FB] transition-colors"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[#29232A]">
                        {item.title}
                      </p>
                      <p className="text-xs text-[#89818B] truncate mt-0.5">
                        {item.detail}
                      </p>
                      {item.timestamp && (
                        <p className="text-[11px] text-[#89818B]/80 tabular-nums mt-1">
                          {formatActivityTime(item.timestamp)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
