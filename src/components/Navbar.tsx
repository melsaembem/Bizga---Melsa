import { useState, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Store,
  Search,
  Home,
  User as UserIcon,
  Plus,
} from "lucide-react";
import { cn } from "../lib/utils";
import { useAuth } from "../App";
import PWAInstallButton from "./PWAInstallButton";

const ADMIN_TRIGGER_CLICKS = 7;

export default function Navbar() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();

  // Stealth Admin Trigger Logic (7 clicks to show admin login, 8th click closes back to user)
  const [logoClicks, setLogoClicks] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const clickTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleLogoClick = (e: React.MouseEvent) => {
    e.preventDefault();

    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);

    // 8th click (clicking logo while admin trigger is open): close back to user view
    if (showAdminLogin) {
      setShowAdminLogin(false);
      setLogoClicks(0);
      navigate("/");
      return;
    }

    const nextClicks = logoClicks + 1;

    // 7th click: reveal Admin button
    if (nextClicks >= ADMIN_TRIGGER_CLICKS) {
      setShowAdminLogin(true);
      setLogoClicks(0);
      return;
    }

    setLogoClicks(nextClicks);

    if (nextClicks === 1) {
      navigate("/");
    }

    clickTimerRef.current = setTimeout(() => {
      setLogoClicks(0);
    }, 4000);
  };

  const userNavLinks = [
    { name: "Beranda", path: "/", icon: Home },
    { name: "Katalog", path: "/katalog", icon: Search },
    { name: "Riwayat", path: "/riwayat", icon: Store },
  ];

  const adminTargetPath = user && isAdmin ? "/admin/dashboard" : "/login";
  const adminTargetLabel = user && isAdmin ? "Dashboard Admin" : "Login Admin";

  return (
    <>
      <nav className="fixed top-0 left-0 right-0 z-50 bg-[#F8F4EE]/94 backdrop-blur-md text-[#1C1518] px-4 md:px-8 h-16 flex justify-between items-center gap-8 border-b border-[#DFD5C8]">
        {/* Zone 1: Brand Wordmark */}
        <Link
          to="/"
          onClick={handleLogoClick}
          className="font-serif text-2xl sm:text-[1.65rem] font-semibold tracking-tight italic text-[#3D071B] hover:text-[#5E0D2B] transition-colors whitespace-nowrap shrink-0 select-none"
        >
          Bizga
        </Link>

        {/* Zone 2: Concise Single-Line Navigation Links */}
        <div className="hidden md:flex items-center gap-9">
          {userNavLinks.map((link) => {
            const isActive = location.pathname === link.path;
            return (
              <Link
                key={link.path}
                to={link.path}
                className={cn(
                  "text-xs tracking-[0.14em] uppercase font-semibold transition-colors whitespace-nowrap shrink-0 py-1.5 border-b",
                  isActive
                    ? "text-[#5E0D2B] border-[#5E0D2B]"
                    : "text-[#685A60] border-transparent hover:text-[#1C1518] hover:border-[#C59B52]"
                )}
              >
                {link.name}
              </Link>
            );
          })}
        </div>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="public" />
          {showAdminLogin ? (
            <Link
              to={adminTargetPath}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#220510] text-[#F8F4EE] hover:bg-[#3D071B] border border-[#C59B52]/40 rounded-lg text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#EAD6AE]" />
              <span>{adminTargetLabel}</span>
            </Link>
          ) : (
            <Link
              to="/upload"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#5E0D2B] text-[#F8F4EE] hover:bg-[#3D071B] border border-[#C59B52]/30 rounded-lg text-xs font-semibold tracking-wide transition-colors shadow-[0_3px_12px_rgba(34,5,16,0.16)] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-[#EAD6AE]" />
              <span>Daftarkan Usaha</span>
            </Link>
          )}
        </div>
      </nav>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#F8F4EE]/96 backdrop-blur-md border-t border-[#DFD5C8] px-4 sm:px-6 min-h-16 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] flex justify-around items-center md:hidden">
        {userNavLinks.map((link) => {
          const isActive = location.pathname === link.path;
          return (
            <Link
              key={link.path}
              to={link.path}
              className={cn(
                "flex flex-col items-center gap-1 transition-colors px-3 py-1",
                isActive ? "text-[#5E0D2B]" : "text-[#7A6B71] hover:text-[#1C1518]"
              )}
            >
              <link.icon className="w-5 h-5" />
              <span className="text-[11px] font-semibold tracking-wide whitespace-nowrap">
                {link.name}
              </span>
            </Link>
          );
        })}
        {showAdminLogin && (
          <Link
            to={adminTargetPath}
            className={cn(
              "flex flex-col items-center gap-1 transition-colors px-3 py-1",
              location.pathname === adminTargetPath
                ? "text-[#5E0D2B]"
                : "text-[#7A6B71]"
            )}
          >
            <UserIcon className="w-5 h-5" />
            <span className="text-[11px] font-semibold tracking-wide whitespace-nowrap">
              Admin
            </span>
          </Link>
        )}
      </nav>
    </>
  );
}
