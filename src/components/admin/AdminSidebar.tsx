import { Link } from "react-router-dom";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Tag,
  MapPin,
  Star,
  Settings,
  LogOut,
  Store,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import { cn } from "../../lib/utils";
import { AdminSection } from "./adminTypes";
import PWAInstallButton from "../PWAInstallButton";

interface AdminSidebarProps {
  activeSection: AdminSection;
  onSelectSection: (section: AdminSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onLogout: () => void;
  pendingCount: number;
  paymentCount: number;
}

const MENU_ITEMS: {
  id: AdminSection;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "businesses", label: "Data Usaha", icon: Building2 },
  { id: "payments", label: "Pembayaran", icon: CreditCard },
  { id: "categories", label: "Kategori Usaha", icon: Tag },
  { id: "locations", label: "Alamat & Lokasi", icon: MapPin },
  { id: "reviews", label: "Ulasan & Rating", icon: Star },
  { id: "settings", label: "Pengaturan", icon: Settings },
];

export default function AdminSidebar({
  activeSection,
  onSelectSection,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onLogout,
  pendingCount,
  paymentCount,
}: AdminSidebarProps) {
  const renderNavContent = (isMobile = false) => {
    const isCompact = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-[#FFFEFC] text-[#1C1518] select-none">
        {/* Brand Header */}
        <div
          className={cn(
            "h-16 flex items-center border-b border-[#DFD5C8] px-4 shrink-0",
            isCompact ? "justify-center" : "justify-between"
          )}
        >
          <Link
            to="/"
            className="flex items-center gap-2.5 min-w-0 group"
            title="Lihat Halaman Publik Bizga"
          >
            <div className="w-9 h-9 rounded-lg bg-[#220510] border border-[#C59B52]/30 text-[#EAD6AE] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            {!isCompact && (
              <div className="min-w-0">
                <span className="block font-serif text-lg font-semibold italic tracking-tight text-[#3D071B] truncate">
                  Bizga
                </span>
                <span className="block text-[11px] font-medium text-[#685A60] truncate">
                  Admin Panel
                </span>
              </div>
            )}
          </Link>

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-2 rounded-lg text-[#685A60] hover:text-[#1C1518] hover:bg-[#F8F4EE] transition-colors cursor-pointer"
              aria-label="Tutup menu"
            >
              <X className="w-5 h-5" />
            </button>
          ) : (
            !isCompact && (
              <button
                type="button"
                onClick={onToggleCollapse}
                className="p-1.5 rounded-lg text-[#685A60] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] transition-colors cursor-pointer"
                title="Ciutkan sidebar"
                aria-label="Ciutkan sidebar"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )
          )}
        </div>

        {/* Expand button when collapsed */}
        {isCompact && (
          <div className="flex justify-center pt-3">
            <button
              type="button"
              onClick={onToggleCollapse}
              className="p-2 rounded-lg text-[#685A60] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] transition-colors cursor-pointer"
              title="Perluas sidebar"
              aria-label="Perluas sidebar"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          {MENU_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            const badgeCount =
              item.id === "businesses"
                ? pendingCount
                : item.id === "payments"
                ? paymentCount
                : 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  if (isMobile) onCloseMobile();
                }}
                title={isCompact ? item.label : undefined}
                className={cn(
                  "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap",
                  isCompact && "justify-center px-0",
                  isActive
                    ? "bg-[#5E0D2B] text-[#F8F4EE] shadow-xs"
                    : "text-[#5A4C52] hover:bg-[#F8F4EE] hover:text-[#1C1518]"
                )}
              >
                <Icon
                  className={cn(
                    "w-[18px] h-[18px] shrink-0",
                    isActive ? "text-[#EAD6AE]" : "text-[#685A60]"
                  )}
                />
                {!isCompact && (
                  <span className="flex-1 text-left truncate">
                    {item.label}
                  </span>
                )}
                {!isCompact && badgeCount > 0 && (
                  <span
                    className={cn(
                      "px-2 py-0.5 rounded-md text-[11px] font-bold tabular-nums",
                      isActive
                        ? "bg-[#EAD6AE] text-[#220510]"
                        : "bg-[#5E0D2B] text-[#F8F4EE]"
                    )}
                  >
                    {badgeCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Install & Logout */}
        <div className="p-3 border-t border-[#DFD5C8] space-y-2 shrink-0">
          <PWAInstallButton variant="sidebar" compact={isCompact} />
          <button
            type="button"
            onClick={onLogout}
            title={isCompact ? "Logout" : undefined}
            className={cn(
              "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold text-[#5A4C52] hover:text-[#5E0D2B] hover:bg-[#F8F4EE] transition-colors cursor-pointer whitespace-nowrap",
              isCompact && "justify-center px-0"
            )}
          >
            <LogOut className="w-[18px] h-[18px] shrink-0" />
            {!isCompact && <span>Logout</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={cn(
          "hidden md:block shrink-0 border-r border-[#DFD5C8] bg-[#FFFEFC] sticky top-0 h-screen transition-all duration-200 z-30",
          collapsed ? "w-20" : "w-64"
        )}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-[#1C1518]/45 backdrop-blur-[2px]"
            onClick={onCloseMobile}
          />
          <aside className="relative w-72 max-w-[82vw] h-full bg-[#FFFEFC] shadow-xl z-10 border-r border-[#DFD5C8]">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
}
