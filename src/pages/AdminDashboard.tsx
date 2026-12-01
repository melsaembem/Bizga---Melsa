import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useAuth } from "../App";
import { Business, CATEGORIES } from "../types";
import { motion, AnimatePresence } from "motion/react";
import {
  Trash2,
  ExternalLink,
  ShieldCheck,
  Search,
  Edit,
  Share2,
  Archive,
  RotateCcw,
  CheckCircle,
  XCircle,
  Tag,
  Star,
  Plus,
  MapPin,
  Globe,
  Loader2,
  Save,
  X,
  Phone,
  MessageSquare,
  Store,
  CreditCard,
  MessageCircle,
  Clock,
  CheckCircle2,
  FileSpreadsheet,
  ChevronDown,
  Copy,
  Check,
} from "lucide-react";
import { cn, normalizeImageUrl } from "../lib/utils";
import { exportBusinessesToExcel } from "../lib/excelExport";
import {
  DUREN_SAWIT_AREAS,
  buildAddressWithKelurahanFallback,
  buildGoogleMapsEmbedUrl,
  buildGoogleMapsOpenUrl,
  extractBusinessKelurahan,
  extractCleanMapsUrl,
  isResolvableMapsUrl,
  normalizeRtRw,
  parseLatLngFromMaps,
  stripKelurahanSuffix,
} from "../lib/locationUtils";
import {
  BILLING_SETTINGS_ID,
  BusinessBillingMap,
  DEFAULT_MONTHLY_PLATFORM_FEE,
  computeBusinessBillingInfo,
  formatBillingDate,
  formatRupiah,
} from "../lib/billingUtils";
import { CATEGORIES_SETTINGS_ID, useCategories } from "../lib/useCategories";
import { ADMIN_WHATSAPP } from "../constants";
import AdminSidebar from "../components/admin/AdminSidebar";
import AdminTopbar from "../components/admin/AdminTopbar";
import DashboardOverview from "../components/admin/DashboardOverview";
import {
  ADMIN_NOTIF_SETTINGS_ID,
  ADMIN_NOTIF_STORAGE_KEY,
  AdminActivityItem,
  AdminNotificationItem,
  AdminNotificationsReadState,
  AdminSection,
  BusinessStatusTab,
  ReviewWithBusiness,
} from "../components/admin/adminTypes";

function loadLocalNotifState(): AdminNotificationsReadState {
  try {
    const raw = localStorage.getItem(ADMIN_NOTIF_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        readBusinessUpdates:
          parsed?.readBusinessUpdates &&
          typeof parsed.readBusinessUpdates === "object"
            ? parsed.readBusinessUpdates
            : {},
        readReviewIds:
          parsed?.readReviewIds && typeof parsed.readReviewIds === "object"
            ? parsed.readReviewIds
            : {},
      };
    }
  } catch {
    // Ignore malformed storage
  }
  return { readBusinessUpdates: {}, readReviewIds: {} };
}

