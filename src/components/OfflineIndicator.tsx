import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export default function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 sm:right-auto z-[110] flex items-center gap-2 rounded-lg bg-[#220510] px-3.5 py-2 text-xs font-semibold text-[#F8F4EE] shadow-lg border border-[#C59B52]/35">
      <WifiOff className="w-3.5 h-3.5 text-[#EAD6AE] shrink-0" />
      <span>Mode Offline — Menampilkan data tersimpan.</span>
    </div>
  );
}
