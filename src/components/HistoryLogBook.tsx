import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from "@vis.gl/react-google-maps";
import {
  Calendar,
  Clock,
  Crosshair,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  MessageSquareText,
  NotebookPen,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  formatLogDate,
  formatLogTime,
  forwardGeocodeAddress,
  requestBrowserCoordinates,
  reverseGeocodeCoords,
  type ConversationLocation,
  type ConversationLogEntry,
} from "../data/historyLog";
import type { ChubbyLetterStyle } from "../data/skins";
import { OrbitingLettersFrame } from "./OrbitingLettersFrame";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 480,
  damping: 18,
  mass: 0.72,
};

const DEFAULT_MAP_CENTER = { lat: 48.8566, lng: 2.3522 };

interface HistoryLogBookProps {
  entries: ConversationLogEntry[];
  activeEntryId: string | null;
  orbitingLettersEnabled: boolean;
  chubbyLetterStyle?: ChubbyLetterStyle;
  onUpdateLocation: (entryId: string, location: ConversationLocation) => void;
  onUpdateNote: (entryId: string, note: string) => void;
  onDeleteEntry: (entryId: string) => void;
  onClearAllEntries: () => void;
  onLoadLanguagePair: (langACode: string, langBCode: string) => void;
  onLogCurrentNow: () => void;
  canLogCurrent: boolean;
}

function MapApiStatusWatcher({ onAuthOrLoadIssue }: { onAuthOrLoadIssue: (msg: string | null) => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE) {
      window.dispatchEvent(new CustomEvent("gmp-quota-exceeded"));
      onAuthOrLoadIssue("Google Maps authentication failed or demo quota reached.");
    } else if (status === APILoadingStatus.FAILED) {
      onAuthOrLoadIssue("Unable to load Google Maps JavaScript SDK. Check network connection.");
    } else if (status === APILoadingStatus.LOADED) {
      onAuthOrLoadIssue(null);
    }
  }, [onAuthOrLoadIssue, status]);
  return null;
}

function MapCameraSync({
  selectedLocation,
  pinnedEntries,
}: {
  selectedLocation: ConversationLocation | null;
  pinnedEntries: ConversationLogEntry[];
}) {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    if (selectedLocation) {
      map.panTo({ lat: selectedLocation.lat, lng: selectedLocation.lng });
      const currentZoom = map.getZoom() ?? 4;
      if (currentZoom < 13) {
        map.setZoom(14);
      }
      return;
    }

    const googleMaps = (
      window as unknown as {
        google?: {
          maps?: {
            LatLngBounds?: new () => {
              extend: (point: { lat: number; lng: number }) => void;
            };
          };
        };
      }
    ).google?.maps;

    if (pinnedEntries.length > 0 && googleMaps?.LatLngBounds) {
      const bounds = new googleMaps.LatLngBounds();
      for (const item of pinnedEntries) {
        if (item.location) {
          bounds.extend({ lat: item.location.lat, lng: item.location.lng });
        }
      }
      map.fitBounds(bounds as unknown as Parameters<typeof map.fitBounds>[0], 56);
    }
  }, [map, pinnedEntries, selectedLocation]);

  return null;
}