function mergeNotifReadStates(
  base: AdminNotificationsReadState,
  overlay: AdminNotificationsReadState
): AdminNotificationsReadState {
  const mergedUpdates: Record<string, string> = {
    ...base.readBusinessUpdates,
  };
  for (const [bizId, ts] of Object.entries(overlay.readBusinessUpdates)) {
    const prevTs = mergedUpdates[bizId];
    if (!prevTs || new Date(ts).getTime() >= new Date(prevTs).getTime()) {
      mergedUpdates[bizId] = ts;
    }
  }
  return {
    readBusinessUpdates: mergedUpdates,
    readReviewIds: {
      ...base.readReviewIds,
      ...overlay.readReviewIds,
    },
  };
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const isSuperAdmin = Boolean(user);

  // Layout & Navigation (auto-collapse sidebar on tablet widths for extra workspace)
  const [activeSection, setActiveSection] = useState<AdminSection>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() =>
    typeof window !== "undefined"
      ? window.innerWidth >= 768 && window.innerWidth < 1024
      : false
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [businessTab, setBusinessTab] = useState<BusinessStatusTab>("active");

  // Core data states
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [reviews, setReviews] = useState<ReviewWithBusiness[]>([]);
  const { categories, setCategories } = useCategories();
  const [loading, setLoading] = useState(true);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [sessionActivities, setSessionActivities] = useState<
    AdminActivityItem[]
  >([]);

  // Filters & selection (Data Usaha)
  const [searchTerm, setSearchTerm] = useState("");
  const [businessKelurahanFilter, setBusinessKelurahanFilter] =
    useState<string>("all");
  const [businessRtFilter, setBusinessRtFilter] = useState("");
  const [businessRwFilter, setBusinessRwFilter] = useState("");
  const [activeSubFilter, setActiveSubFilter] = useState<"all" | "due">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteTargetIds, setDeleteTargetIds] = useState<string[] | null>(null);
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);
  const [isConfirmingArchive, setIsConfirmingArchive] = useState(false);
  const [archiveTargetIds, setArchiveTargetIds] = useState<string[] | null>(
    null
  );
  const [isConfirmingReject, setIsConfirmingReject] = useState(false);
  const [rejectTargetIds, setRejectTargetIds] = useState<string[] | null>(null);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [billingMap, setBillingMap] = useState<BusinessBillingMap>({});
  const [openExcelMenu, setOpenExcelMenu] = useState<
    "businesses" | "payments" | "locations" | "reviews" | null
  >(null);
  const [copiedSql, setCopiedSql] = useState(false);

  // Kategori Usaha states
  const [newCategoryName, setNewCategoryName] = useState("");
  const [editingCategory, setEditingCategory] = useState<{
    oldName: string;
    newName: string;
  } | null>(null);
  const [categorySaving, setCategorySaving] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);

  // Pembayaran states
  const [paymentTab, setPaymentTab] = useState<"initial" | "monthly">("initial");
  const [monthlyFilter, setMonthlyFilter] = useState<"all" | "due" | "paid">("all");
  const [paymentKelurahanFilter, setPaymentKelurahanFilter] =
    useState<string>("all");
  const [paymentRtFilter, setPaymentRtFilter] = useState("");
  const [paymentRwFilter, setPaymentRwFilter] = useState("");

  // Alamat & Lokasi states
  const [locationKelurahanFilter, setLocationKelurahanFilter] =
    useState<string>("all");
  const [locationRtFilter, setLocationRtFilter] = useState("");
  const [locationRwFilter, setLocationRwFilter] = useState("");
  const [editingLocation, setEditingLocation] = useState<{
    id: string;
    name: string;
    kelurahan: string;
    rt: string;
    rw: string;
    address: string;
    alamat: string;
    patokan: string;
    linkMaps: string;
  } | null>(null);
  const [resolvedEditMapsUrl, setResolvedEditMapsUrl] = useState<string | null>(
    null
  );
  const [isSavingLocation, setIsSavingLocation] = useState(false);

  // Ulasan & Rating states
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number | "all">(
    "all"
  );
  const [reviewKelurahanFilter, setReviewKelurahanFilter] =
    useState<string>("all");
  const [reviewRtFilter, setReviewRtFilter] = useState("");
  const [reviewRwFilter, setReviewRwFilter] = useState("");
  const [reviewToDelete, setReviewToDelete] =
    useState<ReviewWithBusiness | null>(null);
  const [isDeletingReview, setIsDeletingReview] = useState(false);

  // Pengaturan states
  const [qrisImage, setQrisImage] = useState<string | null>(null);
  const [isUploadingQris, setIsUploadingQris] = useState(false);
  const [adminSettings, setAdminSettings] = useState({
    whatsapp: ADMIN_WHATSAPP,
    catalogName: "Katalog Duren Sawit (Bizga)",
    welcomeNotice:
      "Wadah elegan untuk memajukan UMKM warga sekitar Duren Sawit.",
    monthlyFee: DEFAULT_MONTHLY_PLATFORM_FEE,
  });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const [notifReadState, setNotifReadState] =
    useState<AdminNotificationsReadState>(() => loadLocalNotifState());
  const notifReadStateRef =
    useRef<AdminNotificationsReadState>(notifReadState);
  notifReadStateRef.current = notifReadState;

  // Global notification modal
  const [notification, setNotification] = useState<{
    type: "error" | "success";
    message: string;
    sqlFix?: string;
  } | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest("[data-excel-menu]")) {
        setOpenExcelMenu(null);
      }
    };
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const fetchAll = useCallback(
    async (showLoader = true) => {
      if (!user || !isSuperAdmin) return;
      if (showLoader) {
        setLoading(true);
      }
      try {
        const { data, error } = await supabase
          .from("businesses")
          .select("*")
          .order("created_at", { ascending: false });

        if (error) throw error;

        const mappedBusinesses = (data || []).map(
          (item) =>
            ({
              ...item,
              status: item.status || "active",
              photoURL: item.photo_url,
              ownerId: item.owner_id,
              reviewCount: item.review_count || 0,
              createdAt: item.created_at,
              updatedAt: item.updated_at,
              jamBuka: item.jam_buka,
              jamTutup: item.jam_tutup,
              alamat: item.full_address,
              linkMaps: item.link_maps,
              latitude:
                typeof item.latitude === "number" ? item.latitude : null,
              longitude:
                typeof item.longitude === "number" ? item.longitude : null,
              kelurahan: item.kelurahan ?? null,
              approved_at: item.approved_at ?? null,
            } as Business)
        );
        setBusinesses(mappedBusinesses);

        // Fetch settings (QRIS + Admin Settings + Business Billing + Notification Read State)
        const { data: settingsRows } = await supabase
          .from("settings")
          .select("*");

        if (settingsRows) {
          const qrisRow = settingsRows.find((r) => r.id === "qris_image");
          if (qrisRow?.value?.url) {
            setQrisImage(qrisRow.value.url);
          }

          const adminRow = settingsRows.find((r) => r.id === "admin_settings");
          if (adminRow?.value) {
            setAdminSettings((prev) => ({
              whatsapp: adminRow.value.whatsapp || prev.whatsapp,
              catalogName: adminRow.value.catalogName || prev.catalogName,
              welcomeNotice: adminRow.value.welcomeNotice || prev.welcomeNotice,
              monthlyFee:
                typeof adminRow.value.monthlyFee === "number" &&
                adminRow.value.monthlyFee >= 0
                  ? adminRow.value.monthlyFee
                  : prev.monthlyFee,
            }));
          }

          const billingRow = settingsRows.find(
            (r) => r.id === BILLING_SETTINGS_ID
          );
          if (billingRow?.value && typeof billingRow.value === "object") {
            setBillingMap(billingRow.value as BusinessBillingMap);
          }

          const notifRow = settingsRows.find(
            (r) => r.id === ADMIN_NOTIF_SETTINGS_ID
          );
          const localState = loadLocalNotifState();
          const dbState: AdminNotificationsReadState =
            notifRow?.value && typeof notifRow.value === "object"
              ? {
                  readBusinessUpdates:
                    notifRow.value.readBusinessUpdates &&
                    typeof notifRow.value.readBusinessUpdates === "object"
                      ? notifRow.value.readBusinessUpdates
                      : {},
                  readReviewIds:
                    notifRow.value.readReviewIds &&
                    typeof notifRow.value.readReviewIds === "object"
                      ? notifRow.value.readReviewIds
                      : {},
                }
              : { readBusinessUpdates: {}, readReviewIds: {} };
          const merged = mergeNotifReadStates(dbState, localState);
          notifReadStateRef.current = merged;
          setNotifReadState(merged);
          try {
            localStorage.setItem(
              ADMIN_NOTIF_STORAGE_KEY,
              JSON.stringify(merged)
            );
          } catch {
            // Ignore storage quota errors
          }
        }

        // Fetch reviews
        if (showLoader) setReviewsLoading(true);
        const { data: reviewData, error: reviewErr } = await supabase
          .from("reviews")
          .select("*")
          .order("created_at", { ascending: false });

        if (!reviewErr && reviewData) {
          const businessMap = new Map(mappedBusinesses.map((b) => [b.id, b]));
          setReviews(
            reviewData.map((r) => {
              const biz = businessMap.get(r.business_id);
              return {
                id: r.id,
                businessId: r.business_id,
                userId: r.user_id,
                userName: r.user_name,
                rating: Number(r.rating),
                comment: r.comment,
                createdAt: r.created_at,
                businessName: biz?.name || "Usaha tidak ditemukan",
                businessCategory: biz?.category || "-",
              };
            })
          );
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (showLoader) setLoading(false);
        setReviewsLoading(false);
      }
    },
    [user, isSuperAdmin]
  );

  useEffect(() => {
    if (!user || !isSuperAdmin) return;
    fetchAll(true);

    let realtimeTimer: number | null = null;
    const scheduleSilentRefresh = () => {
      if (realtimeTimer !== null) {
        window.clearTimeout(realtimeTimer);
      }
      realtimeTimer = window.setTimeout(() => {
        fetchAll(false);
      }, 400);
    };

    const handleFocus = () => fetchAll(false);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchAll(false);
      }
    };

    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibility);

    const channel = supabase
      .channel(`admin-live-notifs-${Math.random().toString(36).slice(2, 8)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "businesses" },
        scheduleSilentRefresh
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "reviews" },
        scheduleSilentRefresh
      )
      .subscribe();

    return () => {
      if (realtimeTimer !== null) {
        window.clearTimeout(realtimeTimer);
      }
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibility);
      supabase.removeChannel(channel);
    };
  }, [user, isSuperAdmin, fetchAll]);

  useEffect(() => {
    const rawMaps = extractCleanMapsUrl(editingLocation?.linkMaps);
    if (!rawMaps || !isResolvableMapsUrl(rawMaps)) {
      setResolvedEditMapsUrl(null);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/maps/resolve?url=${encodeURIComponent(rawMaps)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled || !data) return;
        if (typeof data.coords === "string" && data.coords) {
          setResolvedEditMapsUrl(`https://www.google.com/maps?q=${data.coords}`);
        } else if (typeof data.resolvedUrl === "string" && data.resolvedUrl) {
          setResolvedEditMapsUrl(data.resolvedUrl);
        }
      } catch {
        // Keep search fallback when resolve fails
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [editingLocation?.linkMaps]);

  // Derived collections
  const pendingApprovalBusinesses = useMemo(
    () => businesses.filter((b) => b.status === "pending"),
    [businesses]
  );

  const awaitingPaymentBusinesses = useMemo(
    () => businesses.filter((b) => b.status === "awaiting_payment"),
    [businesses]
  );

  const dueBillsCount = useMemo(
    () =>
      businesses.filter((b) => {
        if (b.status !== "active") return false;
        const record = billingMap[b.id];
        const billing = computeBusinessBillingInfo({
          approvedAt: b.approved_at || record?.approvedAt,
          createdAt: b.createdAt,
          lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
        });
        return billing.state === "due_soon" || billing.state === "overdue";
      }).length,
    [businesses, billingMap]
  );

  const paidMonthlyCount = useMemo(
    () =>
      businesses.filter((b) => {
        if (b.status !== "active") return false;
        const record = billingMap[b.id];
        const billing = computeBusinessBillingInfo({
          approvedAt: b.approved_at || record?.approvedAt,
          createdAt: b.createdAt,
          lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
        });
        return billing.state === "paid";
      }).length,
    [businesses, billingMap]
  );

  const paymentBadgeCount = awaitingPaymentBusinesses.length + dueBillsCount;

  // Dynamic Admin Notifications: clears automatically when approvals, payments, or unread updates/reviews are resolved
  const adminNotifications = useMemo<AdminNotificationItem[]>(() => {
    const items: AdminNotificationItem[] = [];

    for (const b of pendingApprovalBusinesses) {
      const kel = extractBusinessKelurahan(b) || "Duren Sawit";
      items.push({
        id: `pending-${b.id}`,
        kind: "pending_approval",
        businessId: b.id,
        title: b.name,
        description: `${b.category || "Usaha"} · Kel. ${kel} menunggu persetujuan admin`,
        timestamp: b.updatedAt || b.createdAt,
        canMarkRead: false,
      });
    }

    for (const b of awaitingPaymentBusinesses) {
      items.push({
        id: `awaiting-pay-${b.id}`,
        kind: "awaiting_payment",
        businessId: b.id,
        title: b.name,
        description: `Sudah disetujui, menunggu konfirmasi bayar ${formatRupiah(
          adminSettings.monthlyFee
        )} sebelum tayang`,
        timestamp: b.approved_at || b.updatedAt || b.createdAt,
        canMarkRead: false,
      });
    }

    for (const b of businesses) {
      if (b.status !== "active") continue;
      const record = billingMap[b.id];
      const billing = computeBusinessBillingInfo({
        approvedAt: b.approved_at || record?.approvedAt,
        createdAt: b.createdAt,
        lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
      });
      if (billing.state === "due_soon" || billing.state === "overdue") {
        items.push({
          id: `monthly-due-${b.id}`,
          kind: "monthly_due",
          businessId: b.id,
          title: b.name,
          description:
            billing.state === "overdue"
              ? `Tagihan bulanan ${formatRupiah(
                  adminSettings.monthlyFee
                )} lewat jatuh tempo (${formatBillingDate(
                  billing.nextDueDate
                )})`
              : `Tagihan bulanan ${formatRupiah(
                  adminSettings.monthlyFee
                )} jatuh tempo ${formatBillingDate(billing.nextDueDate)}`,
          timestamp: billing.nextDueDate.toISOString(),
          canMarkRead: false,
        });
      }
    }

    for (const b of businesses) {
      if (b.status === "pending" || b.status === "awaiting_payment") continue;
      if (!b.updatedAt || !b.createdAt) continue;
      const createdMs = new Date(b.createdAt).getTime();
      const updatedMs = new Date(b.updatedAt).getTime();
      if (
        !Number.isFinite(createdMs) ||
        !Number.isFinite(updatedMs) ||
        updatedMs - createdMs <= 10000
      ) {
        continue;
      }
      if (notifReadState.readBusinessUpdates[b.id] === b.updatedAt) continue;

      items.push({
        id: `update-${b.id}-${b.updatedAt}`,
        kind: "unread_update",
        businessId: b.id,
        title: b.name,
        description: "Data usaha diperbarui dan belum dibaca admin",
        timestamp: b.updatedAt,
        canMarkRead: true,
        updatedAtSnapshot: b.updatedAt,
      });
    }

    for (const r of reviews) {
      if (notifReadState.readReviewIds[r.id]) continue;
      items.push({
        id: `review-${r.id}`,
        kind: "unread_review",
        businessId: r.businessId,
        reviewId: r.id,
        title: `Ulasan ${r.rating}★ · ${r.businessName || "Usaha"}`,
        description: `${r.userName}: ${
          r.comment || "Memberikan penilaian baru"
        }`,
        timestamp: r.createdAt,
        canMarkRead: true,
      });
    }

    return items;
  }, [
    pendingApprovalBusinesses,
    awaitingPaymentBusinesses,
    businesses,
    billingMap,
    adminSettings.monthlyFee,
    reviews,
    notifReadState,
  ]);

  const unreadUpdatesCount = useMemo(
    () => adminNotifications.filter((n) => n.canMarkRead).length,
    [adminNotifications]
  );

  const businessByIdMap = useMemo(
    () => new Map(businesses.map((b) => [b.id, b])),
    [businesses]
  );

  const matchesBusinessLocationAndQuery = useCallback(
    (
      b: Business,
      opts: { query: string; kelurahan: string; rt: string; rw: string }
    ) => {
      const q = opts.query.trim().toLowerCase();
      const normFilterRt = normalizeRtRw(opts.rt);
      const normFilterRw = normalizeRtRw(opts.rw);
      const rawFilterRt = opts.rt.trim().toLowerCase();
      const rawFilterRw = opts.rw.trim().toLowerCase();
      const kelFilter = opts.kelurahan.trim().toLowerCase();

      const kel = extractBusinessKelurahan(b);
      const bNormRt = normalizeRtRw(b.rt);
      const bNormRw = normalizeRtRw(b.rw);
      const bRawRt = (b.rt || "").trim().toLowerCase();
      const bRawRw = (b.rw || "").trim().toLowerCase();

      if (kelFilter && kelFilter !== "all") {
        const combinedKelSearch = [kel, b.alamat, b.address, b.patokan]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (
          kel.toLowerCase() !== kelFilter &&
          !combinedKelSearch.includes(kelFilter)
        ) {
          return false;
        }
      }

      if (rawFilterRt) {
        const rtMatched =
          (normFilterRt && bNormRt === normFilterRt) || bRawRt === rawFilterRt;
        if (!rtMatched) return false;
      }

      if (rawFilterRw) {
        const rwMatched =
          (normFilterRw && bNormRw === normFilterRw) || bRawRw === rawFilterRw;
        if (!rwMatched) return false;
      }

      if (q) {
        const rtRwLabel = `rt ${b.rt || ""} rw ${b.rw || ""} ${bNormRt}/${bNormRw}`.toLowerCase();
        const matchesSearch =
          (b.name || "").toLowerCase().includes(q) ||
          (b.category || "").toLowerCase().includes(q) ||
          (b.registrant_name || "").toLowerCase().includes(q) ||
          (b.registrant_phone || "").toLowerCase().includes(q) ||
          (b.whatsapp || "").toLowerCase().includes(q) ||
          kel.toLowerCase().includes(q) ||
          (b.alamat || "").toLowerCase().includes(q) ||
          (b.address || "").toLowerCase().includes(q) ||
          (b.patokan || "").toLowerCase().includes(q) ||
          `rt ${b.rt || ""}`.toLowerCase().includes(q) ||
          `rw ${b.rw || ""}`.toLowerCase().includes(q) ||
          `rt ${bNormRt}`.toLowerCase().includes(q) ||
          `rw ${bNormRw}`.toLowerCase().includes(q) ||
          rtRwLabel.includes(q);
        if (!matchesSearch) return false;
      }

      return true;
    },
    []
  );

  const filteredBusinesses = useMemo(() => {
    return businesses.filter((b) => {
      if (b.status !== businessTab) return false;

      if (
        !matchesBusinessLocationAndQuery(b, {
          query: searchTerm,
          kelurahan: businessKelurahanFilter,
          rt: businessRtFilter,
          rw: businessRwFilter,
        })
      ) {
        return false;
      }

      if (businessTab === "active" && activeSubFilter === "due") {
        const record = billingMap[b.id];
        const billing = computeBusinessBillingInfo({
          approvedAt: b.approved_at || record?.approvedAt,
          createdAt: b.createdAt,
          lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
        });
        return billing.state === "due_soon" || billing.state === "overdue";
      }

      return true;
    });
  }, [
    businesses,
    matchesBusinessLocationAndQuery,
    searchTerm,
    businessKelurahanFilter,
    businessRtFilter,
    businessRwFilter,
    businessTab,
    activeSubFilter,
    billingMap,
  ]);

  const filteredAwaitingPayments = useMemo(() => {
    return awaitingPaymentBusinesses.filter((b) =>
      matchesBusinessLocationAndQuery(b, {
        query: searchTerm,
        kelurahan: paymentKelurahanFilter,
        rt: paymentRtFilter,
        rw: paymentRwFilter,
      })
    );
  }, [
    awaitingPaymentBusinesses,
    matchesBusinessLocationAndQuery,
    searchTerm,
    paymentKelurahanFilter,
    paymentRtFilter,
    paymentRwFilter,
  ]);

  const filteredMonthlyBills = useMemo(() => {
    return businesses.filter((b) => {
      if (b.status !== "active") return false;
      const record = billingMap[b.id];
      const billing = computeBusinessBillingInfo({
        approvedAt: b.approved_at || record?.approvedAt,
        createdAt: b.createdAt,
        lastPaymentDate: b.last_payment_date || record?.lastPaymentDate,
      });

      if (
        monthlyFilter === "due" &&
        billing.state !== "due_soon" &&
        billing.state !== "overdue"
      ) {
        return false;
      }
      if (monthlyFilter === "paid" && billing.state !== "paid") {
        return false;
      }

      return matchesBusinessLocationAndQuery(b, {
        query: searchTerm,
        kelurahan: paymentKelurahanFilter,
        rt: paymentRtFilter,
        rw: paymentRwFilter,
      });
    });
  }, [
    businesses,
    billingMap,
    monthlyFilter,
    matchesBusinessLocationAndQuery,
    searchTerm,
    paymentKelurahanFilter,
    paymentRtFilter,
    paymentRwFilter,
  ]);

  const filteredLocations = useMemo(() => {
    return businesses.filter((b) =>
      matchesBusinessLocationAndQuery(b, {
        query: searchTerm,
        kelurahan: locationKelurahanFilter,
        rt: locationRtFilter,
        rw: locationRwFilter,
      })
    );
  }, [
    businesses,
    matchesBusinessLocationAndQuery,
    searchTerm,
    locationKelurahanFilter,
    locationRtFilter,
    locationRwFilter,
  ]);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    const hasRegionFilter =
      reviewKelurahanFilter !== "all" ||
      Boolean(reviewRtFilter.trim()) ||
      Boolean(reviewRwFilter.trim());

    return reviews.filter((r) => {
      if (reviewRatingFilter !== "all" && r.rating !== reviewRatingFilter) {
        return false;
      }

      const biz = businessByIdMap.get(r.businessId);
      if (hasRegionFilter) {
        if (!biz) return false;
        const matchesRegion = matchesBusinessLocationAndQuery(biz, {
          query: "",
          kelurahan: reviewKelurahanFilter,
          rt: reviewRtFilter,
          rw: reviewRwFilter,
        });
        if (!matchesRegion) return false;
      }

      if (!q) return true;
      const kel = biz ? extractBusinessKelurahan(biz) : "";
      const normRt = biz ? normalizeRtRw(biz.rt) : "";
      const normRw = biz ? normalizeRtRw(biz.rw) : "";
      const rtRwText = biz
        ? `rt ${biz.rt || ""} rw ${biz.rw || ""} rt ${normRt} rw ${normRw} ${normRt}/${normRw}`.toLowerCase()
        : "";

      return (
        (r.userName || "").toLowerCase().includes(q) ||
        (r.comment || "").toLowerCase().includes(q) ||
        (r.businessName || "").toLowerCase().includes(q) ||
        (r.businessCategory || "").toLowerCase().includes(q) ||
        kel.toLowerCase().includes(q) ||
        (biz?.alamat || "").toLowerCase().includes(q) ||
        rtRwText.includes(q)
      );
    });
  }, [
    reviews,
    reviewSearch,
    reviewRatingFilter,
    reviewKelurahanFilter,
    reviewRtFilter,
    reviewRwFilter,
    businessByIdMap,
    matchesBusinessLocationAndQuery,
  ]);

  // Early auth guards after all hooks
  if (!user) return <Navigate to="/login" />;
  if (!isSuperAdmin) return <Navigate to="/" />;

  const persistNotifReadState = async (
    updater: (prev: AdminNotificationsReadState) => AdminNotificationsReadState
  ) => {
    const next = updater(notifReadStateRef.current);
    notifReadStateRef.current = next;
    setNotifReadState(next);
    try {
      localStorage.setItem(ADMIN_NOTIF_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    try {
      await supabase.from("settings").upsert({
        id: ADMIN_NOTIF_SETTINGS_ID,
        value: next,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Failed persisting notification read state:", err);
    }
  };

  const markBusinessesRead = (ids: string[], timestampIso: string) => {
    if (ids.length === 0) return;
    void persistNotifReadState((prev) => {
      const nextUpdates = { ...prev.readBusinessUpdates };
      for (const id of ids) {
        nextUpdates[id] = timestampIso;
      }
      return { ...prev, readBusinessUpdates: nextUpdates };
    });
  };

  const handleMarkNotificationRead = (item: AdminNotificationItem) => {
    if (!item.canMarkRead) return;
    if (item.kind === "unread_update" && item.updatedAtSnapshot) {
      markBusinessesRead([item.businessId], item.updatedAtSnapshot);
    } else if (item.kind === "unread_review" && item.reviewId) {
      const revId = item.reviewId;
      void persistNotifReadState((prev) => ({
        ...prev,
        readReviewIds: { ...prev.readReviewIds, [revId]: true },
      }));
    }
  };

  const handleMarkAllUpdatesRead = () => {
    const removable = adminNotifications.filter((n) => n.canMarkRead);
    if (removable.length === 0) return;
    void persistNotifReadState((prev) => {
      const nextUpdates = { ...prev.readBusinessUpdates };
      const nextReviews = { ...prev.readReviewIds };
      for (const item of removable) {
        if (item.kind === "unread_update" && item.updatedAtSnapshot) {
          nextUpdates[item.businessId] = item.updatedAtSnapshot;
        } else if (item.kind === "unread_review" && item.reviewId) {
          nextReviews[item.reviewId] = true;
        }
      }
      return {
        readBusinessUpdates: nextUpdates,
        readReviewIds: nextReviews,
      };
    });
  };

  const handleSelectNotification = (item: AdminNotificationItem) => {
    if (item.canMarkRead) {
      handleMarkNotificationRead(item);
    }

    switch (item.kind) {
      case "pending_approval":
        setActiveSection("businesses");
        setBusinessTab("pending");
        setActiveSubFilter("all");
        setSearchTerm("");
        break;
      case "awaiting_payment":
        setActiveSection("payments");
        setPaymentTab("initial");
        setSearchTerm("");
        break;
      case "monthly_due":
        setActiveSection("payments");
        setPaymentTab("monthly");
        setMonthlyFilter("due");
        setSearchTerm("");
        break;
      case "unread_update": {
        const biz = businesses.find((b) => b.id === item.businessId);
        setActiveSection("businesses");
        setBusinessTab((biz?.status as BusinessStatusTab) || "active");
        setActiveSubFilter("all");
        setSearchTerm(biz?.name || "");
        break;
      }
      case "unread_review":
        setActiveSection("reviews");
        setReviewSearch("");
        break;
    }
  };

  const pushActivity = (
    type: AdminActivityItem["type"],
    title: string,
    detail: string
  ) => {
    setSessionActivities((prev) => [
      {
        id: `session-${Date.now()}-${Math.random()}`,
        type,
        title,
        detail,
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  // --- Handlers: Data Usaha ---
  const handleShare = async (business: Business) => {
    const shareData = {
      title: business.name,
      text: `Cek ${business.name} di Katalog Duren Sawit! ${business.category}`,
      url: `${window.location.origin}/bisnis/${business.id}`,
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(shareData.url);
        setNotification({
          type: "success",
          message: "Link berhasil disalin ke clipboard!",
        });
      }
    } catch (err) {
      console.error("Error sharing:", err);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredBusinesses.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredBusinesses.map((b) => b.id));
    }
  };

  const SUPABASE_DELETE_RLS_SQL = `DROP POLICY IF EXISTS "Owners can delete their own business" ON public.businesses;
CREATE POLICY "Owners can delete their own business" ON public.businesses FOR DELETE USING (auth.uid() = owner_id OR auth.role() = 'authenticated' OR auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Admin Delete Reviews" ON public.reviews;
CREATE POLICY "Admin Delete Reviews" ON public.reviews FOR DELETE USING (auth.role() = 'authenticated' OR auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Owners can manage promos" ON public.promos;
CREATE POLICY "Owners can manage promos" ON public.promos FOR ALL USING (auth.role() = 'authenticated' OR auth.uid() IS NOT NULL OR EXISTS (SELECT 1 FROM public.businesses WHERE id = public.promos.business_id AND owner_id = auth.uid()));`;

  const handleExportExcel = (
    scope:
      | "all"
      | "filtered"
      | "businesses_all"
      | "selected"
      | "payments_initial"
      | "payments_monthly"
      | "payments_all"
      | "locations"
      | "locations_all"
      | "reviews"
      | "reviews_all"
  ) => {
    setOpenExcelMenu(null);
    let kind: "all" | "businesses" | "payments" | "locations" | "reviews" =
      "all";
    let targetList: Business[] = businesses;
    let targetReviews = reviews;
    let scopeLabel = "Lengkap";

    if (scope === "filtered") {
      kind = "businesses";
      targetList = filteredBusinesses;
      const tabNames: Record<BusinessStatusTab, string> = {
        active: "Aktif",
        pending: "Menunggu_Persetujuan",
        awaiting_payment: "Menunggu_Bayar",
        rejected: "Ditolak",
        archived: "Arsip",
      };
      scopeLabel = tabNames[businessTab] || "Filter";
    } else if (scope === "businesses_all") {
      kind = "businesses";
      targetList = businesses;
      scopeLabel = "Semua_Usaha";
    } else if (scope === "selected") {
      kind = "businesses";
      const selectedSet = new Set(selectedIds);
      targetList = businesses.filter((b) => selectedSet.has(b.id));
      scopeLabel = "Terpilih";
    } else if (scope === "payments_initial") {
      kind = "payments";
      targetList = filteredAwaitingPayments;
      scopeLabel = "Pembayaran_Awal";
    } else if (scope === "payments_monthly") {
      kind = "payments";
      targetList = filteredMonthlyBills;
      scopeLabel = "Tagihan_Bulanan";
    } else if (scope === "payments_all") {
      kind = "payments";
      const paymentItems = businesses.filter(
        (b) => b.status === "awaiting_payment" || b.status === "active"
      );
      targetList = paymentItems.length > 0 ? paymentItems : businesses;
      scopeLabel = "Semua_Pembayaran";
    } else if (scope === "locations") {
      kind = "locations";
      targetList = filteredLocations;
      scopeLabel =
        locationKelurahanFilter === "all"
          ? "Lokasi_Filter"
          : `Lokasi_${locationKelurahanFilter}`;
    } else if (scope === "locations_all") {
      kind = "locations";
      targetList = businesses;
      scopeLabel = "Semua_Lokasi";
    } else if (scope === "reviews") {
      kind = "reviews";
      targetReviews = filteredReviews;
      scopeLabel = "Ulasan_Filter";
    } else if (scope === "reviews_all") {
      kind = "reviews";
      targetReviews = reviews;
      scopeLabel = "Semua_Ulasan";
    }

    const rowCount =
      kind === "reviews" ? targetReviews.length : targetList.length;

    if (rowCount === 0) {
      setNotification({
        type: "error",
        message: "Tidak ada data yang dapat diunduh pada pilihan ini.",
      });
      return;
    }

    try {
      const filename = exportBusinessesToExcel({
        kind,
        businesses: targetList,
        allBusinesses: businesses,
        billingMap,
        monthlyFee: adminSettings.monthlyFee,
        reviews: targetReviews,
        scopeLabel,
      });
      pushActivity(
        "update",
        "Admin mengunduh data Excel",
        `${rowCount} baris (${filename})`
      );
      setNotification({
        type: "success",
        message: `File Excel "${filename}" (${rowCount} data) berhasil diunduh.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal membuat file Excel: ${err?.message || "Terjadi kesalahan"}`,
      });
    }
  };

  const handlePermanentDeleteIds = async (idsToProcess: string[]) => {
    if (idsToProcess.length === 0) return;
    const count = idsToProcess.length;
    setIsDeletingBulk(true);
    const targetBusinesses = businesses.filter((b) =>
      idsToProcess.includes(b.id)
    );
    const deletedNames = targetBusinesses.map((b) => b.name).join(", ");
    const deletedReviewIds = reviews
      .filter((r) => idsToProcess.includes(r.businessId))
      .map((r) => r.id);

    const storagePaths = targetBusinesses
      .map((b) => {
        const url = b.photoURL || "";
        const match = url.match(
          /\/storage\/v1\/object\/public\/images\/([^?#]+)/
        );
        return match?.[1] ? decodeURIComponent(match[1]) : null;
      })
      .filter((p): p is string => Boolean(p));

    try {
      // Remove child records first so FK constraints never block deletion
      await supabase.from("reviews").delete().in("business_id", idsToProcess);
      await supabase.from("promos").delete().in("business_id", idsToProcess);

      let { data: deletedRows, error } = await supabase
        .from("businesses")
        .delete()
        .in("id", idsToProcess)
        .select("id");

      // Fallback: if DELETE RLS policy checks auth.uid() = owner_id on guest-submitted rows (owner_id IS NULL),
      // claim owner_id via UPDATE (when UPDATE RLS allows owner_id IS NULL / authenticated) and retry DELETE.
      if (
        user?.id &&
        ((error && error.code === "42501") ||
          (!error && (!deletedRows || deletedRows.length === 0)))
      ) {
        const { error: claimError } = await supabase
          .from("businesses")
          .update({ owner_id: user.id })
          .in("id", idsToProcess);

        if (!claimError) {
          await supabase
            .from("reviews")
            .delete()
            .in("business_id", idsToProcess);
          await supabase.from("promos").delete().in("business_id", idsToProcess);
          const retryRes = await supabase
            .from("businesses")
            .delete()
            .in("id", idsToProcess)
            .select("id");
          deletedRows = retryRes.data;
          error = retryRes.error;
        }
      }

      if (error) {
        let friendlyMessage = error.message;
        if (error.code === "42501") {
          friendlyMessage =
            "Izin DELETE (RLS) di Supabase belum mengizinkan penghapusan oleh Admin.";
        } else if (error.code === "23503") {
          friendlyMessage =
            "Gagal menghapus karena data ini masih terhubung dengan ulasan atau promo lain.";
        }
        const rlsErr = new Error(friendlyMessage) as Error & {
          sqlFix?: string;
        };
        if (error.code === "42501") {
          rlsErr.sqlFix = SUPABASE_DELETE_RLS_SQL;
        }
        throw rlsErr;
      }

      let confirmedDeleted = (deletedRows?.length || 0) > 0;
      if (!confirmedDeleted) {
        const { data: remainingRows, error: verifyErr } = await supabase
          .from("businesses")
          .select("id")
          .in("id", idsToProcess);
        if (!verifyErr && remainingRows && remainingRows.length === 0) {
          confirmedDeleted = true;
        }
      }

      if (!confirmedDeleted) {
        const rlsErr = new Error(
          "Data usaha masih tertahan di database karena kebijakan DELETE (RLS) di Supabase belum diaktifkan untuk Admin. Salin SQL di bawah lalu jalankan di Supabase SQL Editor."
        ) as Error & { sqlFix?: string };
        rlsErr.sqlFix = SUPABASE_DELETE_RLS_SQL;
        throw rlsErr;
      }

      if (storagePaths.length > 0) {
        try {
          await supabase.storage.from("images").remove(storagePaths);
        } catch (storageErr) {
          console.warn("Cleanup foto storage dilewati:", storageErr);
        }
      }

      // Remove billing records for deleted businesses
      const hasAnyBillingEntry = idsToProcess.some((id) =>
        Boolean(billingMap[id])
      );
      if (hasAnyBillingEntry) {
        const nextBillingMap: BusinessBillingMap = { ...billingMap };
        for (const id of idsToProcess) {
          delete nextBillingMap[id];
        }
        setBillingMap(nextBillingMap);
        try {
          await supabase.from("settings").upsert({
            id: BILLING_SETTINGS_ID,
            value: nextBillingMap,
            updated_at: new Date().toISOString(),
          });
        } catch (err) {
          console.error("Failed cleaning billing map:", err);
        }
      }

      // Remove notification read entries for deleted businesses & their reviews
      void persistNotifReadState((prev) => {
        const nextUpdates = { ...prev.readBusinessUpdates };
        const nextReviews = { ...prev.readReviewIds };
        for (const id of idsToProcess) {
          delete nextUpdates[id];
        }
        for (const revId of deletedReviewIds) {
          delete nextReviews[revId];
        }
        return {
          readBusinessUpdates: nextUpdates,
          readReviewIds: nextReviews,
        };
      });

      setBusinesses((prev) => prev.filter((b) => !idsToProcess.includes(b.id)));
      setReviews((prev) =>
        prev.filter((r) => !idsToProcess.includes(r.businessId))
      );
      setSelectedIds((prev) => prev.filter((id) => !idsToProcess.includes(id)));
      pushActivity(
        "delete",
        "Admin menghapus usaha secara permanen",
        deletedNames || `${count} usaha`
      );
      setNotification({
        type: "success",
        message: `${count} usaha beserta foto, ulasan, dan data tagihannya telah dihapus permanen dari seluruh platform.`,
      });
    } catch (err: any) {
      setCopiedSql(false);
      setNotification({
        type: "error",
        message: `GAGAL MENGHAPUS:\n${
          err.message || "Terjadi kesalahan pada koneksi server"
        }`,
        sqlFix: err.sqlFix,
      });
    } finally {
      setDeleteTargetIds(null);
      setIsDeletingBulk(false);
    }
  };

  const handleArchiveIds = async (idsToProcess: string[]) => {
    if (idsToProcess.length === 0) return;
    setIsDeletingBulk(true);
    const now = new Date().toISOString();
    try {
      const { error } = await supabase
        .from("businesses")
        .update({ status: "archived", updated_at: now })
        .in("id", idsToProcess)
        .select("id");

      if (error) throw error;

      setBusinesses((prev) =>
        prev.map((b) =>
          idsToProcess.includes(b.id)
            ? { ...b, status: "archived", updatedAt: now }
            : b
        )
      );
      markBusinessesRead(idsToProcess, now);
      setSelectedIds((prev) => prev.filter((id) => !idsToProcess.includes(id)));
      pushActivity(
        "update",
        "Admin mengarsipkan usaha",
        `${idsToProcess.length} usaha dipindahkan ke arsip`
      );
      setNotification({
        type: "success",
        message: `${idsToProcess.length} usaha berhasil dipindahkan ke Arsip.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal mengarsipkan: ${err.message || "Terjadi kesalahan"}`,
      });
    } finally {
      setArchiveTargetIds(null);
      setIsDeletingBulk(false);
    }
  };

  const persistBillingEntries = async (updates: BusinessBillingMap) => {
    const nextMap: BusinessBillingMap = { ...billingMap, ...updates };
    setBillingMap(nextMap);
    try {
      await supabase.from("settings").upsert({
        id: BILLING_SETTINGS_ID,
        value: nextMap,
        updated_at: new Date().toISOString(),
      });
    } catch (err) {
      console.error("Failed persisting billing map:", err);
    }
  };

  // Step 1: Admin approves business -> moves to awaiting_payment (pay BEFORE appearing on platform)
  const handleApproveIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsDeletingBulk(true);
    const now = new Date().toISOString();

    try {
      const targetBusinesses = businesses.filter((b) => ids.includes(b.id));
      const billingUpdates: BusinessBillingMap = {};

      for (const b of targetBusinesses) {
        const existingApproved =
          b.approved_at || billingMap[b.id]?.approvedAt || null;
        const effectiveApproved = existingApproved || now;
        const existingPaid =
          b.last_payment_date || billingMap[b.id]?.lastPaymentDate || null;

        billingUpdates[b.id] = {
          approvedAt: effectiveApproved,
          lastPaymentDate: existingPaid,
        };
      }

      // Set approved_at only for businesses that haven't been approved before
      const firstTimeIds = targetBusinesses
        .filter((b) => !(b.approved_at || billingMap[b.id]?.approvedAt))
        .map((b) => b.id);
      const returningIds = targetBusinesses
        .filter((b) => Boolean(b.approved_at || billingMap[b.id]?.approvedAt))
        .map((b) => b.id);

      if (firstTimeIds.length > 0) {
        let { error } = await supabase
          .from("businesses")
          .update({
            status: "awaiting_payment",
            rejection_reason: null,
            approved_at: now,
            updated_at: now,
          })
          .in("id", firstTimeIds);

        if (error && error.message?.includes("approved_at")) {
          const retry = await supabase
            .from("businesses")
            .update({
              status: "awaiting_payment",
              rejection_reason: null,
              updated_at: now,
            })
            .in("id", firstTimeIds);
          error = retry.error;
        }
        if (error) throw error;
      }

      if (returningIds.length > 0) {
        const { error } = await supabase
          .from("businesses")
          .update({
            status: "awaiting_payment",
            rejection_reason: null,
            updated_at: now,
          })
          .in("id", returningIds);
        if (error) throw error;
      }

      await persistBillingEntries(billingUpdates);

      setBusinesses((prev) =>
        prev.map((b) => {
          if (!ids.includes(b.id)) return b;
          const billingEntry = billingUpdates[b.id];
          return {
            ...b,
            status: "awaiting_payment",
            rejection_reason: undefined,
            approved_at: billingEntry.approvedAt,
            updatedAt: now,
          } as Business;
        })
      );
      markBusinessesRead(ids, now);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));

      const approvedNames = targetBusinesses.map((b) => b.name).join(", ");
      pushActivity(
        "update",
        "Usaha disetujui & menunggu pembayaran",
        approvedNames || `${ids.length} usaha`
      );

      setNotification({
        type: "success",
        message: `${ids.length} usaha telah disetujui dan masuk ke menu Pembayaran.\n\nPemilik usaha perlu menyelesaikan pembayaran platform awal (${formatRupiah(
          adminSettings.monthlyFee
        )}) terlebih dahulu sebelum usaha tayang di katalog Bizga.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal menyetujui usaha: ${
          err.message || "Terjadi kesalahan"
        }`,
      });
    } finally {
      setIsDeletingBulk(false);
    }
  };

  // Step 2: Confirm initial payment on Pembayaran page -> publishes business to platform (active)
  const handleConfirmPaymentAndPublishIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsDeletingBulk(true);
    const now = new Date().toISOString();

    try {
      const targetBusinesses = businesses.filter((b) => ids.includes(b.id));
      const billingUpdates: BusinessBillingMap = {};

      for (const b of targetBusinesses) {
        const effectiveApproved =
          b.approved_at || billingMap[b.id]?.approvedAt || now;
        billingUpdates[b.id] = {
          approvedAt: effectiveApproved,
          lastPaymentDate: now,
        };
      }

      let { error } = await supabase
        .from("businesses")
        .update({
          status: "active",
          rejection_reason: null,
          approved_at: now,
          last_payment_date: now,
          updated_at: now,
        })
        .in("id", ids);

      if (
        error &&
        (error.message?.includes("approved_at") ||
          error.message?.includes("last_payment_date"))
      ) {
        const retry = await supabase
          .from("businesses")
          .update({
            status: "active",
            rejection_reason: null,
            updated_at: now,
          })
          .in("id", ids);
        error = retry.error;
      }

      // If any row already had an earlier approved_at, restore it cleanly
      const alreadyAnchored = targetBusinesses.filter(
        (b) => b.approved_at || billingMap[b.id]?.approvedAt
      );
      for (const b of alreadyAnchored) {
        const anchorIso = b.approved_at || billingMap[b.id]?.approvedAt;
        if (anchorIso && anchorIso !== now) {
          await supabase
            .from("businesses")
            .update({ approved_at: anchorIso })
            .eq("id", b.id);
        }
      }

      if (error) throw error;

      await persistBillingEntries(billingUpdates);

      setBusinesses((prev) =>
        prev.map((b) => {
          if (!ids.includes(b.id)) return b;
          const billingEntry = billingUpdates[b.id];
          return {
            ...b,
            status: "active",
            rejection_reason: undefined,
            approved_at: billingEntry.approvedAt,
            last_payment_date: now,
            updatedAt: now,
          } as Business;
        })
      );
      markBusinessesRead(ids, now);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));

      const paidNames = targetBusinesses.map((b) => b.name).join(", ");
      pushActivity(
        "update",
        "Pembayaran awal dikonfirmasi & usaha tayang",
        paidNames || `${ids.length} usaha`
      );

      const sampleBilling = computeBusinessBillingInfo({
        approvedAt:
          targetBusinesses[0]?.approved_at ||
          billingMap[targetBusinesses[0]?.id]?.approvedAt ||
          now,
        lastPaymentDate: now,
      });

      setNotification({
        type: "success",
        message: `Pembayaran ${ids.length} usaha dikonfirmasi! Usaha kini resmi tayang di katalog Bizga.\n\nTagihan platform bulanan berikutnya otomatis dijadwalkan setiap tanggal ${
          sampleBilling.anchorDay
        } (${formatBillingDate(sampleBilling.nextDueDate)}).`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal mengonfirmasi pembayaran: ${
          err.message || "Terjadi kesalahan"
        }`,
      });
    } finally {
      setIsDeletingBulk(false);
    }
  };

  const handleMarkPaidIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsDeletingBulk(true);
    try {
      const now = new Date().toISOString();
      let { error } = await supabase
        .from("businesses")
        .update({ last_payment_date: now, updated_at: now })
        .in("id", ids)
        .select("id");

      if (error && error.message?.includes("last_payment_date")) {
        const retry = await supabase
          .from("businesses")
          .update({ updated_at: now })
          .in("id", ids)
          .select("id");
        error = retry.error;
      }

      if (error) throw error;

      const billingUpdates: BusinessBillingMap = {};
      for (const b of businesses) {
        if (!ids.includes(b.id)) continue;
        billingUpdates[b.id] = {
          approvedAt:
            b.approved_at || billingMap[b.id]?.approvedAt || b.createdAt || now,
          lastPaymentDate: now,
        };
      }
      await persistBillingEntries(billingUpdates);

      setBusinesses((prev) =>
        prev.map((b) =>
          ids.includes(b.id)
            ? ({ ...b, last_payment_date: now, updatedAt: now } as Business)
            : b
        )
      );
      markBusinessesRead(ids, now);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));

      const paidNames = businesses
        .filter((b) => ids.includes(b.id))
        .map((b) => b.name)
        .join(", ");
      pushActivity(
        "update",
        "Tagihan platform bulanan lunas",
        paidNames || `${ids.length} usaha`
      );

      setNotification({
        type: "success",
        message: `Pembayaran platform untuk ${ids.length} usaha ditandai lunas. Jadwal tagihan otomatis maju ke bulan berikutnya.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Terjadi kesalahan saat memproses data.",
      });
    } finally {
      setIsDeletingBulk(false);
    }
  };

  const handleRejectIds = async (ids: string[]) => {
    if (ids.length === 0) return;
    setIsDeletingBulk(true);
    const now = new Date().toISOString();
    try {
      let { error } = await supabase
        .from("businesses")
        .update({
          status: "rejected",
          rejection_reason: rejectReason,
          updated_at: now,
        })
        .in("id", ids)
        .select("id");

      if (error && error.message?.includes("rejection_reason")) {
        const retry = await supabase
          .from("businesses")
          .update({
            status: "rejected",
            updated_at: now,
          })
          .in("id", ids)
          .select("id");
        error = retry.error;
      }

      if (error) throw error;

      setBusinesses((prev) =>
        prev.map((b) =>
          ids.includes(b.id)
            ? ({
                ...b,
                status: "rejected",
                rejection_reason: rejectReason,
                updatedAt: now,
              } as Business)
            : b
        )
      );
      markBusinessesRead(ids, now);
      setSelectedIds((prev) => prev.filter((id) => !ids.includes(id)));
      setRejectTargetIds(null);
      setRejectReason("");
      const rejectedNames = businesses
        .filter((b) => ids.includes(b.id))
        .map((b) => b.name)
        .join(", ");
      pushActivity(
        "update",
        "Admin menolak usaha",
        rejectedNames || `${ids.length} usaha`
      );
      setNotification({
        type: "success",
        message: `${ids.length} usaha berhasil ditolak.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal menolak: ${err.message || "Terjadi kesalahan"}`,
      });
    } finally {
      setIsDeletingBulk(false);
    }
  };

  // --- Handlers: Kategori Usaha ---
  const persistCategories = async (nextItems: string[]) => {
    setCategorySaving(true);
    try {
      const { error } = await supabase.from("settings").upsert({
        id: CATEGORIES_SETTINGS_ID,
        value: { items: nextItems },
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      setCategories(nextItems);
      return true;
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal menyimpan kategori: ${err.message}`,
      });
      return false;
    } finally {
      setCategorySaving(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setNotification({
        type: "error",
        message: `Kategori "${trimmed}" sudah ada.`,
      });
      return;
    }
    const ok = await persistCategories([...categories, trimmed]);
    if (ok) {
      setNewCategoryName("");
      pushActivity("create", "Admin menambah kategori", trimmed);
      setNotification({
        type: "success",
        message: `Kategori "${trimmed}" berhasil ditambahkan.`,
      });
    }
  };

  const handleRenameCategory = async () => {
    if (!editingCategory) return;
    const oldName = editingCategory.oldName;
    const newName = editingCategory.newName.trim();
    if (!newName || newName === oldName) {
      setEditingCategory(null);
      return;
    }
    if (categories.some((c) => c.toLowerCase() === newName.toLowerCase())) {
      setNotification({
        type: "error",
        message: `Kategori "${newName}" sudah digunakan.`,
      });
      return;
    }

    const nextItems = categories.map((c) => (c === oldName ? newName : c));
    const ok = await persistCategories(nextItems);
    if (ok) {
      const now = new Date().toISOString();
      const affectedIds = businesses
        .filter((b) => b.category === oldName)
        .map((b) => b.id);
      await supabase
        .from("businesses")
        .update({ category: newName, updated_at: now })
        .eq("category", oldName);

      setBusinesses((prev) =>
        prev.map((b) =>
          b.category === oldName
            ? { ...b, category: newName, updatedAt: now }
            : b
        )
      );
      markBusinessesRead(affectedIds, now);
      setEditingCategory(null);
      pushActivity(
        "update",
        "Admin mengubah kategori",
        `${oldName} → ${newName}`
      );
      setNotification({
        type: "success",
        message: `Kategori "${oldName}" diubah menjadi "${newName}".`,
      });
    }
  };

  const handleDeleteCategory = async () => {
    if (!categoryToDelete) return;
    if (categories.length <= 1) {
      setNotification({
        type: "error",
        message: "Minimal harus ada 1 kategori usaha.",
      });
      setCategoryToDelete(null);
      return;
    }
    const nextItems = categories.filter((c) => c !== categoryToDelete);
    const ok = await persistCategories(nextItems);
    if (ok) {
      pushActivity("delete", "Admin menghapus kategori", categoryToDelete);
      setNotification({
        type: "success",
        message: `Kategori "${categoryToDelete}" berhasil dihapus.`,
      });
    }
    setCategoryToDelete(null);
  };

  const handleResetCategories = async () => {
    const ok = await persistCategories([...CATEGORIES]);
    if (ok) {
      setNotification({
        type: "success",
        message: "Daftar kategori dikembalikan ke default.",
      });
    }
  };

  // --- Handlers: Alamat & Lokasi ---
  const openEditLocation = (b: Business) => {
    setResolvedEditMapsUrl(null);
    setEditingLocation({
      id: b.id,
      name: b.name,
      kelurahan: extractBusinessKelurahan(b) || DUREN_SAWIT_AREAS[0],
      rt: b.rt || "",
      rw: b.rw || "",
      address: b.address || "",
      alamat: stripKelurahanSuffix(b.alamat || b.address || ""),
      patokan: b.patokan || "",
      linkMaps: b.linkMaps || "",
    });
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLocation) return;
    setIsSavingLocation(true);

    const cleanAlamat = stripKelurahanSuffix(editingLocation.alamat.trim());
    const cleanKelurahan = editingLocation.kelurahan.trim();
    const cleanLinkMaps = extractCleanMapsUrl(editingLocation.linkMaps);
    const parsedCoords = parseLatLngFromMaps(
      resolvedEditMapsUrl || cleanLinkMaps
    );
    const updatePayload: any = {
      rt: editingLocation.rt.trim(),
      rw: editingLocation.rw.trim(),
      kelurahan: cleanKelurahan || null,
      address: editingLocation.address.trim() || (cleanKelurahan ? `Kel. ${cleanKelurahan}` : ""),
      full_address: cleanAlamat,
      patokan: editingLocation.patokan.trim(),
      link_maps: cleanLinkMaps,
      latitude: parsedCoords ? parsedCoords.latitude : null,
      longitude: parsedCoords ? parsedCoords.longitude : null,
      updated_at: new Date().toISOString(),
    };

    try {
      let currentPayload: Record<string, any> = { ...updatePayload };
      let error: any = null;
      let usedFallbackAddress = false;

      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await supabase
          .from("businesses")
          .update(currentPayload)
          .eq("id", editingLocation.id);

        if (!res.error) {
          error = null;
          break;
        }

        error = res.error;
        const msg = res.error.message || "";
        if (msg.includes("kelurahan") && "kelurahan" in currentPayload) {
          usedFallbackAddress = true;
          const { kelurahan: _kel, ...rest } = currentPayload;
          currentPayload = {
            ...rest,
            full_address: buildAddressWithKelurahanFallback(
              cleanAlamat,
              cleanKelurahan
            ),
          };
          continue;
        }
        if (msg.includes("latitude") && "latitude" in currentPayload) {
          const { latitude: _lat, ...rest } = currentPayload;
          currentPayload = rest;
          continue;
        }
        if (msg.includes("longitude") && "longitude" in currentPayload) {
          const { longitude: _lng, ...rest } = currentPayload;
          currentPayload = rest;
          continue;
        }
        break;
      }

      if (error) throw error;

      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === editingLocation.id
            ? {
                ...b,
                rt: updatePayload.rt,
                rw: updatePayload.rw,
                kelurahan: cleanKelurahan || null,
                address: updatePayload.address,
                alamat: usedFallbackAddress
                  ? buildAddressWithKelurahanFallback(cleanAlamat, cleanKelurahan)
                  : cleanAlamat,
                patokan: updatePayload.patokan,
                linkMaps: updatePayload.link_maps,
                latitude: updatePayload.latitude,
                longitude: updatePayload.longitude,
                updatedAt: updatePayload.updated_at,
              }
            : b
        )
      );

      markBusinessesRead([editingLocation.id], updatePayload.updated_at);

      pushActivity(
        "update",
        "Admin memperbarui lokasi usaha",
        editingLocation.name
      );
      setEditingLocation(null);
      setNotification({
        type: "success",
        message: `Alamat & lokasi "${editingLocation.name}" berhasil diperbarui.`,
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal menyimpan lokasi: ${err.message}`,
      });
    } finally {
      setIsSavingLocation(false);
    }
  };

  // --- Handlers: Ulasan & Rating ---
  const handleDeleteReview = async () => {
    if (!reviewToDelete) return;
    setIsDeletingReview(true);
    try {
      const { data: deletedRev, error } = await supabase
        .from("reviews")
        .delete()
        .eq("id", reviewToDelete.id)
        .select("id");

      if (error) {
        if (error.code === "42501") {
          const rlsErr = new Error(
            "Izin hapus ulasan ditolak (RLS). Jalankan SQL izin DELETE di Supabase."
          ) as Error & { sqlFix?: string };
          rlsErr.sqlFix = SUPABASE_DELETE_RLS_SQL;
          throw rlsErr;
        }
        throw error;
      }

      if (!deletedRev || deletedRev.length === 0) {
        const rlsErr = new Error(
          "Ulasan tidak terhapus dari database. Periksa izin DELETE (RLS) tabel reviews di Supabase."
        ) as Error & { sqlFix?: string };
        rlsErr.sqlFix = SUPABASE_DELETE_RLS_SQL;
        throw rlsErr;
      }

      const remainingForBusiness = reviews.filter(
        (r) =>
          r.businessId === reviewToDelete.businessId &&
          r.id !== reviewToDelete.id
      );
      const newCount = remainingForBusiness.length;
      const newRating =
        newCount > 0
          ? Number(
              (
                remainingForBusiness.reduce((sum, r) => sum + r.rating, 0) /
                newCount
              ).toFixed(1)
            )
          : 5;

      await supabase
        .from("businesses")
        .update({ rating: newRating, review_count: newCount })
        .eq("id", reviewToDelete.businessId);

      setReviews((prev) => prev.filter((r) => r.id !== reviewToDelete.id));
      setBusinesses((prev) =>
        prev.map((b) =>
          b.id === reviewToDelete.businessId
            ? { ...b, rating: newRating, reviewCount: newCount }
            : b
        )
      );

      void persistNotifReadState((prev) => ({
        ...prev,
        readReviewIds: {
          ...prev.readReviewIds,
          [reviewToDelete.id]: true,
        },
      }));

      pushActivity(
        "delete",
        "Admin menghapus ulasan",
        `${reviewToDelete.userName} · ${reviewToDelete.businessName || ""}`
      );
      setReviewToDelete(null);
      setNotification({
        type: "success",
        message: "Ulasan berhasil dihapus dan rating usaha diperbarui.",
      });
    } catch (err: any) {
      setCopiedSql(false);
      setNotification({
        type: "error",
        message: err.message || "Gagal menghapus ulasan.",
        sqlFix: err.sqlFix,
      });
    } finally {
      setIsDeletingReview(false);
    }
  };

  // --- Handlers: Pengaturan ---
  const handleQrisUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingQris(true);
    try {
      const fileExt = file.name.split(".").pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `qris/${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from("images")
        .upload(filePath, file);

      if (uploadError) throw uploadError;

      const { data: urlData } = supabase.storage
        .from("images")
        .getPublicUrl(filePath);

      const url = urlData.publicUrl;
      setQrisImage(url);

      const { error: dbError } = await supabase
        .from("settings")
        .upsert({ id: "qris_image", value: { url } });

      if (dbError) throw dbError;

      pushActivity("update", "Admin memperbarui QRIS pembayaran", "QRIS Bizga");
      setNotification({
        type: "success",
        message: "QRIS berhasil diperbarui.",
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: "Gagal upload QRIS: " + err.message,
      });
    } finally {
      setIsUploadingQris(false);
    }
  };

  const handleSaveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingSettings(true);
    try {
      const { error } = await supabase.from("settings").upsert({
        id: "admin_settings",
        value: adminSettings,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
      window.dispatchEvent(new Event("bizga-admin-settings-updated"));
      pushActivity(
        "update",
        "Admin memperbarui pengaturan",
        adminSettings.catalogName
      );
      setNotification({
        type: "success",
        message: "Pengaturan aplikasi & kontak admin berhasil disimpan.",
      });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: `Gagal menyimpan pengaturan: ${err.message}`,
      });
    } finally {
      setIsSavingSettings(false);
    }
  };

  return (
    <div
      className="min-h-screen flex bg-[#FAF9FB] text-[#29232A]"
      style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif" }}
    >
      {/* Left Sidebar */}
      <AdminSidebar
        activeSection={activeSection}
        onSelectSection={(section) => {
          setActiveSection(section);
          setSelectedIds([]);
        }}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onLogout={handleLogout}
        pendingCount={pendingApprovalBusinesses.length}
        paymentCount={paymentBadgeCount}
      />

      {/* Right Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        <AdminTopbar
          activeSection={activeSection}
          adminEmail={user?.email}
          notifications={adminNotifications}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onSelectNotification={handleSelectNotification}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllUpdatesRead={handleMarkAllUpdatesRead}
          onLogout={handleLogout}
        />

        <main className="flex-1 p-4 md:p-8 max-w-[1440px] w-full mx-auto">
          {/* SECTION 0: DASHBOARD UTAMA */}
          {activeSection === "dashboard" && (
            <DashboardOverview
              businesses={businesses}
              categories={categories}
              reviews={reviews}
              loading={loading}
              sessionActivities={sessionActivities}
              billingMap={billingMap}
              monthlyFee={adminSettings.monthlyFee}
              unreadUpdatesCount={unreadUpdatesCount}
              onViewAllBusinesses={() => {
                setActiveSection("businesses");
                setActiveSubFilter("all");
              }}
              onGoToPending={() => {
                setActiveSection("businesses");
                setBusinessTab("pending");
                setActiveSubFilter("all");
              }}
              onGoToDueBills={() => {
                setActiveSection("payments");
                if (awaitingPaymentBusinesses.length > 0) {
                  setPaymentTab("initial");
                } else {
                  setPaymentTab("monthly");
                  if (dueBillsCount > 0) {
                    setMonthlyFilter("due");
                  }
                }
              }}
              onMarkAllUpdatesRead={handleMarkAllUpdatesRead}
              onApproveBusiness={(b) => handleApproveIds([b.id])}
              onRejectBusiness={(b) => {
                setRejectTargetIds([b.id]);
                setRejectReason("");
                setIsConfirmingReject(true);
              }}
              onDownloadExcel={() => handleExportExcel("all")}
            />
          )}

          {/* SECTION 1: DATA USAHA */}
          {activeSection === "businesses" && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-lg">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                  <input
                    type="text"
                    placeholder="Cari nama usaha, kategori, kelurahan, atau RT/RW..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-9 py-2.5 bg-white border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] placeholder:text-[#89818B]/70 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                  />
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#89818B] hover:text-[#29232A] cursor-pointer"
                      aria-label="Hapus kata kunci"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <div className="relative" data-excel-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenExcelMenu((prev) =>
                          prev === "businesses" ? null : "businesses"
                        )
                      }
                      disabled={businesses.length === 0}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#13573B] text-[#F8F4EE] border border-[#C59B52]/30 rounded-xl text-sm font-semibold hover:bg-[#0C3B27] transition-colors shadow-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                      title="Unduh Data Usaha dalam format Excel (.xlsx)"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#EAD6AE]" />
                      <span>Download Excel</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                    </button>

                    {openExcelMenu === "businesses" && (
                      <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-[#DFD5C8] py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => handleExportExcel("filtered")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Data Usaha (Sesuai Tab &amp; Filter)</span>
                          <span className="text-[11px] font-bold text-[#5E0D2B] tabular-nums">
                            ({filteredBusinesses.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("businesses_all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Usaha</span>
                          <span className="text-[11px] font-bold text-[#13573B] tabular-nums">
                            ({businesses.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#13573B] hover:bg-[#F0FDF4] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Lengkap (Multi-Sheet)</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                            .xlsx
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  <Link
                    to="/upload"
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#5E0D2B] text-[#F8F4EE] rounded-xl text-sm font-semibold hover:bg-[#3D071B] transition-colors shadow-xs whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4 text-[#EAD6AE]" />
                    Tambah Usaha
                  </Link>
                </div>
              </div>

              {/* Filter Kelurahan & RT/RW */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] p-3.5 md:px-4 flex flex-wrap items-center gap-3 shadow-[0_2px_10px_rgba(41,35,42,0.02)]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#89818B]">
                  <MapPin className="w-4 h-4 text-[#B8175A]" />
                  <span>Filter Wilayah:</span>
                </div>

                <select
                  value={businessKelurahanFilter}
                  onChange={(e) => {
                    setBusinessKelurahanFilter(e.target.value);
                    setSelectedIds([]);
                  }}
                  aria-label="Filter berdasarkan Kelurahan"
                  className="w-full sm:w-auto px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 cursor-pointer"
                >
                  <option value="all">Semua Kelurahan</option>
                  {DUREN_SAWIT_AREAS.map((area) => (
                    <option key={area} value={area}>
                      Kel. {area}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RT
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="01"
                      value={businessRtFilter}
                      onChange={(e) => {
                        setBusinessRtFilter(e.target.value);
                        setSelectedIds([]);
                      }}
                      aria-label="Filter berdasarkan RT"
                      className="w-20 pl-9 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RW
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="05"
                      value={businessRwFilter}
                      onChange={(e) => {
                        setBusinessRwFilter(e.target.value);
                        setSelectedIds([]);
                      }}
                      aria-label="Filter berdasarkan RW"
                      className="w-20 pl-10 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                </div>

                {(searchTerm ||
                  businessKelurahanFilter !== "all" ||
                  businessRtFilter ||
                  businessRwFilter) && (
                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-[11px] font-semibold text-[#B8175A] bg-[#FFF2F7] px-2.5 py-1 rounded-lg tabular-nums">
                      {filteredBusinesses.length} hasil
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setBusinessKelurahanFilter("all");
                        setBusinessRtFilter("");
                        setBusinessRwFilter("");
                        setSelectedIds([]);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] border border-[#EFE9EE] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  </div>
                )}
              </div>

              {/* Status Sub-tabs */}
              <div className="flex gap-2 overflow-x-auto hide-scrollbar pb-1">
                {(
                  [
                    { id: "active", label: "Katalog Aktif" },
                    { id: "pending", label: "Menunggu Persetujuan" },
                    { id: "awaiting_payment", label: "Menunggu Pembayaran" },
                    { id: "rejected", label: "Ditolak" },
                    { id: "archived", label: "Arsip Usaha" },
                  ] as const
                ).map((tab) => {
                  const count = businesses.filter(
                    (b) => b.status === tab.id
                  ).length;
                  const isActive = businessTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setBusinessTab(tab.id);
                        setActiveSubFilter("all");
                        setSelectedIds([]);
                      }}
                      className={cn(
                        "px-4 py-2 rounded-xl text-xs font-semibold transition-all border whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2",
                        isActive
                          ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                          : "bg-white text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                      )}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums opacity-80">({count})</span>
                    </button>
                  );
                })}
              </div>

              {/* Billing Sub-filter & Schedule Info (Active Tab) */}
              {businessTab === "active" && (
                <div className="bg-white rounded-2xl border border-[#EFE9EE] px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-[#89818B]">
                    <CreditCard className="w-4 h-4 text-[#B8175A] shrink-0" />
                    <span>
                      Tagihan platform bulanan (
                      <strong className="text-[#29232A]">
                        {formatRupiah(adminSettings.monthlyFee)}/bulan
                      </strong>
                      ) ditagih otomatis setiap bulan pada tanggal usaha pertama
                      kali disetujui.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveSubFilter("all")}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer",
                        activeSubFilter === "all"
                          ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                          : "bg-[#FAF9FB] text-[#89818B] border-[#EFE9EE]"
                      )}
                    >
                      Semua Aktif
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveSubFilter("due")}
                      className={cn(
                        "px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer flex items-center gap-1.5",
                        activeSubFilter === "due"
                          ? "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]"
                          : "bg-[#FAF9FB] text-[#89818B] border-[#EFE9EE]"
                      )}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Jatuh Tempo ({dueBillsCount})</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Business List (Mobile Cards + Tablet/Desktop Table) */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                {/* Mobile Card View (< md) */}
                <div className="md:hidden divide-y divide-[#EFE9EE]">
                  {loading ? (
                    <div className="py-12 text-center text-[#89818B] text-sm">
                      Memuat data usaha...
                    </div>
                  ) : filteredBusinesses.length === 0 ? (
                    <div className="py-12 px-4 text-center text-[#89818B] text-sm">
                      Tidak ada data usaha ditemukan pada status ini.
                    </div>
                  ) : (
                    filteredBusinesses.map((b) => {
                      const kel = extractBusinessKelurahan(b);
                      const billingRecord = billingMap[b.id];
                      const billing = computeBusinessBillingInfo({
                        approvedAt: b.approved_at || billingRecord?.approvedAt,
                        createdAt: b.createdAt,
                        lastPaymentDate:
                          b.last_payment_date || billingRecord?.lastPaymentDate,
                      });
                      return (
                        <div
                          key={`mobile-${b.id}`}
                          className={cn(
                            "p-4 space-y-3",
                            selectedIds.includes(b.id) && "bg-[#FFF2F7]/60"
                          )}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              className="mt-1 rounded border-[#D8CED6] text-[#B8175A] focus:ring-[#B8175A] cursor-pointer shrink-0"
                              checked={selectedIds.includes(b.id)}
                              onChange={() => toggleSelect(b.id)}
                            />
                            <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#FFF2F7] border border-[#EFE9EE] flex items-center justify-center shrink-0">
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
                                <Store className="w-5 h-5 text-[#B8175A]" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-sm text-[#29232A] truncate">
                                {b.name}
                              </p>
                              <p className="text-[11px] text-[#89818B] truncate">
                                {b.category} · {b.whatsapp}
                              </p>
                              <p className="text-[11px] font-medium text-[#29232A] mt-0.5 truncate">
                                {kel
                                  ? `Kel. ${kel} · RT ${b.rt || "00"}/RW ${b.rw || "00"}`
                                  : `RT ${b.rt || "00"}/RW ${b.rw || "00"}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#B8175A] tabular-nums">
                              {b.price || "-"}
                            </span>
                            {businessTab === "active" && (
                              <span
                                className={cn(
                                  "text-[11px] font-semibold px-2 py-0.5 rounded-md",
                                  billing.state === "paid"
                                    ? "text-[#15803D] bg-[#F0FDF4]"
                                    : billing.state === "due_soon"
                                    ? "text-[#B45309] bg-[#FFFBEB]"
                                    : "text-[#B91C1C] bg-[#FEF2F2]"
                                )}
                              >
                                {billing.statusLabel} ·{" "}
                                {formatBillingDate(billing.nextDueDate)}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {b.status === "pending" && (
                              <>
                                <button
                                  type="button"
                                  disabled={isDeletingBulk}
                                  onClick={() => handleApproveIds([b.id])}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  disabled={isDeletingBulk}
                                  onClick={() => {
                                    setRejectTargetIds([b.id]);
                                    setRejectReason("");
                                    setIsConfirmingReject(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Tolak
                                </button>
                              </>
                            )}
                            {b.status === "awaiting_payment" && (
                              <button
                                type="button"
                                disabled={isDeletingBulk}
                                onClick={() =>
                                  handleConfirmPaymentAndPublishIds([b.id])
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8175A] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Bayar &amp; Tayangkan
                              </button>
                            )}
                            {(b.status === "rejected" ||
                              b.status === "archived") && (
                              <button
                                type="button"
                                disabled={isDeletingBulk}
                                onClick={() => handleApproveIds([b.id])}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] text-[11px] font-bold cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle className="w-3.5 h-3.5" />
                                Setujui
                              </button>
                            )}
                            {b.status === "active" &&
                              billing.state !== "paid" && (
                                <button
                                  type="button"
                                  disabled={isDeletingBulk}
                                  onClick={() => handleMarkPaidIds([b.id])}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8175A] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                >
                                  <CheckCircle className="w-3.5 h-3.5" />
                                  Lunas
                                </button>
                              )}
                            <div className="ml-auto flex items-center gap-1">
                              {b.status === "active" && (
                                <button
                                  type="button"
                                  disabled={isDeletingBulk}
                                  onClick={() => {
                                    setArchiveTargetIds([b.id]);
                                    setIsConfirmingArchive(true);
                                  }}
                                  className="p-2 rounded-lg text-[#89818B] hover:text-[#5E0D2B] bg-[#FAF9FB] cursor-pointer disabled:opacity-50"
                                  title="Arsipkan"
                                >
                                  <Archive className="w-4 h-4" />
                                </button>
                              )}
                              <Link
                                to={`/admin/edit/${b.id}`}
                                className="p-2 rounded-lg text-[#89818B] hover:text-[#B8175A] bg-[#FAF9FB]"
                                title="Edit"
                              >
                                <Edit className="w-4 h-4" />
                              </Link>
                              <Link
                                to={`/bisnis/${b.id}`}
                                className="p-2 rounded-lg text-[#89818B] hover:text-[#B8175A] bg-[#FAF9FB]"
                                title="Lihat"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </Link>
                              <button
                                type="button"
                                disabled={isDeletingBulk}
                                onClick={() => {
                                  setDeleteTargetIds([b.id]);
                                  setIsConfirmingDelete(true);
                                }}
                                className="p-2 rounded-lg text-[#B91C1C] bg-[#FEF2F2] cursor-pointer disabled:opacity-50"
                                title="Hapus Permanen"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Desktop & Tablet Table View (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FAF9FB] text-[11px] font-semibold text-[#89818B] border-b border-[#EFE9EE]">
                        <th className="px-5 py-3.5 w-10">
                          <input
                            type="checkbox"
                            className="rounded border-[#D8CED6] text-[#B8175A] focus:ring-[#B8175A] cursor-pointer"
                            checked={
                              selectedIds.length ===
                                filteredBusinesses.length &&
                              filteredBusinesses.length > 0
                            }
                            onChange={toggleSelectAll}
                          />
                        </th>
                        <th className="px-4 py-3.5">Usaha</th>
                        <th className="px-4 py-3.5">Kategori</th>
                        <th className="px-4 py-3.5">Kontak</th>
                        <th className="px-4 py-3.5">Harga</th>
                        <th className="px-4 py-3.5">Lokasi</th>
                        {businessTab === "active" && (
                          <th className="px-4 py-3.5">Tagihan Platform</th>
                        )}
                        <th className="px-5 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9EE]">
                      {loading ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-16 text-center text-[#89818B] text-sm"
                          >
                            Memuat data usaha...
                          </td>
                        </tr>
                      ) : (
                        filteredBusinesses.map((b) => {
                          const billingRecord = billingMap[b.id];
                          const billing = computeBusinessBillingInfo({
                            approvedAt:
                              b.approved_at || billingRecord?.approvedAt,
                            createdAt: b.createdAt,
                            lastPaymentDate:
                              b.last_payment_date ||
                              billingRecord?.lastPaymentDate,
                          });
                          const normalizedPhone = (b.whatsapp || "")
                            .replace(/\D/g, "")
                            .replace(/^0/, "62");
                          const waBillUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
                            `Halo Kak pengelola *${b.name}*, mengingatkan tagihan platform website Bizga sebesar *${formatRupiah(
                              adminSettings.monthlyFee
                            )}* (jadwal bulanan setiap tanggal ${
                              billing.anchorDay || "-"
                            }, jatuh tempo ${formatBillingDate(
                              billing.nextDueDate
                            )}). Terima kasih!`
                          )}`;

                          return (
                            <tr
                              key={b.id}
                              className={cn(
                                "hover:bg-[#FAF9FB] transition-colors",
                                selectedIds.includes(b.id) && "bg-[#FFF2F7]/60"
                              )}
                            >
                              <td className="px-5 py-3.5">
                                <input
                                  type="checkbox"
                                  className="rounded border-[#D8CED6] text-[#B8175A] focus:ring-[#B8175A] cursor-pointer"
                                  checked={selectedIds.includes(b.id)}
                                  onChange={() => toggleSelect(b.id)}
                                />
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="flex items-center gap-3 min-w-[170px]">
                                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#FFF2F7] border border-[#EFE9EE] flex items-center justify-center shrink-0">
                                    {b.photoURL ? (
                                      <img
                                        src={normalizeImageUrl(b.photoURL)}
                                        alt={b.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                          e.currentTarget.style.display =
                                            "none";
                                        }}
                                      />
                                    ) : (
                                      <Store className="w-4 h-4 text-[#B8175A]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-sm text-[#29232A] truncate max-w-[200px]">
                                      {b.name}
                                    </p>
                                    <p className="text-[11px] text-[#89818B] tabular-nums">
                                      Daftar:{" "}
                                      {b.createdAt
                                        ? new Date(
                                            b.createdAt
                                          ).toLocaleDateString("id-ID")
                                        : "-"}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#89818B] whitespace-nowrap">
                                {b.category}
                              </td>
                              <td className="px-4 py-3.5 text-xs font-medium text-[#29232A] tabular-nums whitespace-nowrap">
                                {b.whatsapp}
                              </td>
                              <td className="px-4 py-3.5 text-xs font-semibold text-[#B8175A] tabular-nums whitespace-nowrap">
                                {b.price || "-"}
                              </td>
                              <td className="px-4 py-3.5 text-xs font-medium text-[#29232A] tabular-nums whitespace-nowrap">
                                {(() => {
                                  const kel = extractBusinessKelurahan(b);
                                  return kel
                                    ? `Kel. ${kel} · RT ${b.rt || "00"}/RW ${
                                        b.rw || "00"
                                      }`
                                    : `RT ${b.rt || "00"} / RW ${b.rw || "00"}`;
                                })()}
                              </td>
                              {businessTab === "active" && (
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "text-[11px] font-semibold px-2 py-0.5 rounded-md",
                                          billing.state === "paid"
                                            ? "text-[#15803D] bg-[#F0FDF4]"
                                            : billing.state === "due_soon"
                                            ? "text-[#B45309] bg-[#FFFBEB]"
                                            : "text-[#B91C1C] bg-[#FEF2F2]"
                                        )}
                                      >
                                        {billing.statusLabel}
                                      </span>
                                      <span className="text-[11px] font-bold text-[#29232A] tabular-nums">
                                        {formatRupiah(adminSettings.monthlyFee)}
                                      </span>
                                    </div>
                                    <p className="text-[10px] text-[#89818B] tabular-nums">
                                      Berikutnya:{" "}
                                      {formatBillingDate(billing.nextDueDate)}
                                      {billing.anchorDay
                                        ? ` (tgl ${billing.anchorDay})`
                                        : ""}
                                    </p>
                                  </div>
                                </td>
                              )}
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  {b.status === "pending" && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isDeletingBulk}
                                        onClick={() => handleApproveIds([b.id])}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#15803D] text-white hover:bg-[#166534] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                        title="Setujui Usaha (Lanjut ke Pembayaran)"
                                      >
                                        <CheckCircle className="w-3.5 h-3.5" />
                                        Setujui
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDeletingBulk}
                                        onClick={() => {
                                          setRejectTargetIds([b.id]);
                                          setRejectReason("");
                                          setIsConfirmingReject(true);
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                        title="Tolak Usaha"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        Tolak
                                      </button>
                                    </>
                                  )}

                                  {b.status === "awaiting_payment" && (
                                    <>
                                      <button
                                        type="button"
                                        disabled={isDeletingBulk}
                                        onClick={() =>
                                          handleConfirmPaymentAndPublishIds([
                                            b.id,
                                          ])
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8175A] text-white hover:bg-[#9D134C] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                        title="Konfirmasi Pembayaran & Tayangkan"
                                      >
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Bayar &amp; Tayangkan
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setActiveSection("payments");
                                          setPaymentTab("initial");
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#DBEAFE] text-[11px] font-bold transition-colors cursor-pointer"
                                        title="Buka Menu Pembayaran"
                                      >
                                        <CreditCard className="w-3.5 h-3.5" />
                                        Pembayaran
                                      </button>
                                      <button
                                        type="button"
                                        disabled={isDeletingBulk}
                                        onClick={() => {
                                          setRejectTargetIds([b.id]);
                                          setRejectReason("");
                                          setIsConfirmingReject(true);
                                        }}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                        title="Tolak Usaha"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        Tolak
                                      </button>
                                    </>
                                  )}

                                  {(b.status === "rejected" ||
                                    b.status === "archived") && (
                                    <button
                                      type="button"
                                      disabled={isDeletingBulk}
                                      onClick={() => handleApproveIds([b.id])}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                      title="Setujui & Masuk ke Pembayaran"
                                    >
                                      <CheckCircle className="w-3.5 h-3.5" />
                                      Setujui (Lanjut Bayar)
                                    </button>
                                  )}

                                  {b.status === "active" &&
                                    billing.state !== "paid" && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isDeletingBulk}
                                          onClick={() =>
                                            handleMarkPaidIds([b.id])
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8175A] text-white hover:bg-[#9D134C] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                          title="Konfirmasi Tagihan Lunas"
                                        >
                                          <CheckCircle className="w-3.5 h-3.5" />
                                          Lunas
                                        </button>
                                        {normalizedPhone && (
                                          <a
                                            href={waBillUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-[11px] font-bold transition-colors"
                                            title="Kirim Pengingat Tagihan via WhatsApp"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            Tagih
                                          </a>
                                        )}
                                      </>
                                    )}

                                  {b.status === "active" && (
                                    <button
                                      type="button"
                                      disabled={isDeletingBulk}
                                      onClick={() => {
                                        setArchiveTargetIds([b.id]);
                                        setIsConfirmingArchive(true);
                                      }}
                                      className="p-2 rounded-lg text-[#89818B] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] transition-colors cursor-pointer disabled:opacity-50"
                                      title="Arsipkan Usaha"
                                    >
                                      <Archive className="w-4 h-4" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleShare(b)}
                                    className="p-2 rounded-lg text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] transition-colors cursor-pointer"
                                    title="Bagikan"
                                  >
                                    <Share2 className="w-4 h-4" />
                                  </button>
                                  <Link
                                    to={`/admin/edit/${b.id}`}
                                    className="p-2 rounded-lg text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] transition-colors"
                                    title="Edit"
                                  >
                                    <Edit className="w-4 h-4" />
                                  </Link>
                                  <Link
                                    to={`/bisnis/${b.id}`}
                                    className="p-2 rounded-lg text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] transition-colors"
                                    title="Lihat"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                  </Link>
                                  <button
                                    type="button"
                                    disabled={isDeletingBulk}
                                    onClick={() => {
                                      setDeleteTargetIds([b.id]);
                                      setIsConfirmingDelete(true);
                                    }}
                                    className="p-2 rounded-lg text-[#89818B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors cursor-pointer disabled:opacity-50"
                                    title="Hapus Permanen dari Platform"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  {!loading && filteredBusinesses.length === 0 && (
                    <div className="py-16 text-center text-[#89818B] text-sm">
                      Tidak ada data usaha ditemukan pada status ini.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 1B: PEMBAYARAN PLATFORM */}
          {activeSection === "payments" && (
            <div className="space-y-6">
              {/* Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#89818B]">
                      Menunggu Pembayaran Awal
                    </p>
                    <p className="text-2xl font-extrabold text-[#29232A] tabular-nums mt-1">
                      {awaitingPaymentBusinesses.length}
                    </p>
                    <p className="text-[11px] text-[#B8175A] font-medium mt-0.5">
                      Wajib bayar sebelum tayang di Bizga
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#89818B]">
                      Tagihan Bulanan Jatuh Tempo
                    </p>
                    <p className="text-2xl font-extrabold text-[#29232A] tabular-nums mt-1">
                      {dueBillsCount}
                    </p>
                    <p className="text-[11px] text-[#89818B] mt-0.5">
                      Perlu konfirmasi atau pengingat WA
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#FFFBEB] text-[#B45309] flex items-center justify-center shrink-0">
                    <CreditCard className="w-5 h-5" />
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-[#EFE9EE] p-5 shadow-[0_2px_10px_rgba(41,35,42,0.03)] flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#89818B]">
                      Aktif &amp; Lunas Bulan Ini
                    </p>
                    <p className="text-2xl font-extrabold text-[#29232A] tabular-nums mt-1">
                      {paidMonthlyCount}
                    </p>
                    <p className="text-[11px] text-[#15803D] font-semibold mt-0.5 tabular-nums">
                      Tarif: {formatRupiah(adminSettings.monthlyFee)}/bulan
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-xl bg-[#F0FDF4] text-[#15803D] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                </div>
              </div>

              {/* Search & Sub-Tabs */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex gap-2 overflow-x-auto hide-scrollbar">
                  <button
                    type="button"
                    onClick={() => setPaymentTab("initial")}
                    className={cn(
                      "px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap",
                      paymentTab === "initial"
                        ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                        : "bg-white text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                    )}
                  >
                    <span>Pembayaran Awal (Sebelum Tayang)</span>
                    <span className="tabular-nums opacity-80">
                      ({awaitingPaymentBusinesses.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentTab("monthly")}
                    className={cn(
                      "px-4 py-2.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer flex items-center gap-2 whitespace-nowrap",
                      paymentTab === "monthly"
                        ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                        : "bg-white text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                    )}
                  >
                    <span>Tagihan Bulanan Platform</span>
                    <span className="tabular-nums opacity-80">
                      ({businesses.filter((b) => b.status === "active").length})
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2.5 flex-1 max-w-lg">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                    <input
                      type="text"
                      placeholder="Cari usaha, kelurahan, RT/RW, atau WhatsApp..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#89818B] hover:text-[#29232A] cursor-pointer"
                        aria-label="Hapus pencarian"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="relative" data-excel-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenExcelMenu((prev) =>
                          prev === "payments" ? null : "payments"
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#13573B] text-[#F8F4EE] rounded-xl text-xs font-semibold hover:bg-[#0C3B27] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title="Download Excel Data Pembayaran"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#EAD6AE]" />
                      <span className="hidden sm:inline">Download Excel</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                    </button>

                    {openExcelMenu === "payments" && (
                      <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-[#DFD5C8] py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() =>
                            handleExportExcel(
                              paymentTab === "initial"
                                ? "payments_initial"
                                : "payments_monthly"
                            )
                          }
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Pembayaran Sesuai Tab &amp; Filter</span>
                          <span className="text-[11px] font-bold text-[#5E0D2B] tabular-nums">
                            (
                            {paymentTab === "initial"
                              ? filteredAwaitingPayments.length
                              : filteredMonthlyBills.length}
                            )
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("payments_all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Pembayaran</span>
                          <span className="text-[11px] font-bold text-[#13573B] tabular-nums">
                            (
                            {
                              businesses.filter(
                                (b) =>
                                  b.status === "awaiting_payment" ||
                                  b.status === "active"
                              ).length
                            }
                            )
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#13573B] hover:bg-[#F0FDF4] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Lengkap (Multi-Sheet)</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                            .xlsx
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Filter Kelurahan & RT/RW (Pembayaran) */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] p-3.5 md:px-4 flex flex-wrap items-center gap-3 shadow-[0_2px_10px_rgba(41,35,42,0.02)]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#89818B]">
                  <MapPin className="w-4 h-4 text-[#B8175A]" />
                  <span>Filter Wilayah:</span>
                </div>

                <select
                  value={paymentKelurahanFilter}
                  onChange={(e) => setPaymentKelurahanFilter(e.target.value)}
                  aria-label="Filter pembayaran berdasarkan Kelurahan"
                  className="w-full sm:w-auto px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 cursor-pointer"
                >
                  <option value="all">Semua Kelurahan</option>
                  {DUREN_SAWIT_AREAS.map((area) => (
                    <option key={area} value={area}>
                      Kel. {area}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RT
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="01"
                      value={paymentRtFilter}
                      onChange={(e) => setPaymentRtFilter(e.target.value)}
                      aria-label="Filter pembayaran berdasarkan RT"
                      className="w-20 pl-9 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RW
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="05"
                      value={paymentRwFilter}
                      onChange={(e) => setPaymentRwFilter(e.target.value)}
                      aria-label="Filter pembayaran berdasarkan RW"
                      className="w-20 pl-10 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                </div>

                {(searchTerm ||
                  paymentKelurahanFilter !== "all" ||
                  paymentRtFilter ||
                  paymentRwFilter) && (
                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-[11px] font-semibold text-[#B8175A] bg-[#FFF2F7] px-2.5 py-1 rounded-lg tabular-nums">
                      {paymentTab === "initial"
                        ? filteredAwaitingPayments.length
                        : filteredMonthlyBills.length}{" "}
                      hasil
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchTerm("");
                        setPaymentKelurahanFilter("all");
                        setPaymentRtFilter("");
                        setPaymentRwFilter("");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] border border-[#EFE9EE] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  </div>
                )}
              </div>

              {/* Payment Tab 1: Initial Pay-Before-Publish */}
              {paymentTab === "initial" && (
                <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                  <div className="px-6 py-4 border-b border-[#EFE9EE] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#FAF9FB]/60">
                    <p className="text-xs text-[#89818B]">
                      Usaha di bawah ini sudah <strong className="text-[#29232A]">disetujui Admin</strong>, namun baru akan tayang di katalog publik setelah konfirmasi pembayaran awal.
                    </p>
                    <span className="text-xs font-bold text-[#B8175A] tabular-nums shrink-0">
                      Biaya: {formatRupiah(adminSettings.monthlyFee)}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#FAF9FB] text-[11px] font-semibold text-[#89818B] border-b border-[#EFE9EE]">
                          <th className="px-6 py-3.5">Usaha</th>
                          <th className="px-4 py-3.5">Kontak</th>
                          <th className="px-4 py-3.5">Kelurahan &amp; RT/RW</th>
                          <th className="px-4 py-3.5">Tgl Disetujui</th>
                          <th className="px-4 py-3.5">Tagihan Awal</th>
                          <th className="px-6 py-3.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFE9EE]">
                        {filteredAwaitingPayments.map((b) => {
                          const approvedIso =
                            b.approved_at ||
                            billingMap[b.id]?.approvedAt ||
                            b.updatedAt ||
                            b.createdAt;
                          const kel = extractBusinessKelurahan(b);
                          const normalizedPhone = (b.whatsapp || "")
                            .replace(/\D/g, "")
                            .replace(/^0/, "62");
                          const waInitialUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
                            `Halo Kak pengelola *${b.name}*! Usaha Anda sudah *Disetujui Admin Bizga*. Silakan selesaikan pembayaran platform awal sebesar *${formatRupiah(
                              adminSettings.monthlyFee
                            )}* agar usaha langsung tayang di katalog Duren Sawit. Cek menu Riwayat di website Bizga untuk QRIS pembayaran ya!`
                          )}`;

                          return (
                            <tr
                              key={b.id}
                              className="hover:bg-[#FAF9FB] transition-colors"
                            >
                              <td className="px-6 py-4">
                                <div className="flex items-center gap-3 min-w-[180px]">
                                  <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#FFF2F7] border border-[#EFE9EE] flex items-center justify-center shrink-0">
                                    {b.photoURL ? (
                                      <img
                                        src={normalizeImageUrl(b.photoURL)}
                                        alt={b.name}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <Store className="w-4 h-4 text-[#B8175A]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="font-semibold text-sm text-[#29232A] truncate max-w-[200px]">
                                      {b.name}
                                    </p>
                                    <p className="text-xs text-[#89818B]">
                                      {b.category}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-4 text-xs font-medium text-[#29232A] tabular-nums whitespace-nowrap">
                                {b.whatsapp}
                              </td>
                              <td className="px-4 py-4 text-xs text-[#29232A] whitespace-nowrap">
                                {kel ? `Kel. ${kel} · ` : ""}RT {b.rt || "00"}
                                /RW {b.rw || "00"}
                              </td>
                              <td className="px-4 py-4 text-xs text-[#89818B] tabular-nums whitespace-nowrap">
                                {formatBillingDate(approvedIso)}
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <span className="inline-block px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] text-xs font-bold tabular-nums">
                                  {formatRupiah(adminSettings.monthlyFee)}
                                </span>
                              </td>
                              <td className="px-6 py-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={isDeletingBulk}
                                    onClick={() =>
                                      handleConfirmPaymentAndPublishIds([b.id])
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B8175A] text-white hover:bg-[#9D134C] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Konfirmasi Bayar &amp; Tayangkan
                                  </button>
                                  {normalizedPhone && (
                                    <a
                                      href={waInitialUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-xs font-bold transition-colors"
                                      title="Tagih Pembayaran Awal via WhatsApp"
                                    >
                                      <MessageCircle className="w-3.5 h-3.5" />
                                      Tagih WA
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    disabled={isDeletingBulk}
                                    onClick={() => {
                                      setRejectTargetIds([b.id]);
                                      setRejectReason("");
                                      setIsConfirmingReject(true);
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    Tolak
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {filteredAwaitingPayments.length === 0 && (
                      <div className="py-16 text-center space-y-1.5">
                        <CheckCircle2 className="w-7 h-7 text-[#89818B]/40 mx-auto" />
                        <p className="text-sm font-semibold text-[#29232A]">
                          Tidak ada usaha menunggu pembayaran awal
                        </p>
                        <p className="text-xs text-[#89818B]">
                          Saat Admin menyetujui pendaftaran baru di Data Usaha,
                          usahanya akan muncul di sini sebelum tayang.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Payment Tab 2: Recurring Monthly Bills */}
              {paymentTab === "monthly" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: "all", label: "Semua Aktif" },
                        { id: "due", label: `Jatuh Tempo (${dueBillsCount})` },
                        { id: "paid", label: `Sudah Lunas (${paidMonthlyCount})` },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setMonthlyFilter(pill.id)}
                        className={cn(
                          "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer tabular-nums",
                          monthlyFilter === pill.id
                            ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                            : "bg-white text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                        )}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#FAF9FB] text-[11px] font-semibold text-[#89818B] border-b border-[#EFE9EE]">
                            <th className="px-6 py-3.5">Usaha</th>
                            <th className="px-4 py-3.5">Kontak</th>
                            <th className="px-4 py-3.5">Jadwal Bulanan</th>
                            <th className="px-4 py-3.5">Jatuh Tempo</th>
                            <th className="px-4 py-3.5">Status</th>
                            <th className="px-4 py-3.5">Nominal</th>
                            <th className="px-6 py-3.5 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFE9EE]">
                          {filteredMonthlyBills.map((b) => {
                            const billingRecord = billingMap[b.id];
                            const billing = computeBusinessBillingInfo({
                              approvedAt:
                                b.approved_at || billingRecord?.approvedAt,
                              createdAt: b.createdAt,
                              lastPaymentDate:
                                b.last_payment_date ||
                                billingRecord?.lastPaymentDate,
                            });
                            const normalizedPhone = (b.whatsapp || "")
                              .replace(/\D/g, "")
                              .replace(/^0/, "62");
                            const waBillUrl = `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
                              `Halo Kak pengelola *${b.name}*, mengingatkan tagihan platform website Bizga sebesar *${formatRupiah(
                                adminSettings.monthlyFee
                              )}* (jadwal bulanan setiap tanggal ${
                                billing.anchorDay || "-"
                              }, jatuh tempo ${formatBillingDate(
                                billing.nextDueDate
                              )}). Terima kasih!`
                            )}`;

                            return (
                              <tr
                                key={b.id}
                                className="hover:bg-[#FAF9FB] transition-colors"
                              >
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-3 min-w-[170px]">
                                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-[#FFF2F7] border border-[#EFE9EE] flex items-center justify-center shrink-0">
                                      {b.photoURL ? (
                                        <img
                                          src={normalizeImageUrl(b.photoURL)}
                                          alt={b.name}
                                          referrerPolicy="no-referrer"
                                          className="w-full h-full object-cover"
                                        />
                                      ) : (
                                        <Store className="w-4 h-4 text-[#B8175A]" />
                                      )}
                                    </div>
                                      <div className="min-w-0">
                                        <p className="font-semibold text-sm text-[#29232A] truncate max-w-[190px]">
                                          {b.name}
                                        </p>
                                        <p className="text-xs text-[#89818B]">
                                          {b.category}
                                        </p>
                                        <p className="text-[11px] text-[#89818B]/90 tabular-nums mt-0.5">
                                          {extractBusinessKelurahan(b)
                                            ? `Kel. ${extractBusinessKelurahan(b)} · `
                                            : ""}
                                          RT {b.rt || "00"}/RW {b.rw || "00"}
                                        </p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-4 py-4 text-xs font-medium text-[#29232A] tabular-nums whitespace-nowrap">
                                    {b.whatsapp}
                                  </td>
                                <td className="px-4 py-4 text-xs font-semibold text-[#29232A] tabular-nums whitespace-nowrap">
                                  Setiap Tgl {billing.anchorDay || "-"}
                                </td>
                                <td className="px-4 py-4 text-xs text-[#89818B] tabular-nums whitespace-nowrap">
                                  {formatBillingDate(billing.nextDueDate)}
                                </td>
                                <td className="px-4 py-4 whitespace-nowrap">
                                  <span
                                    className={cn(
                                      "text-[11px] font-semibold px-2.5 py-1 rounded-md",
                                      billing.state === "paid"
                                        ? "text-[#15803D] bg-[#F0FDF4]"
                                        : billing.state === "due_soon"
                                        ? "text-[#B45309] bg-[#FFFBEB]"
                                        : "text-[#B91C1C] bg-[#FEF2F2]"
                                    )}
                                  >
                                    {billing.statusLabel}
                                  </span>
                                </td>
                                <td className="px-4 py-4 text-xs font-bold text-[#29232A] tabular-nums whitespace-nowrap">
                                  {formatRupiah(adminSettings.monthlyFee)}
                                </td>
                                <td className="px-6 py-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    {billing.state !== "paid" && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isDeletingBulk}
                                          onClick={() =>
                                            handleMarkPaidIds([b.id])
                                          }
                                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#B8175A] text-white hover:bg-[#9D134C] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                                        >
                                          <CheckCircle className="w-3.5 h-3.5" />
                                          Tandai Lunas
                                        </button>
                                        {normalizedPhone && (
                                          <a
                                            href={waBillUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] text-[#15803D] hover:bg-[#DCFCE7] text-xs font-bold transition-colors"
                                          >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            Tagih WA
                                          </a>
                                        )}
                                      </>
                                    )}
                                    {billing.state === "paid" && (
                                      <span className="text-[11px] text-[#89818B] font-medium">
                                        Terjadwal Bulan Depan
                                      </span>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                      {filteredMonthlyBills.length === 0 && (
                        <div className="py-16 text-center text-[#89818B] text-sm">
                          Tidak ada tagihan usaha sesuai filter.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 2: KATEGORI USAHA */}
          {activeSection === "categories" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] p-6 space-y-5 h-fit">
                <div>
                  <h2 className="text-base font-bold text-[#29232A]">
                    Tambah Kategori Baru
                  </h2>
                  <p className="text-xs text-[#89818B] mt-1 leading-relaxed">
                    Kategori akan tampil di Halaman Utama, Katalog, dan Form
                    Pendaftaran Usaha.
                  </p>
                </div>
                <form onSubmit={handleAddCategory} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#29232A]">
                      Nama Kategori
                    </label>
                    <input
                      type="text"
                      placeholder="Contoh: Kesehatan & Kecantikan"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      className="w-full px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={categorySaving || !newCategoryName.trim()}
                    className="w-full py-2.5 px-4 bg-[#B8175A] text-white font-semibold text-sm rounded-xl hover:bg-[#9D134C] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {categorySaving ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Plus className="w-4 h-4" />
                    )}
                    Tambah Kategori
                  </button>
                </form>

                <div className="pt-4 border-t border-[#EFE9EE]">
                  <button
                    type="button"
                    onClick={handleResetCategories}
                    disabled={categorySaving}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#89818B] hover:text-[#B8175A] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Kembalikan ke Kategori Default
                  </button>
                </div>
              </div>

              <div className="lg:col-span-2 bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                <div className="px-6 py-4 border-b border-[#EFE9EE] flex items-center justify-between">
                  <h2 className="text-base font-bold text-[#29232A]">
                    Daftar Kategori Usaha
                  </h2>
                  <span className="text-xs font-semibold text-[#89818B] tabular-nums">
                    {categories.length} Kategori
                  </span>
                </div>
                <div className="divide-y divide-[#EFE9EE]">
                  {categories.map((cat) => {
                    const count = businesses.filter(
                      (b) => b.category === cat
                    ).length;
                    const isEditing = editingCategory?.oldName === cat;

                    return (
                      <div
                        key={cat}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9FB] transition-colors"
                      >
                        {isEditing ? (
                          <div className="flex items-center gap-2 flex-1">
                            <input
                              type="text"
                              value={editingCategory.newName}
                              onChange={(e) =>
                                setEditingCategory({
                                  ...editingCategory,
                                  newName: e.target.value,
                                })
                              }
                              className="flex-1 px-3 py-2 bg-white border border-[#E9A8C6] rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                            />
                            <button
                              type="button"
                              onClick={handleRenameCategory}
                              disabled={categorySaving}
                              className="px-3.5 py-2 bg-[#B8175A] text-white rounded-xl text-xs font-semibold hover:bg-[#9D134C] cursor-pointer"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingCategory(null)}
                              className="px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl text-xs font-semibold hover:text-[#29232A] cursor-pointer"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-[#FFF2F7] text-[#B8175A] flex items-center justify-center shrink-0">
                                <Tag className="w-4 h-4" />
                              </div>
                              <div>
                                <p className="font-semibold text-sm text-[#29232A]">
                                  {cat}
                                </p>
                                <p className="text-xs text-[#89818B] tabular-nums">
                                  {count} usaha terdaftar
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingCategory({
                                    oldName: cat,
                                    newName: cat,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#29232A] bg-[#FAF9FB] border border-[#EFE9EE] hover:border-[#E9A8C6] hover:text-[#B8175A] transition-colors cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Ubah
                              </button>
                              <button
                                type="button"
                                onClick={() => setCategoryToDelete(cat)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Hapus
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 3: ALAMAT & LOKASI */}
          {activeSection === "locations" && (
            <div className="space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 flex-1 max-w-lg">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                    <input
                      type="text"
                      placeholder="Cari nama usaha, kelurahan, alamat, atau RT/RW..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                    />
                    {searchTerm && (
                      <button
                        type="button"
                        onClick={() => setSearchTerm("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#89818B] hover:text-[#29232A] cursor-pointer"
                        aria-label="Hapus pencarian"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="relative" data-excel-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenExcelMenu((prev) =>
                          prev === "locations" ? null : "locations"
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#13573B] text-[#F8F4EE] rounded-xl text-xs font-semibold hover:bg-[#0C3B27] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title="Download Excel Data Lokasi Usaha"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#EAD6AE]" />
                      <span className="hidden sm:inline">Download Excel</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                    </button>

                    {openExcelMenu === "locations" && (
                      <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-[#DFD5C8] py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => handleExportExcel("locations")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Lokasi Sesuai Filter Wilayah</span>
                          <span className="text-[11px] font-bold text-[#5E0D2B] tabular-nums">
                            ({filteredLocations.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("locations_all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Lokasi Usaha</span>
                          <span className="text-[11px] font-bold text-[#13573B] tabular-nums">
                            ({businesses.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#13573B] hover:bg-[#F0FDF4] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Lengkap (Multi-Sheet)</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                            .xlsx
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Filter Kelurahan & RT/RW (Lokasi) */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] p-3.5 md:px-4 space-y-3 shadow-[0_2px_10px_rgba(41,35,42,0.02)]">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#89818B]">
                    <MapPin className="w-4 h-4 text-[#B8175A]" />
                    <span>Filter Wilayah:</span>
                  </div>

                  <select
                    value={locationKelurahanFilter}
                    onChange={(e) => setLocationKelurahanFilter(e.target.value)}
                    aria-label="Filter lokasi berdasarkan Kelurahan"
                    className="w-full sm:w-auto px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 cursor-pointer"
                  >
                    <option value="all">Semua Kelurahan</option>
                    {DUREN_SAWIT_AREAS.map((area) => (
                      <option key={area} value={area}>
                        Kel. {area}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                        RT
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={3}
                        placeholder="01"
                        value={locationRtFilter}
                        onChange={(e) => setLocationRtFilter(e.target.value)}
                        aria-label="Filter lokasi berdasarkan RT"
                        className="w-20 pl-9 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                      />
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                        RW
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={3}
                        placeholder="05"
                        value={locationRwFilter}
                        onChange={(e) => setLocationRwFilter(e.target.value)}
                        aria-label="Filter lokasi berdasarkan RW"
                        className="w-20 pl-10 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                      />
                    </div>
                  </div>

                  {(searchTerm ||
                    locationKelurahanFilter !== "all" ||
                    locationRtFilter ||
                    locationRwFilter) && (
                    <div className="flex items-center gap-2 ml-auto">
                      <span className="text-[11px] font-semibold text-[#B8175A] bg-[#FFF2F7] px-2.5 py-1 rounded-lg tabular-nums">
                        {filteredLocations.length} hasil
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm("");
                          setLocationKelurahanFilter("all");
                          setLocationRtFilter("");
                          setLocationRwFilter("");
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] border border-[#EFE9EE] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-1 border-t border-[#EFE9EE]">
                  <button
                    type="button"
                    onClick={() => setLocationKelurahanFilter("all")}
                    className={cn(
                      "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer tabular-nums whitespace-nowrap",
                      locationKelurahanFilter === "all"
                        ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                        : "bg-[#FAF9FB] text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                    )}
                  >
                    Semua Kelurahan ({businesses.length})
                  </button>
                  {DUREN_SAWIT_AREAS.map((area) => {
                    const count = businesses.filter(
                      (b) =>
                        extractBusinessKelurahan(b).toLowerCase() ===
                        area.toLowerCase()
                    ).length;
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => setLocationKelurahanFilter(area)}
                        className={cn(
                          "px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer tabular-nums whitespace-nowrap",
                          locationKelurahanFilter === area
                            ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                            : "bg-[#FAF9FB] text-[#89818B] border-[#EFE9EE] hover:text-[#29232A]"
                        )}
                      >
                        {area} ({count})
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#FAF9FB] text-[11px] font-semibold text-[#89818B] border-b border-[#EFE9EE]">
                        <th className="px-6 py-3.5">Usaha</th>
                        <th className="px-4 py-3.5">Kelurahan</th>
                        <th className="px-4 py-3.5">RT / RW</th>
                        <th className="px-4 py-3.5">Alamat &amp; Patokan</th>
                        <th className="px-4 py-3.5">Google Maps</th>
                        <th className="px-6 py-3.5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE9EE]">
                      {filteredLocations.map((b) => {
                        const kel = extractBusinessKelurahan(b);
                        const mapsUrl = buildGoogleMapsOpenUrl({
                          linkMaps: b.linkMaps,
                          latitude: b.latitude,
                          longitude: b.longitude,
                          name: b.name,
                          alamat: b.alamat || b.address,
                          kelurahan: kel,
                          rt: b.rt,
                          rw: b.rw,
                        });
                        return (
                          <tr
                            key={b.id}
                            className="hover:bg-[#FAF9FB] transition-colors"
                          >
                            <td className="px-6 py-4">
                              <p className="font-semibold text-sm text-[#29232A]">
                                {b.name}
                              </p>
                              <p className="text-xs text-[#89818B]">
                                {b.category}
                              </p>
                            </td>
                            <td className="px-4 py-4">
                              {kel ? (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FFF2F7] text-[#B8175A] text-xs font-semibold whitespace-nowrap">
                                  <MapPin className="w-3 h-3" />
                                  {kel}
                                </span>
                              ) : (
                                <span className="text-xs text-[#89818B]">
                                  Belum diatur
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <span className="text-xs font-semibold text-[#29232A] tabular-nums whitespace-nowrap">
                                RT {b.rt || "00"} / RW {b.rw || "00"}
                              </span>
                            </td>
                            <td className="px-4 py-4 max-w-xs">
                              <p className="text-xs font-medium text-[#29232A] line-clamp-2">
                                {stripKelurahanSuffix(b.alamat || b.address) ||
                                  "-"}
                              </p>
                              {b.patokan && (
                                <p className="text-[11px] text-[#89818B] mt-0.5 line-clamp-1">
                                  Patokan: {b.patokan}
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-4">
                              <a
                                href={mapsUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8175A] hover:underline whitespace-nowrap"
                              >
                                <Globe className="w-3.5 h-3.5" />
                                {b.linkMaps ? "Lihat Pin Maps" : "Cari di Maps"}
                              </a>
                            </td>
                            <td className="px-6 py-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => openEditLocation(b)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FFF2F7] text-[#B8175A] hover:bg-[#FCE2EE] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                              >
                                <Edit className="w-3.5 h-3.5" />
                                Edit Lokasi
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {filteredLocations.length === 0 && (
                    <div className="py-16 text-center text-[#89818B] text-sm">
                      Tidak ada data lokasi sesuai filter.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: ULASAN & RATING */}
          {activeSection === "reviews" && (
            <div className="space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5 flex-1 max-w-lg">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                    <input
                      type="text"
                      placeholder="Cari pengulas, komentar, usaha, kelurahan, RT/RW..."
                      value={reviewSearch}
                      onChange={(e) => setReviewSearch(e.target.value)}
                      className="w-full pl-10 pr-8 py-2.5 bg-white border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                    />
                    {reviewSearch && (
                      <button
                        type="button"
                        onClick={() => setReviewSearch("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#89818B] hover:text-[#29232A] cursor-pointer"
                        aria-label="Hapus pencarian"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="relative" data-excel-menu>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenExcelMenu((prev) =>
                          prev === "reviews" ? null : "reviews"
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#13573B] text-[#F8F4EE] rounded-xl text-xs font-semibold hover:bg-[#0C3B27] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      title="Download Excel Data Ulasan"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#EAD6AE]" />
                      <span className="hidden sm:inline">Download Excel</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-80" />
                    </button>

                    {openExcelMenu === "reviews" && (
                      <div className="absolute right-0 mt-2 w-72 bg-white rounded-xl shadow-xl border border-[#DFD5C8] py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => handleExportExcel("reviews")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span>Ulasan Sesuai Filter</span>
                          <span className="text-[11px] font-bold text-[#5E0D2B] tabular-nums">
                            ({filteredReviews.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("reviews_all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-semibold text-[#1C1518] hover:bg-[#F8F4EE] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Ulasan</span>
                          <span className="text-[11px] font-bold text-[#13573B] tabular-nums">
                            ({reviews.length})
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportExcel("all")}
                          className="w-full px-4 py-2.5 text-left text-xs font-bold text-[#13573B] hover:bg-[#F0FDF4] flex items-center justify-between gap-2 cursor-pointer border-t border-[#EFE9EE]"
                        >
                          <span>Semua Data Lengkap (Multi-Sheet)</span>
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D]">
                            .xlsx
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewRatingFilter("all")}
                    className={cn(
                      "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer",
                      reviewRatingFilter === "all"
                        ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                        : "bg-white text-[#89818B] border-[#EFE9EE]"
                    )}
                  >
                    Semua Rating
                  </button>
                  {[5, 4, 3, 2, 1].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRatingFilter(star)}
                      className={cn(
                        "px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors flex items-center gap-1 cursor-pointer tabular-nums",
                        reviewRatingFilter === star
                          ? "bg-[#FFF2F7] text-[#B8175A] border-[#E9A8C6]"
                          : "bg-white text-[#89818B] border-[#EFE9EE]"
                      )}
                    >
                      <Star className="w-3.5 h-3.5 fill-current text-[#D97706]" />
                      {star}
                    </button>
                  ))}
                </div>
              </div>

              {/* Filter Kelurahan & RT/RW (Ulasan) */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] p-3.5 md:px-4 flex flex-wrap items-center gap-3 shadow-[0_2px_10px_rgba(41,35,42,0.02)]">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#89818B]">
                  <MapPin className="w-4 h-4 text-[#B8175A]" />
                  <span>Filter Wilayah:</span>
                </div>

                <select
                  value={reviewKelurahanFilter}
                  onChange={(e) => setReviewKelurahanFilter(e.target.value)}
                  aria-label="Filter ulasan berdasarkan Kelurahan"
                  className="w-full sm:w-auto px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 cursor-pointer"
                >
                  <option value="all">Semua Kelurahan</option>
                  {DUREN_SAWIT_AREAS.map((area) => (
                    <option key={area} value={area}>
                      Kel. {area}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RT
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="01"
                      value={reviewRtFilter}
                      onChange={(e) => setReviewRtFilter(e.target.value)}
                      aria-label="Filter ulasan berdasarkan RT"
                      className="w-20 pl-9 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[#89818B] pointer-events-none">
                      RW
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={3}
                      placeholder="05"
                      value={reviewRwFilter}
                      onChange={(e) => setReviewRwFilter(e.target.value)}
                      aria-label="Filter ulasan berdasarkan RW"
                      className="w-20 pl-10 pr-2.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-xs font-semibold text-[#29232A] placeholder:text-[#89818B]/60 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 tabular-nums"
                    />
                  </div>
                </div>

                {(reviewSearch ||
                  reviewRatingFilter !== "all" ||
                  reviewKelurahanFilter !== "all" ||
                  reviewRtFilter ||
                  reviewRwFilter) && (
                  <div className="flex items-center gap-2 ml-auto">
                    <span className="text-[11px] font-semibold text-[#B8175A] bg-[#FFF2F7] px-2.5 py-1 rounded-lg tabular-nums">
                      {filteredReviews.length} ulasan
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setReviewSearch("");
                        setReviewRatingFilter("all");
                        setReviewKelurahanFilter("all");
                        setReviewRtFilter("");
                        setReviewRwFilter("");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-[#89818B] hover:text-[#B8175A] hover:bg-[#FFF2F7] border border-[#EFE9EE] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  </div>
                )}
              </div>

              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] overflow-hidden">
                {reviewsLoading ? (
                  <div className="py-16 text-center text-[#89818B] text-sm">
                    Memuat ulasan...
                  </div>
                ) : filteredReviews.length > 0 ? (
                  <div className="divide-y divide-[#EFE9EE]">
                    {filteredReviews.map((rev) => {
                      const revBiz = businessByIdMap.get(rev.businessId);
                      const revKel = revBiz
                        ? extractBusinessKelurahan(revBiz)
                        : "";
                      return (
                      <div
                        key={rev.id}
                        className="p-5 md:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FAF9FB] transition-colors"
                      >
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-sm text-[#29232A]">
                              {rev.userName}
                            </span>
                            <span className="text-[#C8BCC4]">·</span>
                            <Link
                              to={`/bisnis/${rev.businessId}`}
                              className="font-semibold text-[#B8175A] hover:underline"
                            >
                              {rev.businessName}
                            </Link>
                            <span className="text-[#C8BCC4]">·</span>
                            <span className="text-[#89818B]">
                              {rev.businessCategory}
                            </span>
                            {revBiz && (
                              <>
                                <span className="text-[#C8BCC4]">·</span>
                                <span className="text-[#89818B] tabular-nums">
                                  {revKel ? `Kel. ${revKel} · ` : ""}
                                  RT {revBiz.rt || "00"}/RW {revBiz.rw || "00"}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-1 text-[#D97706]">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={cn(
                                  "w-3.5 h-3.5",
                                  s <= rev.rating
                                    ? "fill-current"
                                    : "text-[#E5DCE2]"
                                )}
                              />
                            ))}
                            <span className="text-xs font-bold text-[#29232A] ml-1 tabular-nums">
                              {rev.rating}.0
                            </span>
                            <span className="text-xs text-[#89818B] ml-2 tabular-nums">
                              {new Date(rev.createdAt).toLocaleDateString(
                                "id-ID",
                                {
                                  day: "numeric",
                                  month: "long",
                                  year: "numeric",
                                }
                              )}
                            </span>
                          </div>

                          <p className="text-sm text-[#29232A]/85 italic">
                            "{rev.comment}"
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <Link
                            to={`/bisnis/${rev.businessId}`}
                            className="px-3.5 py-2 bg-[#FAF9FB] border border-[#EFE9EE] hover:border-[#E9A8C6] text-[#29232A] rounded-xl text-xs font-semibold transition-colors"
                          >
                            Lihat Usaha
                          </Link>
                          <button
                            type="button"
                            onClick={() => setReviewToDelete(rev)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-16 text-center space-y-2">
                    <MessageSquare className="w-8 h-8 text-[#89818B]/40 mx-auto" />
                    <p className="text-sm font-semibold text-[#29232A]">
                      Belum ada ulasan ditemukan
                    </p>
                    <p className="text-xs text-[#89818B]">
                      Ulasan yang dikirim pengunjung pada halaman detail usaha
                      akan muncul di sini.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SECTION 5: PENGATURAN */}
          {activeSection === "settings" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* QRIS Card */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] p-6 md:p-7 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-[#29232A]">
                    Pengaturan Pembayaran (QRIS)
                  </h2>
                  <p className="text-xs text-[#89818B] mt-1 leading-relaxed">
                    Upload foto/gambar QRIS Admin. Gambar ini ditampilkan di
                    halaman Riwayat pendaftar untuk pembayaran awal maupun sewa
                    bulanan.
                  </p>
                </div>

                {qrisImage && (
                  <div className="w-48 h-48 rounded-2xl overflow-hidden border border-[#EFE9EE] bg-[#FAF9FB] p-2">
                    <img
                      src={qrisImage}
                      alt="QRIS Admin Bizga"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-contain"
                    />
                  </div>
                )}

                <div>
                  <label className="inline-block">
                    <span className="px-5 py-2.5 bg-[#FFF2F7] text-[#B8175A] border border-[#E9A8C6] text-xs font-semibold rounded-xl cursor-pointer hover:bg-[#FCE2EE] transition-colors inline-flex items-center justify-center">
                      {isUploadingQris ? "Mengupload..." : "Upload Gambar QRIS"}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleQrisUpload}
                      disabled={isUploadingQris}
                    />
                  </label>
                </div>
              </div>

              {/* General & Contact Settings Card */}
              <div className="bg-white rounded-2xl border border-[#EFE9EE] shadow-[0_2px_10px_rgba(41,35,42,0.03)] p-6 md:p-7 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-[#29232A]">
                    Kontak Admin &amp; Info Katalog
                  </h2>
                  <p className="text-xs text-[#89818B] mt-1 leading-relaxed">
                    Atur informasi kontak resmi admin dan identitas direktori
                    Bizga.
                  </p>
                </div>

                <form onSubmit={handleSaveAdminSettings} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#29232A]">
                      Nomor WhatsApp Admin
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                      <input
                        type="text"
                        value={adminSettings.whatsapp}
                        onChange={(e) =>
                          setAdminSettings({
                            ...adminSettings,
                            whatsapp: e.target.value,
                          })
                        }
                        placeholder="628123456789"
                        className="w-full pl-10 pr-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#29232A]">
                      Biaya Platform Website Bulanan (Rp)
                    </label>
                    <div className="relative">
                      <CreditCard className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#89818B]" />
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        value={adminSettings.monthlyFee}
                        onChange={(e) =>
                          setAdminSettings({
                            ...adminSettings,
                            monthlyFee: Math.max(
                              0,
                              Number(e.target.value) || 0
                            ),
                          })
                        }
                        className="w-full pl-10 pr-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                      />
                    </div>
                    <p className="text-[11px] text-[#89818B]">
                      Otomatis ditagih tiap bulan mulai bulan berikutnya sesuai
                      tanggal pertama usaha disetujui (
                      {formatRupiah(adminSettings.monthlyFee)}/bulan).
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#29232A]">
                      Nama Katalog / Wilayah
                    </label>
                    <input
                      type="text"
                      value={adminSettings.catalogName}
                      onChange={(e) =>
                        setAdminSettings({
                          ...adminSettings,
                          catalogName: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-[#29232A]">
                      Catatan / Tagline Katalog
                    </label>
                    <textarea
                      rows={3}
                      value={adminSettings.welcomeNotice}
                      onChange={(e) =>
                        setAdminSettings({
                          ...adminSettings,
                          welcomeNotice: e.target.value,
                        })
                      }
                      className="w-full px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSavingSettings}
                    className="w-full py-2.5 px-4 bg-[#B8175A] text-white font-semibold text-sm rounded-xl hover:bg-[#9D134C] transition-colors flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {isSavingSettings ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Pengaturan
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Floating Bulk Action Bar (Data Usaha) */}
      <AnimatePresence>
        {activeSection === "businesses" && selectedIds.length > 0 && (
          <motion.div
            initial={{ y: 80, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 80, opacity: 0 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 bg-white text-[#29232A] px-5 md:px-6 py-3.5 rounded-2xl shadow-xl flex flex-wrap items-center justify-center gap-3 md:gap-5 border border-[#E9A8C6] max-w-[95vw]"
          >
            <div className="flex items-center gap-2 pr-2 border-r border-[#EFE9EE]">
              <span className="text-xs text-[#89818B]">Terpilih:</span>
              <span className="text-sm font-bold text-[#B8175A] tabular-nums">
                {selectedIds.length} Usaha
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-[#EFE9EE] text-[#89818B] hover:text-[#29232A] transition-colors cursor-pointer"
                disabled={isDeletingBulk}
              >
                Batal
              </button>

              <button
                type="button"
                onClick={() => handleExportExcel("selected")}
                disabled={isDeletingBulk}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#13573B] text-[#F8F4EE] rounded-xl text-xs font-semibold hover:bg-[#0C3B27] transition-colors cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#EAD6AE]" />
                Download Excel
              </button>

              <button
                type="button"
                onClick={() => {
                  setDeleteTargetIds(selectedIds);
                  setIsConfirmingDelete(true);
                }}
                disabled={isDeletingBulk}
                className="flex items-center gap-1.5 px-4 py-2 bg-[#FEF2F2] text-[#B91C1C] rounded-xl text-xs font-semibold hover:bg-[#FEE2E2] transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {isDeletingBulk ? "Menghapus..." : "Hapus Permanen"}
              </button>

              {businessTab === "active" && (
                <>
                  <button
                    type="button"
                    onClick={() => handleMarkPaidIds(selectedIds)}
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#B8175A] text-white rounded-xl text-xs font-semibold hover:bg-[#9D134C] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Tandai Lunas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveTargetIds(selectedIds);
                      setIsConfirmingArchive(true);
                    }}
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#FFF2F7] text-[#B8175A] border border-[#E9A8C6] rounded-xl text-xs font-semibold hover:bg-[#FCE2EE] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    Arsipkan
                  </button>
                </>
              )}

              {businessTab === "pending" && (
                <>
                  <button
                    onClick={() => handleApproveIds(selectedIds)}
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#15803D] text-white rounded-xl text-xs font-semibold hover:bg-[#166534] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Setujui (Lanjut Bayar)
                  </button>
                  <button
                    onClick={() => {
                      setRejectTargetIds(selectedIds);
                      setIsConfirmingReject(true);
                    }}
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] rounded-xl text-xs font-semibold hover:bg-[#FEF3C7] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Tolak
                  </button>
                </>
              )}

              {businessTab === "awaiting_payment" && (
                <>
                  <button
                    onClick={() =>
                      handleConfirmPaymentAndPublishIds(selectedIds)
                    }
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#B8175A] text-white rounded-xl text-xs font-semibold hover:bg-[#9D134C] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Konfirmasi Bayar &amp; Tayangkan
                  </button>
                  <button
                    onClick={() => {
                      setRejectTargetIds(selectedIds);
                      setIsConfirmingReject(true);
                    }}
                    disabled={isDeletingBulk}
                    className="flex items-center gap-1.5 px-4 py-2 bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] rounded-xl text-xs font-semibold hover:bg-[#FEF3C7] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Tolak
                  </button>
                </>
              )}

              {(businessTab === "rejected" || businessTab === "archived") && (
                <button
                  onClick={() => handleApproveIds(selectedIds)}
                  disabled={isDeletingBulk}
                  className="flex items-center gap-1.5 px-4 py-2 bg-[#15803D] text-white rounded-xl text-xs font-semibold hover:bg-[#166534] transition-colors cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Pulihkan (Lanjut Pembayaran)
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modals */}
      <AnimatePresence>
        {/* Edit Location Modal */}
        {editingLocation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
            onClick={() => setEditingLocation(null)}
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-2xl p-6 md:p-7 max-w-lg w-full shadow-xl border border-[#EFE9EE] relative max-h-[90vh] overflow-y-auto"
            >
              <button
                type="button"
                onClick={() => setEditingLocation(null)}
                className="absolute top-4 right-4 p-2 rounded-xl text-[#89818B] hover:bg-[#FAF9FB]"
              >
                <X className="w-5 h-5" />
              </button>

              <h3 className="text-lg font-bold text-[#29232A]">
                Edit Alamat &amp; Lokasi
              </h3>
              <p className="text-xs text-[#89818B] mt-0.5 mb-5">
                {editingLocation.name}
              </p>

              <form onSubmit={handleSaveLocation} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#29232A]">
                    Kelurahan (Kec. Duren Sawit)
                  </label>
                  <select
                    value={editingLocation.kelurahan}
                    onChange={(e) =>
                      setEditingLocation({
                        ...editingLocation,
                        kelurahan: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm font-semibold text-[#29232A] focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60"
                  >
                    {DUREN_SAWIT_AREAS.map((area) => (
                      <option key={area} value={area}>
                        Kelurahan {area}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#29232A]">
                      RT
                    </label>
                    <input
                      type="text"
                      value={editingLocation.rt}
                      onChange={(e) =>
                        setEditingLocation({
                          ...editingLocation,
                          rt: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#29232A]">
                      RW
                    </label>
                    <input
                      type="text"
                      value={editingLocation.rw}
                      onChange={(e) =>
                        setEditingLocation({
                          ...editingLocation,
                          rw: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#29232A]">
                    Alamat Usaha / Jualan
                  </label>
                  <input
                    type="text"
                    value={editingLocation.alamat}
                    onChange={(e) =>
                      setEditingLocation({
                        ...editingLocation,
                        alamat: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#29232A]">
                    Patokan Usaha
                  </label>
                  <input
                    type="text"
                    value={editingLocation.patokan}
                    onChange={(e) =>
                      setEditingLocation({
                        ...editingLocation,
                        patokan: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#29232A]">
                    Link Google Maps
                  </label>
                  <input
                    type="text"
                    value={editingLocation.linkMaps}
                    placeholder="https://maps.app.goo.gl/... atau https://maps.google.com/..."
                    onChange={(e) =>
                      setEditingLocation({
                        ...editingLocation,
                        linkMaps: e.target.value,
                      })
                    }
                    className="w-full px-3.5 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl text-sm"
                  />
                </div>

                {(() => {
                  const detectedEditCoords = parseLatLngFromMaps(
                    resolvedEditMapsUrl || editingLocation.linkMaps
                  );
                  const editEmbedUrl = buildGoogleMapsEmbedUrl({
                    linkMaps: editingLocation.linkMaps,
                    resolvedMapsUrl: resolvedEditMapsUrl,
                    latitude: detectedEditCoords?.latitude ?? null,
                    longitude: detectedEditCoords?.longitude ?? null,
                    name: editingLocation.name,
                    alamat: editingLocation.alamat,
                    kelurahan: editingLocation.kelurahan,
                    rt: editingLocation.rt,
                    rw: editingLocation.rw,
                  });
                  const editOpenUrl = buildGoogleMapsOpenUrl({
                    linkMaps: editingLocation.linkMaps,
                    resolvedMapsUrl: resolvedEditMapsUrl,
                    latitude: detectedEditCoords?.latitude ?? null,
                    longitude: detectedEditCoords?.longitude ?? null,
                    name: editingLocation.name,
                    alamat: editingLocation.alamat,
                    kelurahan: editingLocation.kelurahan,
                    rt: editingLocation.rt,
                    rw: editingLocation.rw,
                  });
                  return (
                    <div className="rounded-xl overflow-hidden border border-[#EFE9EE] bg-[#FAF9FB]">
                      <div className="px-3.5 py-2 border-b border-[#EFE9EE] flex items-center justify-between gap-2 text-[11px] font-semibold text-[#89818B]">
                        <div className="flex items-center gap-2">
                          <span>Pratinjau Pin Google Maps</span>
                          {detectedEditCoords && (
                            <span className="text-[#13573B] tabular-nums">
                              ({detectedEditCoords.latitude.toFixed(5)},{" "}
                              {detectedEditCoords.longitude.toFixed(5)})
                            </span>
                          )}
                        </div>
                        <a
                          href={editOpenUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[#B8175A] hover:underline shrink-0"
                        >
                          Buka Maps ↗
                        </a>
                      </div>
                      <iframe
                        key={editEmbedUrl}
                        title={`Peta ${editingLocation.name}`}
                        src={editEmbedUrl}
                        className="w-full h-44 border-0"
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  );
                })()}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingLocation(null)}
                    className="flex-1 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl text-sm font-semibold hover:text-[#29232A] cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingLocation}
                    className="flex-1 py-2.5 bg-[#B8175A] text-white rounded-xl text-sm font-semibold hover:bg-[#9D134C] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSavingLocation ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Lokasi
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* Delete Category Confirmation */}
        {categoryToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl p-7 max-w-sm w-full shadow-xl border border-[#EFE9EE]"
            >
              <div className="w-12 h-12 bg-[#FEF2F2] text-[#B91C1C] rounded-xl flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                Hapus Kategori?
              </h3>
              <p className="text-center text-[#89818B] mb-6 text-sm">
                Yakin ingin menghapus kategori <b>{categoryToDelete}</b>?
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setCategoryToDelete(null)}
                  className="flex-1 px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleDeleteCategory}
                  className="flex-1 px-4 py-2.5 bg-[#B91C1C] text-white rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Hapus
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Delete Review Confirmation */}
        {reviewToDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl p-7 max-w-sm w-full shadow-xl border border-[#EFE9EE]"
            >
              <div className="w-12 h-12 bg-[#FEF2F2] text-[#B91C1C] rounded-xl flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                Hapus Ulasan?
              </h3>
              <p className="text-center text-[#89818B] mb-6 text-sm">
                Ulasan dari <b>{reviewToDelete.userName}</b> akan dihapus
                permanen dan rating usaha dihitung ulang.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setReviewToDelete(null)}
                  disabled={isDeletingReview}
                  className="flex-1 px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={handleDeleteReview}
                  disabled={isDeletingReview}
                  className="flex-1 px-4 py-2.5 bg-[#B91C1C] text-white rounded-xl font-semibold text-sm cursor-pointer"
                >
                  {isDeletingReview ? "Menghapus..." : "Ya, Hapus"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Reject Modal */}
        {isConfirmingReject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl p-7 max-w-md w-full shadow-xl border border-[#EFE9EE]"
            >
              <div className="w-12 h-12 bg-[#FFFBEB] text-[#B45309] rounded-xl flex items-center justify-center mx-auto mb-4">
                <XCircle className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                Tolak Pendaftaran?
              </h3>
              <p className="text-center text-[#89818B] mb-5 text-sm leading-relaxed">
                Silakan berikan alasan penolakan agar pengguna bisa memperbaiki
                datanya.
              </p>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Contoh: Foto kurang jelas, deskripsi tidak lengkap..."
                className="w-full p-3.5 bg-[#FAF9FB] border border-[#EFE9EE] rounded-xl mb-6 focus:outline-none focus:ring-2 focus:ring-[#E9A8C6]/60 text-sm resize-none h-24"
              ></textarea>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    setIsConfirmingReject(false);
                    setRejectTargetIds(null);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Batal
                </button>
                <button
                  onClick={() => {
                    const targets = rejectTargetIds || selectedIds;
                    setIsConfirmingReject(false);
                    handleRejectIds(targets);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#D97706] text-white rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Tolak Data
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Archive Modal */}
        {isConfirmingArchive && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl p-7 max-w-sm w-full shadow-xl border border-[#EFE9EE]"
            >
              <div className="w-12 h-12 bg-[#F5E8EC] text-[#5E0D2B] rounded-xl flex items-center justify-center mx-auto mb-4">
                <Archive className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                Arsipkan Data?
              </h3>
              <p className="text-center text-[#89818B] mb-6 text-sm leading-relaxed">
                Yakin ingin mengarsipkan{" "}
                <b>{(archiveTargetIds || selectedIds).length} data</b>? Data
                akan dipindahkan ke tab Arsip dan tidak muncul di katalog
                publik.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsConfirmingArchive(false);
                    setArchiveTargetIds(null);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targets = archiveTargetIds || selectedIds;
                    setIsConfirmingArchive(false);
                    handleArchiveIds(targets);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#5E0D2B] text-white rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Ya, Arsipkan
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Delete Businesses Confirmation Modal */}
        {isConfirmingDelete && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-[#29232A]/50 backdrop-blur-[2px]"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              className="bg-white rounded-2xl p-7 max-w-sm w-full shadow-xl border border-[#EFE9EE]"
            >
              <div className="w-12 h-12 bg-[#FEF2F2] text-[#B91C1C] rounded-xl flex items-center justify-center mx-auto mb-4">
                <Trash2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                Hapus Permanen?
              </h3>
              <p className="text-center text-[#89818B] mb-6 text-sm leading-relaxed">
                Yakin ingin menghapus{" "}
                <b>{(deleteTargetIds || selectedIds).length} data usaha</b> secara
                permanen? Usaha, foto, ulasan, dan tagihannya akan hilang
                sepenuhnya dari platform.
              </p>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsConfirmingDelete(false);
                    setDeleteTargetIds(null);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#FAF9FB] border border-[#EFE9EE] text-[#89818B] rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const targets = deleteTargetIds || selectedIds;
                    setIsConfirmingDelete(false);
                    handlePermanentDeleteIds(targets);
                  }}
                  className="flex-1 px-4 py-2.5 bg-[#B91C1C] text-white rounded-xl font-semibold text-sm cursor-pointer"
                >
                  Ya, Hapus Permanen
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Global Notification Modal */}
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-[#29232A]/40 backdrop-blur-[2px]"
          >
            <div
              className={cn(
                "bg-white rounded-2xl p-6 w-full shadow-xl border border-[#EFE9EE]",
                notification.sqlFix ? "max-w-lg" : "max-w-sm"
              )}
            >
              <div
                className={cn(
                  "w-12 h-12 rounded-xl flex items-center justify-center mx-auto mb-4",
                  notification.type === "success"
                    ? "bg-[#F0FDF4] text-[#15803D]"
                    : "bg-[#FEF2F2] text-[#B91C1C]"
                )}
              >
                <ShieldCheck
                  className={cn(
                    "w-6 h-6",
                    notification.type === "error" && "rotate-180"
                  )}
                />
              </div>
              <h3 className="text-lg font-bold text-center text-[#29232A] mb-1.5">
                {notification.type === "success" ? "Berhasil" : "Pemberitahuan"}
              </h3>
              <p className="text-center text-[#89818B] text-sm whitespace-pre-line mb-5">
                {notification.message}
              </p>

              {notification.sqlFix && (
                <div className="mb-5 space-y-2 text-left">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#5E0D2B]">
                      SQL Perbaikan RLS Supabase
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            notification.sqlFix || ""
                          );
                          setCopiedSql(true);
                          window.setTimeout(() => setCopiedSql(false), 2500);
                        } catch {
                          // ignore clipboard fallback errors
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F5E8EC] text-[#5E0D2B] text-[11px] font-bold hover:bg-[#EDD8DF] transition-colors cursor-pointer"
                    >
                      {copiedSql ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#13573B]" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Salin SQL</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="p-3 bg-[#F8F4EE] border border-[#DFD5C8] rounded-xl text-[11px] text-[#1C1518] overflow-x-auto max-h-36 leading-relaxed">
                    {notification.sqlFix}
                  </pre>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setCopiedSql(false);
                  setNotification(null);
                }}
                className="w-full px-4 py-2.5 bg-[#5E0D2B] text-white rounded-xl font-semibold text-sm hover:bg-[#3D071B] transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}