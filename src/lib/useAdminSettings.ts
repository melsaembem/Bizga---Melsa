import { useCallback, useEffect, useState } from "react";
import { ADMIN_WHATSAPP } from "../constants";
import { DEFAULT_MONTHLY_PLATFORM_FEE } from "./billingUtils";
import { supabase } from "./supabase";

export interface AdminAppSettings {
  whatsapp: string;
  catalogName: string;
  welcomeNotice: string;
  monthlyFee: number;
}

export const DEFAULT_ADMIN_SETTINGS: AdminAppSettings = {
  whatsapp: ADMIN_WHATSAPP,
  catalogName: "Katalog Duren Sawit (Bizga)",
  welcomeNotice:
    "Wadah elegan untuk memajukan UMKM warga sekitar Duren Sawit.",
  monthlyFee: DEFAULT_MONTHLY_PLATFORM_FEE,
};

export function toWaMeNumber(raw?: string | null): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

export function formatWhatsappDisplay(raw?: string | null): string {
  const trimmed = String(raw || "").trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "0812-3456-789";

  const local = digits.startsWith("62")
    ? `0${digits.slice(2)}`
    : digits.startsWith("8")
    ? `0${digits}`
    : digits;

  if (local.length >= 10 && local.length <= 13) {
    return `${local.slice(0, 4)}-${local.slice(4, 8)}-${local.slice(8)}`;
  }
  return trimmed || local;
}

export function useAdminSettings() {
  const [settings, setSettings] = useState<AdminAppSettings>(
    DEFAULT_ADMIN_SETTINGS
  );
  const [loading, setLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("settings")
        .select("value")
        .eq("id", "admin_settings")
        .maybeSingle();

      if (!error && data?.value && typeof data.value === "object") {
        const val = data.value as Partial<AdminAppSettings>;
        setSettings({
          whatsapp:
            typeof val.whatsapp === "string" && val.whatsapp.trim()
              ? val.whatsapp.trim()
              : DEFAULT_ADMIN_SETTINGS.whatsapp,
          catalogName:
            typeof val.catalogName === "string" && val.catalogName.trim()
              ? val.catalogName.trim()
              : DEFAULT_ADMIN_SETTINGS.catalogName,
          welcomeNotice:
            typeof val.welcomeNotice === "string" && val.welcomeNotice.trim()
              ? val.welcomeNotice.trim()
              : DEFAULT_ADMIN_SETTINGS.welcomeNotice,
          monthlyFee:
            typeof val.monthlyFee === "number" && val.monthlyFee >= 0
              ? val.monthlyFee
              : DEFAULT_ADMIN_SETTINGS.monthlyFee,
        });
      }
    } catch {
      // Keep default settings on fetch failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();

    const handleFocus = () => fetchSettings();
    const handleCustomSync = () => fetchSettings();
    window.addEventListener("focus", handleFocus);
    window.addEventListener("bizga-admin-settings-updated", handleCustomSync);

    const channelName = `public-admin-settings-sync-${Math.random()
      .toString(36)
      .slice(2, 10)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "settings",
          filter: "id=eq.admin_settings",
        },
        () => {
          fetchSettings();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener(
        "bizga-admin-settings-updated",
        handleCustomSync
      );
      supabase.removeChannel(channel);
    };
  }, [fetchSettings]);

  const waMeNumber =
    toWaMeNumber(settings.whatsapp) || toWaMeNumber(ADMIN_WHATSAPP);
  const displayWhatsapp = formatWhatsappDisplay(settings.whatsapp);

  return {
    settings,
    waMeNumber,
    displayWhatsapp,
    loading,
    refetchSettings: fetchSettings,
  };
}
