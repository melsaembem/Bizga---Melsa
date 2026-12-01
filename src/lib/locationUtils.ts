import { Business } from "../types";

export const DUREN_SAWIT_AREAS = [
  "Duren Sawit",
  "Klender",
  "Pondok Bambu",
  "Pondok Kelapa",
  "Pondok Kopi",
  "Malaka Jaya",
  "Malaka Sari",
] as const;

export function normalizeRtRw(value?: string | null): string {
  if (!value) return "";
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  return digits.padStart(2, "0");
}

/**
 * Extracts clean kelurahan name from explicit kelurahan field or fallback address text.
 */
export function extractBusinessKelurahan(
  business: Pick<Business, "kelurahan" | "alamat" | "address">
): string {
  if (business.kelurahan && business.kelurahan.trim()) {
    return business.kelurahan.trim();
  }

  const combined = `${business.alamat || ""} ${business.address || ""}`.trim();
  if (!combined) return "";

  const explicitKelMatch = combined.match(/Kel\.?\s*([A-Za-z\s]+?)(?:,|$)/i);
  if (explicitKelMatch?.[1]) {
    return explicitKelMatch[1].trim();
  }

  const lower = combined.toLowerCase();
  const matched = DUREN_SAWIT_AREAS.find((area) =>
    lower.includes(area.toLowerCase())
  );
  return matched || "";
}

/**
 * Strips trailing ", Kel. <Name>" added as fallback when kelurahan column wasn't present.
 */
export function stripKelurahanSuffix(address?: string | null): string {
  if (!address) return "";
  return address.replace(/,?\s*Kel\.?\s*[A-Za-z\s]+$/i, "").trim();
}

export function buildAddressWithKelurahanFallback(
  alamat: string,
  kelurahan: string
): string {
  const cleanAlamat = stripKelurahanSuffix(alamat);
  const cleanKel = kelurahan.trim();
  if (!cleanKel) return cleanAlamat;
  if (!cleanAlamat) return `Kel. ${cleanKel}`;
  if (cleanAlamat.toLowerCase().includes(cleanKel.toLowerCase())) {
    return cleanAlamat;
  }
  return `${cleanAlamat}, Kel. ${cleanKel}`;
}