function ConversationMapMarker({
  entry,
  selected,
  onSelect,
}: {
  entry: ConversationLogEntry;
  selected: boolean;
  onSelect: () => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (!entry.location) return null;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: entry.location.lat, lng: entry.location.lng }}
        onClick={onSelect}
        title={`${entry.langAName} ↔ ${entry.langBName} · ${entry.location.shortLabel}`}
        zIndex={selected ? 50 : 10}
      >
        <Pin
          background={selected ? "#C43767" : "#1E5AB6"}
          borderColor={selected ? "#8D1F46" : "#133E82"}
          glyphColor="#FFFFFF"
          scale={selected ? 1.25 : 1.0}
        />
      </AdvancedMarker>

      {selected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onSelect}>
          <div className="p-1 text-[#18221D] space-y-1">
            <div className="text-xs font-bold text-[#1E5AB6]">
              {entry.langAName} ↔ {entry.langBName}
            </div>
            <div className="text-xs font-medium text-[#18221D]">
              {entry.location.formattedAddress}
            </div>
            <div className="text-[11px] text-[#5A6E63]">
              {formatLogDate(entry.updatedAt)} · {formatLogTime(entry.updatedAt)} · {entry.turns.length}{" "}
              {entry.turns.length === 1 ? "exchange" : "exchanges"}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function HistoryLogBook({
  entries,
  activeEntryId,
  orbitingLettersEnabled,
  chubbyLetterStyle = "inflated-balloon",
  onUpdateLocation,
  onUpdateNote,
  onDeleteEntry,
  onClearAllEntries,
  onLoadLanguagePair,
  onLogCurrentNow,
  canLogCurrent,
}: HistoryLogBookProps) {
  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || "";

  const [selectedId, setSelectedId] = useState<string | null>(
    () => activeEntryId ?? entries[0]?.id ?? null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [addressQuery, setAddressQuery] = useState("");
  const [dropPinMode, setDropPinMode] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [searchingAddress, setSearchingAddress] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [mapSdkIssue, setMapSdkIssue] = useState<string | null>(null);

  useEffect(() => {
    if (entries.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !entries.some((e) => e.id === selectedId)) {
      setSelectedId(activeEntryId && entries.some((e) => e.id === activeEntryId) ? activeEntryId : entries[0].id);
    }
  }, [activeEntryId, entries, selectedId]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (pinnedOnly && !entry.location) return false;
      if (!q) return true;
      const haystacks = [
        entry.langAName,
        entry.langBName,
        entry.note,
        entry.location?.formattedAddress ?? "",
        entry.location?.shortLabel ?? "",
        ...entry.turns.flatMap((t) => [t.sourceText, t.translatedText]),
      ];
      return haystacks.some((h) => h.toLowerCase().includes(q));
    });
  }, [entries, pinnedOnly, searchQuery]);

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? filteredEntries[0] ?? null,
    [entries, filteredEntries, selectedId]
  );

  const pinnedEntries = useMemo(
    () => filteredEntries.filter((e) => e.location !== null),
    [filteredEntries]
  );

  const initialCenter = useMemo(() => {
    if (selectedEntry?.location) {
      return { lat: selectedEntry.location.lat, lng: selectedEntry.location.lng };
    }
    const firstPinned = entries.find((e) => e.location);
    if (firstPinned?.location) {
      return { lat: firstPinned.location.lat, lng: firstPinned.location.lng };
    }
    return DEFAULT_MAP_CENTER;
  }, [entries, selectedEntry?.location]);

  const handlePinGpsForSelected = useCallback(async () => {
    if (!selectedEntry) return;
    setLocatingGps(true);
    setMapError(null);
    try {
      const coords = await requestBrowserCoordinates();
      const loc = await reverseGeocodeCoords(coords.lat, coords.lng, "gps");
      onUpdateLocation(selectedEntry.id, loc);
      setDropPinMode(false);
    } catch (err) {
      setMapError(err instanceof Error ? err.message : "Unable to pin GPS location.");
    } finally {
      setLocatingGps(false);
    }
  }, [onUpdateLocation, selectedEntry]);

  const handleSearchAddressSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedEntry || !addressQuery.trim()) return;
      setSearchingAddress(true);
      setMapError(null);
      try {
        const loc = await forwardGeocodeAddress(addressQuery);
        onUpdateLocation(selectedEntry.id, loc);
        setAddressQuery("");
        setDropPinMode(false);
      } catch (err) {
        setMapError(err instanceof Error ? err.message : "Address lookup failed.");
      } finally {
        setSearchingAddress(false);
      }
    },
    [addressQuery, onUpdateLocation, selectedEntry]
  );

  const handleMapClick = useCallback(
    async (ev: { detail: { latLng?: { lat: number; lng: number } | null } }) => {
      if (!dropPinMode || !selectedEntry || !ev.detail.latLng) return;
      const { lat, lng } = ev.detail.latLng;
      setMapError(null);
      try {
        const loc = await reverseGeocodeCoords(lat, lng, "map-pin");
        onUpdateLocation(selectedEntry.id, loc);
      } catch (err) {
        setMapError(err instanceof Error ? err.message : "Unable to resolve clicked location.");
      } finally {
        setDropPinMode(false);
      }
    },
    [dropPinMode, onUpdateLocation, selectedEntry]
  );

  const handleExportAllLogs = useCallback(() => {
    if (entries.length === 0) return;
    const sections = entries.map((entry, index) => {
      const locLine = entry.location
        ? `${entry.location.formattedAddress} (${entry.location.lat.toFixed(5)}, ${entry.location.lng.toFixed(5)})`
        : "No location pinned";
      const exchanges = entry.turns
        .map((t) => {
          const time = formatLogTime(t.timestamp);
          const src = t.speakerSide === "A" ? entry.langAName : entry.langBName;
          const tgt = t.speakerSide === "A" ? entry.langBName : entry.langAName;
          return `  [${time}] ${src}: ${t.sourceText}\n  [${time}] ${tgt}: ${t.translatedText}`;
        })
        .join("\n\n");
      return `=== Conversation #${index + 1}: ${entry.langAName} <-> ${entry.langBName} ===\nDate: ${formatLogDate(entry.updatedAt)} at ${formatLogTime(entry.updatedAt)}\nLocation: ${locLine}${entry.note ? `\nNote: ${entry.note}` : ""}\n\n${exchanges}`;
    });

    const blob = new Blob([`Wayfare Travel Conversation Log Book\n\n${sections.join("\n\n")}`], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wayfare-logbook-${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [entries]);

  return (
    <main className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Header Hero Band */}
        <OrbitingLettersFrame
          enabled={orbitingLettersEnabled}
          letterStyle={chubbyLetterStyle}
          variant="travel"
          density="full"
          duration={22}
        >
          <section className="chabby-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#167A6E] mb-1">
                Travel Journal · Date, Time & Interactive Map
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-[#18221D] font-display">
                Conversation History Log Book
              </h1>
              <p className="text-sm text-[#4B5E53] mt-1">
                Every live conversation is saved with its date, timestamp, transcript, and optional Google Maps location pin.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {canLogCurrent && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04, y: -1 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={onLogCurrentNow}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold text-white bg-[#167A6E] hover:bg-[#126258] rounded-2xl inline-flex items-center gap-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_6px_16px_-6px_rgba(22,122,110,0.45)]"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Save Active Chat</span>
                </motion.button>
              )}
              <motion.button
                type="button"
                whileHover={entries.length > 0 ? { scale: 1.04, y: -1 } : undefined}
                whileTap={entries.length > 0 ? { scaleX: 1.07, scaleY: 0.9 } : undefined}
                transition={bouncySpring}
                onClick={handleExportAllLogs}
                disabled={entries.length === 0}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold text-[#18221D] chabby-field hover:bg-[#F3F8F4] disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Log Book</span>
              </motion.button>
              {entries.length > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.04, y: -1 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={onClearAllEntries}
                  className="min-h-[44px] px-3.5 py-2 text-xs font-semibold text-[#C43767] bg-[#FDF2F6] hover:bg-[#FAE6EE] border-2 border-[#F2C6D5] rounded-2xl inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear Log</span>
                </motion.button>
              )}
            </div>
          </section>
        </OrbitingLettersFrame>

        {/* Main Two-Column Map + History Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Timeline List & Filters */}
          <section className="lg:col-span-5 space-y-4">
            <OrbitingLettersFrame
              enabled={orbitingLettersEnabled}
              letterStyle={chubbyLetterStyle}
              variant="multilingual"
              density="compact"
              duration={16}
            >
              <div className="chabby-card p-4 space-y-3">
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#6B8074] absolute left-3.5 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search words, cities, languages, or notes..."
                    className="w-full min-h-[46px] pl-10 pr-3.5 py-2 text-sm bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-[#5A6E63]">
                  <span>
                    {filteredEntries.length} {filteredEntries.length === 1 ? "conversation" : "conversations"} ·{" "}
                    {pinnedEntries.length} mapped
                  </span>
                  <button
                    type="button"
                    onClick={() => setPinnedOnly((prev) => !prev)}
                    className={`px-3.5 py-1.5 min-h-[34px] rounded-xl border-2 font-semibold transition-colors ${
                      pinnedOnly
                        ? "bg-[#1E5AB6] text-white border-[#1E5AB6]"
                        : "bg-[#F3F8F4] text-[#4B5E53] border-[#D4E4D6] hover:border-[#A9C9AF]"
                    }`}
                  >
                    {pinnedOnly ? "Showing Mapped Only" : "Filter: Mapped Only"}
                  </button>
                </div>
              </div>
            </OrbitingLettersFrame>

            {filteredEntries.length === 0 ? (
              <div className="chabby-card p-8 text-center space-y-2.5">
                <MessageSquareText className="w-8 h-8 text-[#6B8074] mx-auto" />
                <h2 className="text-base font-semibold text-[#18221D]">
                  {entries.length === 0 ? "No conversations logged yet" : "No matching logs found"}
                </h2>
                <p className="text-sm text-[#5A6E63]">
                  {entries.length === 0
                    ? "Start speaking in the Live Interpreter and every exchange will automatically appear here with its date, time, and optional map location."
                    : "Try clearing your search filter or disabling Mapped Only."}
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                {filteredEntries.map((entry) => {
                  const isSelected = selectedEntry?.id === entry.id;
                  const firstLine = entry.turns[0]?.translatedText || entry.turns[0]?.sourceText || "Conversation logged";
                  return (
                    <motion.button
                      key={entry.id}
                      type="button"
                      whileHover={{ scale: 1.01, y: -1 }}
                      whileTap={{ scaleX: 1.02, scaleY: 0.96 }}
                      transition={bouncySpring}
                      onClick={() => setSelectedId(entry.id)}
                      className={`w-full text-left p-4 rounded-3xl border-2 transition-all ${
                        isSelected
                          ? "bg-white border-[#1E5AB6] ring-2 ring-[#1E5AB6]/20 shadow-[0_12px_28px_-12px_rgba(30,90,182,0.35)]"
                          : "chabby-field hover:border-[#9AC2A3]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div className="text-sm font-bold text-[#18221D]">
                          {entry.langAName} ↔ {entry.langBName}
                        </div>
                        <span className="text-[11px] font-semibold text-[#167A6E] shrink-0">
                          {entry.turns.length} {entry.turns.length === 1 ? "turn" : "turns"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5A6E63] mb-2">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{formatLogDate(entry.updatedAt)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{formatLogTime(entry.updatedAt)}</span>
                        </span>
                      </div>

                      <p className="text-xs text-[#4B5E53] line-clamp-2 mb-2">{firstLine}</p>

                      <div className="flex items-center gap-1.5 text-xs">
                        <MapPin
                          className={`w-3.5 h-3.5 shrink-0 ${
                            entry.location ? "text-[#C43767]" : "text-[#8BA093]"
                          }`}
                        />
                        <span
                          className={`truncate ${
                            entry.location ? "font-medium text-[#18221D]" : "text-[#7A8F82]"
                          }`}
                        >
                          {entry.location ? entry.location.shortLabel : "Location not pinned yet"}
                        </span>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Interactive Google Map + Selected Conversation Inspector */}
          <section className="lg:col-span-7 space-y-5">
            <OrbitingLettersFrame
              enabled={orbitingLettersEnabled}
              letterStyle={chubbyLetterStyle}
              variant="travel"
              density="full"
              duration={24}
            >
              <div className="chabby-card overflow-hidden">
                {/* Map Toolbar */}
                <div className="p-4 sm:p-5 border-b-2 border-[#E3EFE5] bg-[#F4F9F5] flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-bold text-[#18221D] flex items-center gap-1.5">
                        <MapPin className="w-4 h-4 text-[#C43767]" />
                        <span>Conversation Map</span>
                      </h2>
                      <p className="text-xs text-[#5A6E63]">
                        {selectedEntry
                          ? `Pinning location for ${selectedEntry.langAName} ↔ ${selectedEntry.langBName}`
                          : "Select or record a conversation to tag its location on Google Maps."}
                      </p>
                    </div>

                    {selectedEntry && (
                      <div className="flex flex-wrap items-center gap-2">
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                          transition={bouncySpring}
                          onClick={() => void handlePinGpsForSelected()}
                          disabled={locatingGps}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-60 rounded-xl inline-flex items-center gap-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]"
                        >
                          {locatingGps ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Crosshair className="w-3.5 h-3.5" />
                          )}
                          <span>{locatingGps ? "Locating..." : "Use Current GPS"}</span>
                        </motion.button>

                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.03 }}
                          whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                          transition={bouncySpring}
                          onClick={() => setDropPinMode((prev) => !prev)}
                          className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-xl border-2 inline-flex items-center gap-1.5 ${
                            dropPinMode
                              ? "bg-[#C43767] text-white border-[#C43767]"
                              : "bg-white text-[#18221D] border-[#C2DAC5] hover:bg-[#EEF5EF]"
                          }`}
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>{dropPinMode ? "Click Map Now..." : "Drop Pin on Map"}</span>
                        </motion.button>
                      </div>
                    )}
                  </div>

                  {selectedEntry && (
                    <form onSubmit={(e) => void handleSearchAddressSubmit(e)} className="flex gap-2">
                      <div className="relative flex-1 min-w-0 flex items-center">
                        <Search className="w-4 h-4 text-[#6B8074] absolute left-3.5 pointer-events-none" />
                        <input
                          type="text"
                          value={addressQuery}
                          onChange={(e) => setAddressQuery(e.target.value)}
                          placeholder="Search place or street address (e.g. Alexanderplatz, Berlin)..."
                          className="w-full min-h-[42px] pl-10 pr-3.5 py-1.5 text-sm bg-white border-2 border-[#CBE0CE] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={searchingAddress || !addressQuery.trim()}
                        className="min-h-[42px] px-4 py-1.5 text-xs font-semibold text-white bg-[#167A6E] hover:bg-[#126258] disabled:opacity-50 rounded-2xl shrink-0"
                      >
                        {searchingAddress ? "Pinning..." : "Pin Place"}
                      </button>
                    </form>
                  )}

                  {(mapError || mapSdkIssue) && (
                    <div
                      role="alert"
                      className="px-3 py-2 bg-red-50 border-2 border-red-200 text-red-900 rounded-2xl text-xs"
                    >
                      {mapError || mapSdkIssue}
                    </div>
                  )}
                </div>

                {/* Explicit Height Interactive Google Map Container */}
                <div className="relative h-[320px] sm:h-[370px] w-full bg-[#DCEADE]">
                  {!mapsApiKey ? (
                    <div className="h-full flex items-center justify-center p-6 text-center text-sm text-[#4B5E53]">
                      Google Maps API key is not available in the client environment. Restart or check Settings &gt; Secrets.
                    </div>
                  ) : (
                    <APIProvider apiKey={mapsApiKey} libraries={["marker"]} language="en" region="US">
                      <MapApiStatusWatcher onAuthOrLoadIssue={setMapSdkIssue} />
                      <GoogleMap
                        mapId="DEMO_MAP_ID"
                        defaultCenter={initialCenter}
                        defaultZoom={selectedEntry?.location ? 14 : 4}
                        gestureHandling="greedy"
                        internalUsageAttributionIds={["gmp_mcp_codeassist_v1_aistudio"]}
                        onClick={(ev) => void handleMapClick(ev)}
                        style={{ width: "100%", height: "100%" }}
                      >
                        <MapCameraSync
                          selectedLocation={selectedEntry?.location ?? null}
                          pinnedEntries={pinnedEntries}
                        />
                        {pinnedEntries.map((entry) => (
                          <ConversationMapMarker
                            key={entry.id}
                            entry={entry}
                            selected={selectedEntry?.id === entry.id}
                            onSelect={() => setSelectedId(entry.id)}
                          />
                        ))}
                      </GoogleMap>
                    </APIProvider>
                  )}

                  {dropPinMode && (
                    <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#18221D]/90 text-white text-xs font-medium shadow-md">
                      Tap anywhere on the map to pin this conversation
                    </div>
                  )}
                </div>
              </div>
            </OrbitingLettersFrame>

            {/* Selected Conversation Detailed Transcript & Note Card */}
            {selectedEntry && (
              <div className="chabby-card p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b-2 border-[#E5F0E7]">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-[#18221D] font-display">
                        {selectedEntry.langAName} ↔ {selectedEntry.langBName}
                      </h3>
                      <span className="text-xs text-[#5A6E63]">
                        {formatLogDate(selectedEntry.updatedAt)} · {formatLogTime(selectedEntry.updatedAt)}
                      </span>
                    </div>
                    <div className="text-xs text-[#4B5E53] flex flex-wrap items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-[#C43767] shrink-0" />
                      {selectedEntry.location ? (
                        <>
                          <span>{selectedEntry.location.formattedAddress}</span>
                          <a
                            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${selectedEntry.location.lat},${selectedEntry.location.lng}`
                            )}${
                              selectedEntry.location.placeId
                                ? `&query_place_id=${encodeURIComponent(selectedEntry.location.placeId)}`
                                : ""
                            }`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[#1E5AB6] hover:underline font-medium"
                          >
                            <span>Open in Maps</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </>
                      ) : (
                        <span className="text-[#7A8F82]">
                          No location tagged — click "Use Current GPS", search a place, or click the map above.
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onLoadLanguagePair(selectedEntry.langACode, selectedEntry.langBCode)
                      }
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#1E5AB6] bg-[#EDF4FC] hover:bg-[#DFECFA] rounded-xl"
                    >
                      Resume Pair
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteEntry(selectedEntry.id)}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#C43767] bg-[#FDF2F6] hover:bg-[#FAE6EE] rounded-xl"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {/* Editable Trip Note */}
                <div className="flex items-center gap-2">
                  <NotebookPen className="w-4 h-4 text-[#5A6E63] shrink-0" />
                  <input
                    type="text"
                    value={selectedEntry.note}
                    onChange={(e) => onUpdateNote(selectedEntry.id, e.target.value)}
                    placeholder="Add a quick note (e.g. Pharmacy near Marienplatz, Train ticket booth)..."
                    className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                  />
                </div>

                {/* Transcript Exchanges */}
                <div className="divide-y divide-[#EDF4EE] max-h-[320px] overflow-y-auto border-2 border-[#E5F0E7] rounded-2xl bg-[#FAFDFB]">
                  {selectedEntry.turns.map((turn) => {
                    const srcName =
                      turn.speakerSide === "A" ? selectedEntry.langAName : selectedEntry.langBName;
                    const tgtName =
                      turn.speakerSide === "A" ? selectedEntry.langBName : selectedEntry.langAName;
                    return (
                      <div key={turn.id} className="p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-[#5A6E63]">
                          <span className="font-semibold text-[#1E5AB6]">
                            {srcName} → {tgtName}
                          </span>
                          <span className="font-mono-tabular">{formatLogTime(turn.timestamp)}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm">
                          <div className="text-[#4B5E53]">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#74887C] block">
                              Spoken
                            </span>
                            {turn.sourceText || "—"}
                          </div>
                          <div className="text-[#18221D] font-medium">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#167A6E] block">
                              Translated
                            </span>
                            {turn.translatedText || "—"}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
