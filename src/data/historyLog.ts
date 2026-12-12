import type { LanguageOption, TranslationTurn } from "./languages";

export interface ConversationLocation {
  lat: number;
  lng: number;
  formattedAddress: string;
  shortLabel: string;
  placeId?: string;
  source: "gps" | "search" | "map-pin";
}

export interface LoggedExchange {
  id: string;
  speakerSide: "A" | "B";
  sourceLangCode: string;
  targetLangCode: string;
  sourceText: string;
  translatedText: string;
  timestamp: number;
}

export interface ConversationLogEntry {
  id: string;
  startedAt: number;
  updatedAt: number;
  langACode: string;
  langAName: string;
  langBCode: string;
  langBName: string;
  turns: LoggedExchange[];
  location: ConversationLocation | null;
  note: string;
}

const LOGBOOK_STORAGE_KEY = "wayfare_history_logbook_v1";
const MAX_STORED_CONVERSATIONS = 120;

export function loadConversationLogs(): ConversationLogEntry[] {
  try {
    const raw = localStorage.getItem(LOGBOOK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (entry): entry is ConversationLogEntry =>
          Boolean(entry && typeof entry === "object" && typeof (entry as ConversationLogEntry).id === "string")
      )
      .sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function saveConversationLogs(entries: ConversationLogEntry[]): void {
  try {
    const trimmed = [...entries]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_STORED_CONVERSATIONS);
    localStorage.setItem(LOGBOOK_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function toLoggedExchanges(turns: TranslationTurn[]): LoggedExchange[] {
  return turns.map((t) => ({
    id: t.id,
    speakerSide: t.speakerSide,
    sourceLangCode: t.sourceLangCode,
    targetLangCode: t.targetLangCode,
    sourceText: t.sourceText,
    translatedText: t.translatedText,
    timestamp: t.timestamp,
  }));
}

export function createConversationEntry(params: {
  id: string;
  langA: LanguageOption;
  langB: LanguageOption;
  turns: TranslationTurn[];
  location: ConversationLocation | null;
  note?: string;
  existingStartedAt?: number;
}): ConversationLogEntry {
  const now = Date.now();
  const earliestTurn = params.turns.reduce(
    (min, t) => (t.timestamp < min ? t.timestamp : min),
    params.existingStartedAt ?? now
  );
  return {
    id: params.id,
    startedAt: params.existingStartedAt ?? earliestTurn,
    updatedAt: now,
    langACode: params.langA.code,
    langAName: params.langA.name,
    langBCode: params.langB.code,
    langBName: params.langB.name,
    turns: toLoggedExchanges(params.turns),
    location: params.location,
    note: params.note ?? "",
  };
}

export function formatLogDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatLogTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface GeocodeProxyResponse {
  result?: {
    placeId?: string;
    formattedAddress?: string;
    shortLabel?: string;
    lat?: number;
    lng?: number;
  } | null;
  error?: string;
  quotaExceeded?: boolean;
}

export async function reverseGeocodeCoords(
  lat: number,
  lng: number,
  source: "gps" | "map-pin" = "gps"
): Promise<ConversationLocation> {
  const fallbackLabel = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  try {
    const res = await fetch(
      `/api/geocode?lat=${encodeURIComponent(String(lat))}&lng=${encodeURIComponent(String(lng))}`
    );
    const data = (await res.json().catch(() => ({}))) as GeocodeProxyResponse;

    if (res.status === 429 || data.quotaExceeded) {
      window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
      throw new Error(data.error || "Google Maps geocoding quota exceeded.");
    }

    if (!res.ok) {
      throw new Error(data.error || "Unable to resolve street address for coordinates.");
    }

    if (data.result) {
      return {
        lat: data.result.lat ?? lat,
        lng: data.result.lng ?? lng,
        formattedAddress: data.result.formattedAddress || fallbackLabel,
        shortLabel: data.result.shortLabel || fallbackLabel,
        placeId: data.result.placeId,
        source,
      };
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("quota")) {
      throw err;
    }
    // Preserve exact coordinates even when reverse-geocoding network fails
  }

  return {
    lat,
    lng,
    formattedAddress: fallbackLabel,
    shortLabel: fallbackLabel,
    source,
  };
}

export async function forwardGeocodeAddress(address: string): Promise<ConversationLocation> {
  const clean = address.trim();
  if (!clean) {
    throw new Error("Enter a street address, landmark, or neighborhood to pin.");
  }

  const res = await fetch(`/api/geocode?address=${encodeURIComponent(clean)}`);
  const data = (await res.json().catch(() => ({}))) as GeocodeProxyResponse;

  if (res.status === 429 || data.quotaExceeded) {
    window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
    throw new Error(data.error || "Google Maps geocoding quota exceeded.");
  }

  if (!res.ok) {
    throw new Error(data.error || "Address lookup failed.");
  }

  if (!data.result || typeof data.result.lat !== "number" || typeof data.result.lng !== "number") {
    throw new Error(`No map location found for "${clean}". Try a fuller city or street name.`);
  }

  return {
    lat: data.result.lat,
    lng: data.result.lng,
    formattedAddress: data.result.formattedAddress || clean,
    shortLabel: data.result.shortLabel || clean,
    placeId: data.result.placeId,
    source: "search",
  };
}

export function requestBrowserCoordinates(): Promise<{ lat: number; lng: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Geolocation is not supported in this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission was denied. Allow location access or search/click on the map instead."
            )
          );
        } else {
          reject(new Error("Unable to read GPS position. Try searching an address or pinning the map."));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 60000,
      }
    );
  });
}