export function extractCleanMapsUrl(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";

  // Handle pasted <iframe> embed HTML snippet
  const iframeSrcMatch = trimmed.match(/src=["'](https?:\/\/[^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    return iframeSrcMatch[1].trim();
  }

  // Handle share text wrapping a URL (e.g. "Warung A https://maps.app.goo.gl/...")
  const urlMatch = trimmed.match(/https?:\/\/[^\s<>"{}|\\^`\[\]]+/i);
  if (urlMatch?.[0]) {
    return urlMatch[0].replace(/[),.;]+$/, "").trim();
  }

  return trimmed;
}

export function isShortMapsUrl(url?: string | null): boolean {
  const cleaned = extractCleanMapsUrl(url);
  if (!cleaned) return false;
  return /^https?:\/\/((?:www\.)?(?:maps\.app\.goo\.gl|goo\.gl|g\.co|share\.google))/i.test(
    cleaned
  );
}

function isValidLatLngPair(latStr: string, lngStr: string): boolean {
  const lat = Number(latStr);
  const lng = Number(lngStr);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function extractCoordsPair(raw?: string | null): string | null {
  if (!raw) return null;
  const match = raw.match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
  if (match && isValidLatLngPair(match[1], match[2])) {
    return `${match[1]},${match[2]}`;
  }
  return null;
}

/**
 * Extracts a pin query (exact coordinates, place name, or ?q= query) from a Google Maps URL.
 */
export function extractMapsQueryFromUrl(url?: string | null): string | null {
  const trimmed = extractCleanMapsUrl(url);
  if (!trimmed) return null;

  // 0. Raw coordinates pasted directly (e.g. "-6.2345, 106.9123")
  if (/^-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?$/.test(trimmed)) {
    const rawPair = extractCoordsPair(trimmed);
    if (rawPair) return rawPair;
  }

  // 1. Google Maps embed pb= format (!2dLNG!3dLAT)
  const pbMatch = trimmed.match(/!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/);
  if (pbMatch && isValidLatLngPair(pbMatch[2], pbMatch[1])) {
    return `${pbMatch[2]},${pbMatch[1]}`;
  }

  // 2. Prefer precise place-pin !8m2!3dLAT!4dLNG or last !3dLAT!4dLNG coordinates
  const exactPinMatch = trimmed.match(
    /!8m2!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/
  );
  if (exactPinMatch && isValidLatLngPair(exactPinMatch[1], exactPinMatch[2])) {
    return `${exactPinMatch[1]},${exactPinMatch[2]}`;
  }

  const all3d4d = Array.from(
    trimmed.matchAll(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/g)
  );
  if (all3d4d.length > 0) {
    const lastPin = all3d4d[all3d4d.length - 1];
    if (isValidLatLngPair(lastPin[1], lastPin[2])) {
      return `${lastPin[1]},${lastPin[2]}`;
    }
  }

  // 3. Explicit coordinate parameters (?ll=, ?sll=, ?center=, ?q=lat,lng, ?query=lat,lng, ?destination=lat,lng, ?daddr=lat,lng)
  const coordParamMatch = trimmed.match(
    /[?&](?:ll|sll|center|q|query|destination|daddr)=([^&#]+)/i
  );
  if (coordParamMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(
        coordParamMatch[1].replace(/\+/g, " ")
      ).trim();
      const paramCoords = extractCoordsPair(decoded);
      if (paramCoords) return paramCoords;
    } catch {
      const paramCoords = extractCoordsPair(coordParamMatch[1]);
      if (paramCoords) return paramCoords;
    }
  }

  // 4. Viewport / dropped pin / search path coordinates (/@lat,lng or /search/lat,lng or /place/lat,lng)
  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch && isValidLatLngPair(atMatch[1], atMatch[2])) {
    return `${atMatch[1]},${atMatch[2]}`;
  }

  const pathCoordMatch = trimmed.match(
    /\/maps\/(?:search|place)\/(-?\d+(?:\.\d+)?),\s*\+?(-?\d+(?:\.\d+)?)/i
  );
  if (
    pathCoordMatch &&
    isValidLatLngPair(pathCoordMatch[1], pathCoordMatch[2])
  ) {
    return `${pathCoordMatch[1]},${pathCoordMatch[2]}`;
  }

  // 5. Fallback to explicit ?q= / ?query= text
  const queryParamMatch = trimmed.match(/[?&](?:q|query)=([^&#]+)/i);
  if (queryParamMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(
        queryParamMatch[1].replace(/\+/g, " ")
      ).trim();
      if (decoded) return decoded;
    } catch {
      return queryParamMatch[1];
    }
  }

  // 6. Fallback to /maps/place/<Name> or /maps/search/<Query>
  const placeMatch = trimmed.match(/\/maps\/(?:place|search)\/([^/@?#]+)/i);
  if (placeMatch?.[1]) {
    try {
      const decoded = decodeURIComponent(
        placeMatch[1].replace(/\+/g, " ")
      ).trim();
      if (decoded) return decoded;
    } catch {
      return placeMatch[1];
    }
  }

  return null;
}

export function parseLatLngFromMaps(
  url?: string | null
): { latitude: number; longitude: number } | null {
  const extracted = extractMapsQueryFromUrl(url);
  if (!extracted) return null;
  const pair = extractCoordsPair(extracted);
  if (!pair || extracted.trim() !== pair) return null;
  const [latStr, lngStr] = pair.split(",");
  const latitude = Number(latStr);
  const longitude = Number(lngStr);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

export function isResolvableMapsUrl(url?: string | null): boolean {
  const cleaned = extractCleanMapsUrl(url);
  if (!cleaned) return false;
  if (isShortMapsUrl(cleaned)) return true;
  if (
    /^https?:\/\/(?:www\.|maps\.)?google\.(?:com|co\.id)\/maps/i.test(
      cleaned
    ) &&
    !parseLatLngFromMaps(cleaned)
  ) {
    return true;
  }
  return false;
}

export function buildGoogleMapsSearchText(params: {
  name?: string;
  alamat?: string;
  kelurahan?: string;
  rt?: string;
  rw?: string;
}): string {
  const parts = [
    params.name?.trim(),
    stripKelurahanSuffix(params.alamat),
    params.kelurahan ? `Kelurahan ${params.kelurahan.trim()}` : "",
    "Duren Sawit, Jakarta Timur",
  ].filter(Boolean);
  return parts.join(", ");
}

export function buildGoogleMapsEmbedUrl(params: {
  linkMaps?: string | null;
  resolvedMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  name?: string;
  alamat?: string;
  kelurahan?: string;
  rt?: string;
  rw?: string;
}): string {
  const cleanedLink = extractCleanMapsUrl(params.linkMaps);
  const cleanedResolved = extractCleanMapsUrl(params.resolvedMapsUrl);

  // If user directly pasted a Google Maps embed URL, honor it directly
  if (
    /^https:\/\/(?:www\.)?google\.com\/maps\/embed/i.test(
      cleanedResolved || cleanedLink
    )
  ) {
    return cleanedResolved || cleanedLink;
  }

  const extractedFromResolved = cleanedResolved
    ? extractMapsQueryFromUrl(cleanedResolved)
    : null;
  const coordsFromLink = cleanedLink ? parseLatLngFromMaps(cleanedLink) : null;
  const extractedFromLink = cleanedLink
    ? extractMapsQueryFromUrl(cleanedLink)
    : null;

  const hasStoredCoords =
    typeof params.latitude === "number" &&
    typeof params.longitude === "number" &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude) &&
    isValidLatLngPair(String(params.latitude), String(params.longitude));

  const storedCoordsQuery = hasStoredCoords
    ? `${params.latitude},${params.longitude}`
    : null;

  const extracted =
    extractedFromResolved ||
    (coordsFromLink
      ? `${coordsFromLink.latitude},${coordsFromLink.longitude}`
      : null) ||
    storedCoordsQuery ||
    extractedFromLink;

  const query =
    extracted ||
    buildGoogleMapsSearchText({
      name: params.name,
      alamat: params.alamat,
      kelurahan: params.kelurahan,
      rt: params.rt,
      rw: params.rw,
    });

  const coordsOnly = extractCoordsPair(query);
  if (coordsOnly && query.trim() === coordsOnly) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(
      coordsOnly
    )}&ll=${encodeURIComponent(coordsOnly)}&z=17&hl=id&output=embed`;
  }

  return `https://maps.google.com/maps?q=${encodeURIComponent(
    query || "Duren Sawit, Jakarta Timur"
  )}&z=17&hl=id&output=embed`;
}

export function buildGoogleMapsOpenUrl(params: {
  linkMaps?: string | null;
  resolvedMapsUrl?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  name?: string;
  alamat?: string;
  kelurahan?: string;
  rt?: string;
  rw?: string;
}): string {
  const cleanedLink = extractCleanMapsUrl(params.linkMaps);
  if (cleanedLink && /^https?:\/\//i.test(cleanedLink)) {
    return cleanedLink;
  }
  const cleanedResolved = extractCleanMapsUrl(params.resolvedMapsUrl);
  const query =
    (cleanedResolved ? extractMapsQueryFromUrl(cleanedResolved) : null) ||
    extractMapsQueryFromUrl(cleanedLink) ||
    (typeof params.latitude === "number" &&
    typeof params.longitude === "number" &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude)
      ? `${params.latitude},${params.longitude}`
      : null) ||
    buildGoogleMapsSearchText(params);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    query || "Duren Sawit, Jakarta Timur"
  )}`;
}
