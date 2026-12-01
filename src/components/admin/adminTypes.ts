import { Review } from "../../types";

export type AdminSection =
  | "dashboard"
  | "businesses"
  | "payments"
  | "categories"
  | "locations"
  | "reviews"
  | "settings";

export type BusinessStatusTab =
  | "active"
  | "pending"
  | "awaiting_payment"
  | "rejected"
  | "archived";

export interface ReviewWithBusiness extends Review {
  businessName?: string;
  businessCategory?: string;
}

export interface AdminActivityItem {
  id: string;
  type: "create" | "update" | "delete" | "review";
  title: string;
  detail: string;
  timestamp: string;
}

export type AdminNotificationKind =
  | "pending_approval"
  | "awaiting_payment"
  | "monthly_due"
  | "unread_update"
  | "unread_review";

export interface AdminNotificationItem {
  id: string;
  kind: AdminNotificationKind;
  businessId: string;
  title: string;
  description: string;
  timestamp?: string;
  canMarkRead: boolean;
  reviewId?: string;
  updatedAtSnapshot?: string;
}

export interface AdminNotificationsReadState {
  readBusinessUpdates: Record<string, string>;
  readReviewIds: Record<string, boolean>;
}

export const ADMIN_NOTIF_SETTINGS_ID = "admin_notifications_state";
export const ADMIN_NOTIF_STORAGE_KEY = "bizga_admin_notif_state";

export const ADMIN_SECTION_META: Record<
  AdminSection,
  { label: string; subtitle: string }
> = {
  dashboard: {
    label: "Dashboard",
    subtitle: "Ringkasan statistik & aktivitas direktori Bizga",
  },
  businesses: {
    label: "Data Usaha",
    subtitle: "Kelola pendaftaran, persetujuan, dan daftar usaha warga",
  },
  payments: {
    label: "Pembayaran",
    subtitle:
      "Verifikasi pembayaran usaha yang sudah disetujui dan tagihan platform bulanan",
  },
  categories: {
    label: "Kategori Usaha",
    subtitle: "Atur pengelompokan kategori produk dan jasa",
  },
  locations: {
    label: "Alamat & Lokasi",
    subtitle: "Pantau kelurahan, RT/RW, alamat, dan titik Google Maps usaha",
  },
  reviews: {
    label: "Ulasan & Rating",
    subtitle: "Moderasi ulasan dan penilaian dari pengunjung",
  },
  settings: {
    label: "Pengaturan",
    subtitle: "Konfigurasi QRIS, biaya platform bulanan, dan kontak admin",
  },
};
