const GUEST_BUSINESSES_KEY = "guest_businesses";
const DEVICE_ID_KEY = "bizga_device_id";
const DEVICE_REGISTRY_KEY = "bizga_device_registrations";

interface DeviceRegistryStore {
  deviceId: string;
  businessIds: string[];
}

function generateDeviceId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.trim()) return existing;
    const created = generateDeviceId();
    localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return "session-fallback";
  }
}

export function getDeviceRegisteredIds(): string[] {
  try {
    const deviceId = getOrCreateDeviceId();
    const ids = new Set<string>();

    const legacyRaw = localStorage.getItem(GUEST_BUSINESSES_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string" && item.trim()) {
            ids.add(item.trim());
          }
        }
      }
    }

    const regRaw = localStorage.getItem(DEVICE_REGISTRY_KEY);
    if (regRaw) {
      const parsed = JSON.parse(regRaw) as Partial<DeviceRegistryStore>;
      if (
        parsed?.deviceId === deviceId &&
        Array.isArray(parsed.businessIds)
      ) {
        for (const item of parsed.businessIds) {
          if (typeof item === "string" && item.trim()) {
            ids.add(item.trim());
          }
        }
      }
    }

    return Array.from(ids);
  } catch {
    return [];
  }
}

export function setDeviceRegisteredIds(ids: string[]): void {
  try {
    const deviceId = getOrCreateDeviceId();
    const unique = Array.from(
      new Set(ids.filter((id) => typeof id === "string" && id.trim().length > 0))
    );
    localStorage.setItem(GUEST_BUSINESSES_KEY, JSON.stringify(unique));
    localStorage.setItem(
      DEVICE_REGISTRY_KEY,
      JSON.stringify({ deviceId, businessIds: unique } satisfies DeviceRegistryStore)
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function addDeviceRegisteredId(businessId: string): void {
  if (!businessId || !businessId.trim()) return;
  const current = getDeviceRegisteredIds();
  if (!current.includes(businessId)) {
    setDeviceRegisteredIds([...current, businessId]);
  }
}

export function removeDeviceRegisteredId(businessId: string): void {
  const current = getDeviceRegisteredIds();
  const next = current.filter((id) => id !== businessId);
  if (next.length !== current.length) {
    setDeviceRegisteredIds(next);
  }
}

export function isBusinessOwnedByDevice(businessId: string): boolean {
  if (!businessId) return false;
  return getDeviceRegisteredIds().includes(businessId);
}
