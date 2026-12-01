import { useState, useRef, useEffect } from "react";
import {
  Bell,
  ChevronRight,
  LogOut,
  Menu,
  User,
  Clock,
  CheckCircle2,
  CreditCard,
  Pencil,
  Star,
  AlertCircle,
  Check,
} from "lucide-react";
import { cn } from "../../lib/utils";
import {
  ADMIN_SECTION_META,
  AdminNotificationItem,
  AdminSection,
} from "./adminTypes";

interface AdminTopbarProps {
  activeSection: AdminSection;
  adminEmail?: string;
  notifications: AdminNotificationItem[];
  onOpenMobileMenu: () => void;
  onSelectNotification: (item: AdminNotificationItem) => void;
  onMarkNotificationRead: (item: AdminNotificationItem) => void;
  onMarkAllUpdatesRead: () => void;
  onLogout: () => void;
}

export default function AdminTopbar({
  activeSection,
  adminEmail,
  notifications,
  onOpenMobileMenu,
  onSelectNotification,
  onMarkNotificationRead,
  onMarkAllUpdatesRead,
  onLogout,
}: AdminTopbarProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);
  const meta = ADMIN_SECTION_META[activeSection];

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  const hasNotifications = notifications.length > 0;
  const unreadRemovableCount = notifications.filter((n) => n.canMarkRead).length;
  const unresolvedActionCount = notifications.filter(
    (n) => !n.canMarkRead
  ).length;

  const getItemVisuals = (kind: AdminNotificationItem["kind"]) => {
    switch (kind) {
      case "pending_approval":
        return {
          icon: Clock,
          iconBg: "bg-[#FFFBEB] text-[#B45309]",
          badge: "Menunggu Persetujuan",
          badgeCls: "bg-[#FFFBEB] text-[#B45309]",
        };
      case "awaiting_payment":
        return {
          icon: CreditCard,
          iconBg: "bg-[#EFF6FF] text-[#1D4ED8]",
          badge: "Disetujui · Belum Bayar",
          badgeCls: "bg-[#EFF6FF] text-[#1D4ED8]",
        };
      case "monthly_due":
        return {
          icon: AlertCircle,
          iconBg: "bg-[#FEF2F2] text-[#B91C1C]",
          badge: "Tagihan Belum Dibayar",
          badgeCls: "bg-[#FEF2F2] text-[#B91C1C]",
        };
      case "unread_update":
        return {
          icon: Pencil,
          iconBg: "bg-[#FFF2F7] text-[#B8175A]",
          badge: "Update Belum Terbaca",
          badgeCls: "bg-[#FFF2F7] text-[#B8175A]",
        };
      case "unread_review":
        return {
          icon: Star,
          iconBg: "bg-[#FEFCE8] text-[#B45309]",
          badge: "Ulasan Baru",
          badgeCls: "bg-[#FEFCE8] text-[#B45309]",
        };
    }
  };

  return (
    <header className="sticky top-0 z-20 h-16 bg-[#FFFEFC]/95 backdrop-blur-sm border-b border-[#DFD5C8] px-4 md:px-8 flex items-center justify-between gap-4">
      {/* Left: Hamburger + Breadcrumb + Page Title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="md:hidden p-2 -ml-1 rounded-lg text-[#1C1518] hover:bg-[#F8F4EE] hover:text-[#5E0D2B] transition-colors cursor-pointer"
          aria-label="Buka menu navigasi"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#685A60]">
            <span>Bizga</span>
            <ChevronRight className="w-3 h-3 text-[#C59B52]" />
            <span>Admin</span>
            <ChevronRight className="w-3 h-3 text-[#C59B52]" />
            <span className="text-[#5E0D2B] font-semibold">{meta.label}</span>
          </div>
          <h1 className="font-serif text-lg md:text-xl font-semibold text-[#1C1518] truncate leading-tight">
            {meta.label}
          </h1>
        </div>
      </div>

      {/* Right: Notifications, Admin Profile, Logout */}
      <div className="flex items-center gap-2 md:gap-3 shrink-0">
        {/* Notifications Popover */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative p-2.5 rounded-lg text-[#5A4C52] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] transition-colors cursor-pointer"
            aria-label="Notifikasi"
            title={
              hasNotifications
                ? `${notifications.length} notifikasi perlu diperhatikan`
                : "Tidak ada notifikasi"
            }
          >
            <Bell className="w-[18px] h-[18px]" />
            {hasNotifications && (
              <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#5E0D2B] text-[#F8F4EE] text-[10px] font-bold flex items-center justify-center tabular-nums">
                {notifications.length}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-[340px] max-w-[92vw] bg-[#FFFEFC] rounded-xl shadow-xl border border-[#DFD5C8] overflow-hidden z-40">
              <div className="px-4 py-3 border-b border-[#DFD5C8] flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#1C1518]">
                  Notifikasi Admin
                </span>
                {hasNotifications ? (
                  <span className="text-[11px] font-semibold text-[#5E0D2B] tabular-nums">
                    {notifications.length} aktif
                  </span>
                ) : (
                  <span className="text-[11px] font-semibold text-[#15803D]">
                    Semua beres
                  </span>
                )}
              </div>

              {hasNotifications ? (
                <div className="max-h-80 overflow-y-auto divide-y divide-[#FAF9FB]">
                  {notifications.map((item) => {
                    const visuals = getItemVisuals(item.kind);
                    const Icon = visuals.icon;

                    return (
                      <div
                        key={item.id}
                        className="px-4 py-3 hover:bg-[#FFF2F7]/40 transition-colors flex items-start gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onSelectNotification(item);
                          }}
                          className="flex items-start gap-3 flex-1 min-w-0 text-left cursor-pointer"
                        >
                          <div
                            className={cn(
                              "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5",
                              visuals.iconBg
                            )}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={cn(
                                  "text-[10px] font-bold px-1.5 py-0.5 rounded",
                                  visuals.badgeCls
                                )}
                              >
                                {visuals.badge}
                              </span>
                            </div>
                            <p className="text-xs font-semibold text-[#29232A] truncate mt-1">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#89818B] line-clamp-2 mt-0.5">
                              {item.description}
                            </p>
                          </div>
                        </button>

                        {item.canMarkRead && (
                          <button
                            type="button"
                            onClick={() => onMarkNotificationRead(item)}
                            className="p-1.5 rounded-lg text-[#89818B] hover:text-[#15803D] hover:bg-[#F0FDF4] transition-colors shrink-0 cursor-pointer"
                            title="Tandai sudah dibaca"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="px-5 py-8 text-center space-y-2">
                  <div className="w-10 h-10 rounded-full bg-[#F0FDF4] text-[#15803D] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-bold text-[#29232A]">
                    Semua Notifikasi Sudah Diselesaikan
                  </p>
                  <p className="text-[11px] text-[#89818B] leading-relaxed">
                    Tidak ada update belum terbaca, pendaftaran menunggu
                    persetujuan, maupun tagihan belum dibayar.
                  </p>
                </div>
              )}

              {hasNotifications && (
                <div className="px-4 py-2.5 bg-[#FAF9FB] border-t border-[#EFE9EE] flex items-center justify-between gap-2">
                  {unreadRemovableCount > 0 ? (
                    <button
                      type="button"
                      onClick={onMarkAllUpdatesRead}
                      className="text-[11px] font-bold text-[#B8175A] hover:underline cursor-pointer"
                    >
                      Tandai {unreadRemovableCount} update terbaca
                    </button>
                  ) : (
                    <span className="text-[10px] text-[#89818B]">
                      {unresolvedActionCount} perlu persetujuan / pembayaran
                    </span>
                  )}
                  <span className="text-[10px] text-[#89818B]">
                    Hilang otomatis setelah diproses
                  </span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Admin Profile */}
        <div className="hidden sm:flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg bg-[#F8F4EE] border border-[#DFD5C8]">
          <div className="w-7 h-7 rounded-md bg-[#F5E8EC] text-[#5E0D2B] flex items-center justify-center shrink-0">
            <User className="w-4 h-4" />
          </div>
          <div className="text-left leading-tight">
            <p className="text-xs font-semibold text-[#1C1518]">Admin Bizga</p>
            <p className="text-[10px] text-[#685A60] max-w-[140px] truncate">
              {adminEmail || "admin@bizga.id"}
            </p>
          </div>
        </div>

        {/* Logout Button */}
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-[#5A4C52] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] border border-[#DFD5C8] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title="Logout"
        >
          <LogOut className="w-4 h-4" />
          <span className="hidden md:inline">Logout</span>
        </button>
      </div>
    </header>
  );
}
