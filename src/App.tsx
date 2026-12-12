import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  Compass,
  Crosshair,
  Download,
  Handshake,
  History,
  Loader2,
  MapPin,
  Menu,
  Mic,
  PlusCircle,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AudioBars } from "./components/AudioBars";
import { CaptionFeed } from "./components/CaptionFeed";
import { EmergencyPhrasebook } from "./components/EmergencyPhrasebook";
import { FirstContactModal } from "./components/FirstContactModal";
import { FooterDrawer } from "./components/FooterDrawer";
import { HistoryLogBook } from "./components/HistoryLogBook";
import { LanguagePicker } from "./components/LanguagePicker";
import { OrbitingLettersFrame } from "./components/OrbitingLettersFrame";
import { SetupPage } from "./components/SetupPage";
import { SituationsModal } from "./components/SituationsModal";
import {
  createConversationEntry,
  loadConversationLogs,
  requestBrowserCoordinates,
  reverseGeocodeCoords,
  saveConversationLogs,
  toLoggedExchanges,
  type ConversationLocation,
  type ConversationLogEntry,
} from "./data/historyLog";
import {
  TRAVEL_CONTEXT_PRESETS,
  TRAVEL_LANGUAGES,
  type LanguageOption,
  type ViewLayoutMode,
  type VoiceOption,
} from "./data/languages";
import {
  loadCustomSituations,
  requestCustomSituationPack,
  saveCustomSituations,
  type AnySituationId,
  type CustomSituationPack,
} from "./data/situations";
import {
  getSkinById,
  type ChubbyLetterStyle,
  type SkinId,
} from "./data/skins";
import { useLiveInterpreter } from "./hooks/useLiveInterpreter";
import {
  clearCustomSkinImage,
  loadCustomSkinImage,
  saveCustomSkinImage,
} from "./lib/skinImageStorage";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 480,
  damping: 18,
  mass: 0.72,
};

const SETUP_STORAGE_KEY = "wayfare_setup_v1";

type ActivePage = "interpreter" | "history" | "setup";

interface SavedSetupState {
  langACode?: string;
  langBCode?: string;
  viewMode?: ViewLayoutMode;
  voiceName?: string;
  outputMuted?: boolean;
  selectedPresetId?: string;
  customGlossary?: string;
  orbitingLettersEnabled?: boolean;
  chubbyLetterStyle?: ChubbyLetterStyle;
  skinId?: SkinId;
  customSkinContrast?: "light" | "dark";
  autoTagLocation?: boolean;
}

function readSavedSetup(): SavedSetupState {
  try {
    const raw = localStorage.getItem(SETUP_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as SavedSetupState;
  } catch {
    return {};
  }
}

function makeLogSessionId(): string {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [initialSetup] = useState<SavedSetupState>(() => readSavedSetup());
  const [activePage, setActivePage] = useState<ActivePage>("interpreter");

  const [langA, setLangA] = useState<LanguageOption>(
    () => TRAVEL_LANGUAGES.find((l) => l.code === initialSetup.langACode) ?? TRAVEL_LANGUAGES[0]
  );
  const [langB, setLangB] = useState<LanguageOption>(
    () => TRAVEL_LANGUAGES.find((l) => l.code === initialSetup.langBCode) ?? TRAVEL_LANGUAGES[1]
  );
  const [viewMode, setViewMode] = useState<ViewLayoutMode>(
    initialSetup.viewMode === "face-to-face" ? "face-to-face" : "side-by-side"
  );
  const [voiceName, setVoiceName] = useState<string>(initialSetup.voiceName || "auto");
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [outputMuted, setOutputMuted] = useState<boolean>(Boolean(initialSetup.outputMuted));
  const [orbitingLettersEnabled, setOrbitingLettersEnabled] = useState<boolean>(
    initialSetup.orbitingLettersEnabled ?? true
  );
  const [chubbyLetterStyle, setChubbyLetterStyle] = useState<ChubbyLetterStyle>(
    initialSetup.chubbyLetterStyle ?? "inflated-balloon"
  );
  const [skinId, setSkinId] = useState<SkinId>(initialSetup.skinId ?? "pistachio-studio");
  const [customSkinImage, setCustomSkinImage] = useState<string | null>(() =>
    loadCustomSkinImage()
  );
  const [customSkinContrast, setCustomSkinContrast] = useState<"light" | "dark">(
    initialSetup.customSkinContrast === "dark" ? "dark" : "light"
  );
  const [bgImageFailed, setBgImageFailed] = useState(false);
  const [autoTagLocation, setAutoTagLocation] = useState<boolean>(
    Boolean(initialSetup.autoTagLocation)
  );

  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const [phrasebookOpen, setPhrasebookOpen] = useState(false);
  const [firstContactOpen, setFirstContactOpen] = useState(false);
  const [situationsOpen, setSituationsOpen] = useState(false);
  const [footerDrawerOpen, setFooterDrawerOpen] = useState(false);
  const [selectedSituationId, setSelectedSituationId] = useState<AnySituationId>("restaurant");
  const [customSituations, setCustomSituations] = useState<CustomSituationPack[]>(() =>
    loadCustomSituations()
  );
  const [generatingCustomSituation, setGeneratingCustomSituation] = useState(false);
  const [burgerMenuOpen, setBurgerMenuOpen] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState(
    initialSetup.selectedPresetId || "general"
  );
  const [customGlossary, setCustomGlossary] = useState(initialSetup.customGlossary || "");
  const [headerLogoFailed, setHeaderLogoFailed] = useState(false);

  // Google Maps Demo Key Quota Warning Banner State
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Conversation History Log Book State
  const [conversationLogs, setConversationLogs] = useState<ConversationLogEntry[]>(() =>
    loadConversationLogs()
  );
  const [activeLogId, setActiveLogId] = useState<string>(() => makeLogSessionId());
  const [activeSessionLocation, setActiveSessionLocation] =
    useState<ConversationLocation | null>(null);
  const [pinningGps, setPinningGps] = useState(false);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const autoTagAttemptedForRef = useRef<string | null>(null);
  const burgerContainerRef = useRef<HTMLDivElement>(null);

  const activeSkin = useMemo(
    () => getSkinById(skinId, customSkinImage, customSkinContrast),
    [customSkinContrast, customSkinImage, skinId]
  );

  useEffect(() => {
    setBgImageFailed(false);
  }, [activeSkin.backgroundImage]);

  const skinCssVars = useMemo(
    () =>
      ({
        "--skin-bg": activeSkin.bgGradient,
        "--skin-header-bg": activeSkin.headerBg,
        "--skin-card-bg": activeSkin.cardBg,
        "--skin-card-border": activeSkin.cardBorder,
        "--skin-card-bevel": activeSkin.cardBevelBottom,
        "--skin-engrave-dark": activeSkin.engraveDark,
        "--skin-engrave-light": activeSkin.engraveLight,
        "--skin-engrave-rim": activeSkin.engraveRim,
        "--skin-field-bg": activeSkin.fieldBg,
        "--skin-field-border": activeSkin.fieldBorder,
        "--skin-dock-bg": activeSkin.dockBg,
        "--skin-surface-muted": activeSkin.surfaceMuted,
        "--skin-text": activeSkin.textPrimary,
        "--skin-text-secondary": activeSkin.textSecondary,
        "--skin-accent-a": activeSkin.accentA,
        "--skin-accent-b": activeSkin.accentB,
        "--skin-accent-c": activeSkin.accentC,
      }) as CSSProperties,
    [activeSkin]
  );

  const handleUploadCustomSkinImage = useCallback((dataUrl: string) => {
    saveCustomSkinImage(dataUrl);
    setCustomSkinImage(dataUrl);
    setSkinId("custom-upload");
  }, []);

  const handleClearCustomSkinImage = useCallback(() => {
    clearCustomSkinImage();
    setCustomSkinImage(null);
    setSkinId((cur) => (cur === "custom-upload" ? "pistachio-studio" : cur));
  }, []);

  useEffect(() => {
    saveCustomSituations(customSituations);
  }, [customSituations]);

  const handleGenerateCustomSituation = useCallback(
    async (prompt: string): Promise<CustomSituationPack | null> => {
      const clean = prompt.trim();
      if (clean.length < 2) return null;
      setGeneratingCustomSituation(true);
      try {
        const pack = await requestCustomSituationPack(clean, langA, langB);
        setCustomSituations((prev) => {
          const withoutSamePrompt = prev.filter(
            (item) => item.prompt.toLowerCase() !== pack.prompt.toLowerCase()
          );
          return [pack, ...withoutSamePrompt].slice(0, 12);
        });
        setSelectedSituationId(pack.id);
        return pack;
      } finally {
        setGeneratingCustomSituation(false);
      }
    },
    [langA, langB]
  );

  const handleDeleteCustomSituation = useCallback((id: string) => {
    setCustomSituations((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Listen for Google Maps Demo Key quota / auth failures at top level
  useEffect(() => {
    const onQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener("gmp-quota-exceeded", onQuotaExceeded);
    return () => window.removeEventListener("gmp-quota-exceeded", onQuotaExceeded);
  }, []);

  // Persist user preferences
  useEffect(() => {
    try {
      const payload: SavedSetupState = {
        langACode: langA.code,
        langBCode: langB.code,
        viewMode,
        voiceName,
        outputMuted,
        selectedPresetId,
        customGlossary,
        orbitingLettersEnabled,
        chubbyLetterStyle,
        skinId,
        customSkinContrast,
        autoTagLocation,
      };
      localStorage.setItem(SETUP_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    autoTagLocation,
    chubbyLetterStyle,
    customGlossary,
    customSkinContrast,
    langA.code,
    langB.code,
    orbitingLettersEnabled,
    outputMuted,
    selectedPresetId,
    skinId,
    viewMode,
    voiceName,
  ]);

  // Persist conversation logs whenever updated
  useEffect(() => {
    saveConversationLogs(conversationLogs);
  }, [conversationLogs]);

  // Close burger menu on outside click or Escape
  useEffect(() => {
    if (!burgerMenuOpen) return;
    const onClickOutside = (e: MouseEvent) => {
      if (
        burgerContainerRef.current &&
        !burgerContainerRef.current.contains(e.target as Node)
      ) {
        setBurgerMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setBurgerMenuOpen(false);
    };
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [burgerMenuOpen]);

  const activeGlossary = useMemo(() => {
    const preset = TRAVEL_CONTEXT_PRESETS.find((p) => p.id === selectedPresetId);
    const parts = [preset?.glossary ?? "", customGlossary.trim()].filter(Boolean);
    return parts.join(", ");
  }, [selectedPresetId, customGlossary]);

  const {
    activeSide,
    connectionState,
    errorMessage,
    turns,
    liveDraft,
    inputLevel,
    outputLevel,
    replayingTurnId,
    startSide,
    stopSession,
    replayTurnAudio,
    clearHistory,
    dismissError,
  } = useLiveInterpreter({
    langA,
    langB,
    voiceName,
    glossary: activeGlossary,
    outputMuted,
  });

  // Auto-upsert active conversation into History Log Book whenever new turns arrive
  useEffect(() => {
    if (turns.length === 0) return;

    setConversationLogs((prev) => {
      const existing = prev.find((entry) => entry.id === activeLogId);
      if (existing) {
        const updated: ConversationLogEntry = {
          ...existing,
          updatedAt: Date.now(),
          langACode: langA.code,
          langAName: langA.name,
          langBCode: langB.code,
          langBName: langB.name,
          turns: toLoggedExchanges(turns),
          location: existing.location ?? activeSessionLocation,
        };
        return [updated, ...prev.filter((entry) => entry.id !== activeLogId)];
      }

      const created = createConversationEntry({
        id: activeLogId,
        langA,
        langB,
        turns,
        location: activeSessionLocation,
      });
      return [created, ...prev];
    });
  }, [activeLogId, activeSessionLocation, langA, langB, turns]);

  // Optional background auto-tag GPS once per active conversation
  useEffect(() => {
    if (!autoTagLocation || turns.length === 0 || activeSessionLocation) return;
    if (autoTagAttemptedForRef.current === activeLogId) return;
    autoTagAttemptedForRef.current = activeLogId;

    let cancelled = false;
    requestBrowserCoordinates()
      .then((coords) => reverseGeocodeCoords(coords.lat, coords.lng, "gps"))
      .then((loc) => {
        if (cancelled) return;
        setActiveSessionLocation(loc);
        setConversationLogs((prev) =>
          prev.map((entry) =>
            entry.id === activeLogId && !entry.location ? { ...entry, location: loc } : entry
          )
        );
      })
      .catch(() => {
        // Silent fallback if user hasn't granted GPS permission yet
      });

    return () => {
      cancelled = true;
    };
  }, [activeLogId, activeSessionLocation, autoTagLocation, turns.length]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/voices")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.voices && Array.isArray(data.voices)) {
          setVoices(data.voices);
        }
      })
      .catch(() => {
        // Fallback handled gracefully with Mirror Speaker Voice default
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectLangA = useCallback(
    (next: LanguageOption) => {
      if (activeSide) stopSession();
      setLangA(next);
    },
    [activeSide, stopSession]
  );

  const handleSelectLangB = useCallback(
    (next: LanguageOption) => {
      if (activeSide) stopSession();
      setLangB(next);
    },
    [activeSide, stopSession]
  );

  const handleSwapLanguages = useCallback(() => {
    if (activeSide) stopSession();
    setLangA(langB);
    setLangB(langA);
  }, [activeSide, langA, langB, stopSession]);

  const handlePinCurrentGps = useCallback(async () => {
    setPinningGps(true);
    setGpsStatusNote(null);
    try {
      const coords = await requestBrowserCoordinates();
      const loc = await reverseGeocodeCoords(coords.lat, coords.lng, "gps");
      setActiveSessionLocation(loc);
      setGpsStatusNote(`Pinned: ${loc.shortLabel}`);

      setConversationLogs((prev) =>
        prev.map((entry) =>
          entry.id === activeLogId ? { ...entry, location: loc, updatedAt: Date.now() } : entry
        )
      );
    } catch (err) {
      setGpsStatusNote(err instanceof Error ? err.message : "Could not pin GPS location.");
    } finally {
      setPinningGps(false);
    }
  }, [activeLogId]);

  const handleLogCurrentNow = useCallback(() => {
    if (turns.length === 0) return;
    setConversationLogs((prev) => {
      const existing = prev.find((entry) => entry.id === activeLogId);
      if (existing) {
        const updated: ConversationLogEntry = {
          ...existing,
          updatedAt: Date.now(),
          turns: toLoggedExchanges(turns),
          location: existing.location ?? activeSessionLocation,
        };
        return [updated, ...prev.filter((e) => e.id !== activeLogId)];
      }
      const created = createConversationEntry({
        id: activeLogId,
        langA,
        langB,
        turns,
        location: activeSessionLocation,
      });
      return [created, ...prev];
    });
  }, [activeLogId, activeSessionLocation, langA, langB, turns]);

  const handleStartNewLoggedSession = useCallback(() => {
    if (activeSide) stopSession();
    if (turns.length > 0) {
      handleLogCurrentNow();
    }
    clearHistory();
    setActiveLogId(makeLogSessionId());
    setActiveSessionLocation(null);
    setGpsStatusNote(null);
    autoTagAttemptedForRef.current = null;
  }, [activeSide, clearHistory, handleLogCurrentNow, stopSession, turns.length]);

  const handleUpdateLogLocation = useCallback(
    (entryId: string, location: ConversationLocation) => {
      if (entryId === activeLogId) {
        setActiveSessionLocation(location);
      }
      setConversationLogs((prev) =>
        prev.map((entry) =>
          entry.id === entryId ? { ...entry, location, updatedAt: Date.now() } : entry
        )
      );
    },
    [activeLogId]
  );

  const handleUpdateLogNote = useCallback((entryId: string, note: string) => {
    setConversationLogs((prev) =>
      prev.map((entry) => (entry.id === entryId ? { ...entry, note } : entry))
    );
  }, []);

  const handleDeleteLogEntry = useCallback((entryId: string) => {
    setConversationLogs((prev) => prev.filter((entry) => entry.id !== entryId));
  }, []);

  const handleClearAllLogs = useCallback(() => {
    setConversationLogs([]);
  }, []);

  const handleLoadLanguagePair = useCallback(
    (langACode: string, langBCode: string) => {
      if (activeSide) stopSession();
      const nextA = TRAVEL_LANGUAGES.find((l) => l.code === langACode);
      const nextB = TRAVEL_LANGUAGES.find((l) => l.code === langBCode);
      if (nextA) setLangA(nextA);
      if (nextB) setLangB(nextB);
      setActivePage("interpreter");
    },
    [activeSide, stopSession]
  );

  const handleNavigate = useCallback(
    (page: ActivePage) => {
      if (page !== "interpreter" && activeSide) {
        stopSession();
      }
      setActivePage(page);
      setBurgerMenuOpen(false);
    },
    [activeSide, stopSession]
  );

  const handleExportTranscript = useCallback(() => {
    if (turns.length === 0) return;
    const lines = turns.map((t) => {
      const time = new Date(t.timestamp).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      const srcName = t.sourceLangCode === langA.code ? langA.name : langB.name;
      const tgtName = t.targetLangCode === langA.code ? langA.name : langB.name;
      return `[${time}] ${srcName}: ${t.sourceText}\n[${time}] ${tgtName} (Translated): ${t.translatedText}`;
    });

    const locText = activeSessionLocation
      ? `\nLocation: ${activeSessionLocation.formattedAddress}`
      : "";
    const header = `Wayfare Conversation Transcript — ${langA.name} <-> ${langB.name}\nDate: ${new Date().toLocaleDateString()}${locText}\n\n`;
    const blob = new Blob([header + lines.join("\n\n")], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wayfare-${langA.code}-${langB.code}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [activeSessionLocation, langA, langB, turns]);

  const modalOpen =
    phrasebookOpen || firstContactOpen || situationsOpen || footerDrawerOpen;

  // Desktop shortcuts: 1 = Side A, 2 = Side B, F = First Contact, E = Emergency, H = History Log Book, Space/Escape = Stop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "1" && !modalOpen && activePage === "interpreter") {
        e.preventDefault();
        void startSide("A");
      } else if (e.key === "2" && !modalOpen && activePage === "interpreter") {
        e.preventDefault();
        void startSide("B");
      } else if (e.key.toLowerCase() === "f" && !modalOpen) {
        e.preventDefault();
        setFirstContactOpen(true);
      } else if (e.key.toLowerCase() === "e" && !modalOpen) {
        e.preventDefault();
        setPhrasebookOpen(true);
      } else if (e.key.toLowerCase() === "h" && !modalOpen) {
        e.preventDefault();
        handleNavigate("history");
      } else if ((e.key === " " || e.key === "Escape") && activeSide && !modalOpen) {
        e.preventDefault();
        stopSession();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activePage, activeSide, handleNavigate, modalOpen, startSide, stopSession]);

  return (
    <MotionConfig reducedMotion="user">
      <div
        data-skin={activeSkin.id}
        data-skin-dark={activeSkin.isDark ? "true" : "false"}
        style={skinCssVars}
        className="h-dvh flex flex-col skin-shell overflow-hidden relative"
      >
        {/* Wallpaper Background Layer for Photo / Uploaded Skins */}
        {activeSkin.backgroundImage && !bgImageFailed && (
          <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
            <img
              src={activeSkin.backgroundImage}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBgImageFailed(true)}
              className="w-full h-full object-cover"
            />
            {activeSkin.scrimGradient && (
              <div
                className="absolute inset-0"
                style={{ background: activeSkin.scrimGradient }}
              />
            )}
          </div>
        )}
        {/* Google Maps Demo Quota Warning Banner (Top-level so it persists across views) */}
        {gmpQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{" "}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{" "}
              for instructions to update your account.
            </span>
          </div>
        )}

        {/* Plump Logo-Matched Header with Burger Menu */}
        <header className="shrink-0 skin-header backdrop-blur-md border-b-2 shadow-[0_6px_22px_-12px_rgba(24,34,29,0.14)] relative z-30">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-5">
            {/* Zone 1: Sculpted Logo Lockup */}
            <motion.button
              type="button"
              onClick={() => handleNavigate("interpreter")}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
              transition={bouncySpring}
              className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
            >
              {!headerLogoFailed && (
                <motion.div
                  whileHover={{ rotate: -4, scale: 1.08 }}
                  transition={bouncySpring}
                  className="p-1 rounded-2xl bg-gradient-to-b from-[#DCEEE0] to-[#C8E2CD] border-2 border-[#B4D5BA] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] shrink-0"
                >
                  <img
                    src="/assets/aistudio/image_d1902e07.png"
                    alt="Wayfare logo"
                    referrerPolicy="no-referrer"
                    onError={() => setHeaderLogoFailed(true)}
                    className="h-9 w-7 rounded-xl object-cover bg-[#D8ECDC]"
                  />
                </motion.div>
              )}
              <div className="leading-tight">
                <span className="text-xl font-bold tracking-tight text-[#18221D] font-display whitespace-nowrap block">
                  Wayfare
                </span>
                <span className="hidden sm:block text-[11px] font-medium text-[#5A6E63]">
                  {activePage === "interpreter"
                    ? "Live Voice Interpreter"
                    : activePage === "history"
                      ? "History Log Book & Maps"
                      : "Setup & Audio Check"}
                </span>
              </div>
            </motion.button>

            {/* Zone 2: Primary Section Switcher on Desktop */}
            <nav
              aria-label="Primary sections"
              className="hidden md:flex items-center gap-1.5 p-1.5 skin-nav-tray border-2 rounded-[22px] shadow-[inset_0_2px_4px_rgba(24,34,29,0.06)]"
            >
              <motion.button
                type="button"
                whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                transition={bouncySpring}
                onClick={() => handleNavigate("interpreter")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activePage === "interpreter"
                    ? "bg-white text-[#1E5AB6] shadow-[0_4px_12px_-4px_rgba(24,34,29,0.18)]"
                    : "text-[#4B5E53] hover:text-[#18221D]"
                }`}
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Interpreter</span>
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                transition={bouncySpring}
                onClick={() => handleNavigate("history")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activePage === "history"
                    ? "bg-white text-[#167A6E] shadow-[0_4px_12px_-4px_rgba(24,34,29,0.18)]"
                    : "text-[#4B5E53] hover:text-[#18221D]"
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>History & Maps</span>
                {conversationLogs.length > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#DCEEE0] text-[#18221D]">
                    {conversationLogs.length}
                  </span>
                )}
              </motion.button>

              <motion.button
                type="button"
                whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                transition={bouncySpring}
                onClick={() => handleNavigate("setup")}
                className={`min-h-[38px] px-4 py-1.5 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 transition-all whitespace-nowrap ${
                  activePage === "setup"
                    ? "bg-white text-[#18221D] shadow-[0_4px_12px_-4px_rgba(24,34,29,0.18)]"
                    : "text-[#4B5E53] hover:text-[#18221D]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Setup</span>
              </motion.button>
            </nav>

            {/* Zone 3: Quick Emergency CTA + All-Sections Burger Menu */}
            <div className="flex items-center gap-2 shrink-0" ref={burgerContainerRef}>
              <motion.button
                type="button"
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scaleX: 1.08, scaleY: 0.89 }}
                transition={bouncySpring}
                onClick={() => setPhrasebookOpen(true)}
                className="px-3.5 py-2 min-h-[42px] text-xs font-semibold text-white bg-[#C43767] hover:bg-[#A62B55] rounded-2xl border-2 border-[#A62B55]/40 shadow-[inset_0_2px_0_rgba(255,255,255,0.28),0_6px_16px_-6px_rgba(196,55,103,0.45)] hover:shadow-[0_0_22px_-3px_rgba(196,55,103,0.55)] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[#C43767] focus-visible:ring-offset-1"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Emergency Phrases</span>
                <span className="sm:hidden">SOS</span>
              </motion.button>

              <div className="relative">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05, y: -1 }}
                  whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={() => setBurgerMenuOpen((prev) => !prev)}
                  aria-label="Open all sections menu"
                  aria-expanded={burgerMenuOpen}
                  aria-haspopup="menu"
                  className={`min-h-[44px] px-3.5 py-2 rounded-2xl border-2 inline-flex items-center gap-2 text-xs font-semibold transition-all ${
                    burgerMenuOpen
                      ? "bg-[#18221D] text-white border-[#18221D] shadow-md"
                      : "chabby-field text-[#18221D] hover:bg-[#EEF5EF]"
                  }`}
                >
                  {burgerMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
                  <span className="hidden sm:inline">Menu</span>
                </motion.button>

                <AnimatePresence>
                  {burgerMenuOpen && (
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, scale: 0.94, y: -8 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -6 }}
                      transition={bouncySpring}
                      className="absolute right-0 top-full mt-2.5 w-80 max-w-[calc(100vw-1.5rem)] z-50 chabby-card p-3.5 space-y-3"
                    >
                      {/* Section Navigation */}
                      <div className="space-y-1">
                        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6E63]">
                          App Sections
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavigate("interpreter")}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-colors ${
                            activePage === "interpreter"
                              ? "bg-[#EDF4FC] text-[#1E5AB6] border-2 border-[#BBD4F2]"
                              : "hover:bg-[#F3F8F4] text-[#18221D]"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Mic className="w-4 h-4 text-[#1E5AB6]" />
                            <span>Live Interpreter</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Two-way</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavigate("history")}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-colors ${
                            activePage === "history"
                              ? "bg-[#EBF7F5] text-[#167A6E] border-2 border-[#B9E2DC]"
                              : "hover:bg-[#F3F8F4] text-[#18221D]"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <History className="w-4 h-4 text-[#167A6E]" />
                            <span>History Log Book & Maps</span>
                          </span>
                          <span className="px-2 py-0.5 text-[11px] rounded-full bg-[#E4F0E6] text-[#18221D]">
                            {conversationLogs.length}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => handleNavigate("setup")}
                          className={`w-full min-h-[44px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-semibold transition-colors ${
                            activePage === "setup"
                              ? "bg-[#F3F8F4] text-[#18221D] border-2 border-[#C2DAC5]"
                              : "hover:bg-[#F3F8F4] text-[#18221D]"
                          }`}
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <SlidersHorizontal className="w-4 h-4 text-[#18221D]" />
                            <span>Setup & Audio Check</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Prefs</span>
                        </button>
                      </div>

                      <div className="border-t-2 border-[#E6F1E8] pt-2.5 space-y-1">
                        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6E63]">
                          Travel Tools & Features
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBurgerMenuOpen(false);
                            setFirstContactOpen(true);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Handshake className="w-4 h-4 text-[#167A6E]" />
                            <span>First Contact Intro Card</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Key F</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBurgerMenuOpen(false);
                            setPhrasebookOpen(true);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#FDF2F6] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <AlertTriangle className="w-4 h-4 text-[#C43767]" />
                            <span>Offline Emergency Phrases</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Key E</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBurgerMenuOpen(false);
                            setSelectedSituationId("restaurant");
                            setSituationsOpen(true);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Sparkles className="w-4 h-4 text-[#167A6E]" />
                            <span>Situations &amp; Context Phrases</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Packs</span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setActivePage("interpreter");
                            setGlossaryOpen((prev) => !prev);
                            setBurgerMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <BookOpen className="w-4 h-4 text-[#1E5AB6]" />
                            <span>Travel Context Glossary</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">
                            {glossaryOpen ? "Open" : "Show"}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBurgerMenuOpen(false);
                            void handlePinCurrentGps();
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Compass className="w-4 h-4 text-[#C43767]" />
                            <span>Tag Current GPS Location</span>
                          </span>
                          <span className="text-[11px] text-[#167A6E] max-w-[90px] truncate">
                            {activeSessionLocation ? activeSessionLocation.shortLabel : "Pin"}
                          </span>
                        </button>
                      </div>

                      <div className="border-t-2 border-[#E6F1E8] pt-2.5 space-y-1">
                        <div className="px-2 text-[11px] font-bold uppercase tracking-wider text-[#5A6E63]">
                          Session & Effects
                        </div>

                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOrbitingLettersEnabled((prev) => !prev);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Sparkles className="w-4 h-4 text-[#D97706]" />
                            <span>Orbiting Letters Around Fields</span>
                          </span>
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${
                              orbitingLettersEnabled
                                ? "bg-[#167A6E] text-white"
                                : "bg-[#E5EFE7] text-[#5A6E63]"
                            }`}
                          >
                            {orbitingLettersEnabled ? "On" : "Off"}
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          disabled={turns.length === 0}
                          onClick={() => {
                            handleStartNewLoggedSession();
                            setBurgerMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] disabled:opacity-40 text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <PlusCircle className="w-4 h-4 text-[#167A6E]" />
                            <span>Save &amp; Start New Chat</span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          disabled={turns.length === 0}
                          onClick={() => {
                            handleExportTranscript();
                            setBurgerMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-[#F3F8F4] disabled:opacity-40 text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Download className="w-4 h-4 text-[#4B5E53]" />
                            <span>Export Transcript (.txt)</span>
                          </span>
                        </button>

                        <button
                          type="button"
                          role="menuitem"
                          disabled={turns.length === 0 && !liveDraft}
                          onClick={() => {
                            clearHistory();
                            setBurgerMenuOpen(false);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-medium hover:bg-red-50 disabled:opacity-40 text-[#C43767]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Trash2 className="w-4 h-4" />
                            <span>Clear Active Captions</span>
                          </span>
                        </button>
                      </div>

                      <div className="border-t-2 border-[#E6F1E8] pt-2">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setBurgerMenuOpen(false);
                            setFooterDrawerOpen(true);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-2xl flex items-center justify-between text-left text-sm font-semibold hover:bg-[#F3F8F4] text-[#18221D]"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <img
                              src="/assets/aistudio/the_roi_architet_logo_c6bd7a4d.png"
                              alt=""
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded-full object-cover border border-[#E4B94B]"
                            />
                            <span>The ROI Architect™ · Credits</span>
                          </span>
                          <span className="text-[11px] text-[#5A6E63]">Bio</span>
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </header>

        {/* Main Workspace: Interpreter, History Log Book & Maps, or Setup */}
        <div className="relative z-10 flex-1 min-h-0 flex flex-col">
        {activePage === "setup" ? (
          <SetupPage
            langA={langA}
            langB={langB}
            viewMode={viewMode}
            voiceName={voiceName}
            voices={voices}
            outputMuted={outputMuted}
            selectedPresetId={selectedPresetId}
            customGlossary={customGlossary}
            orbitingLettersEnabled={orbitingLettersEnabled}
            chubbyLetterStyle={chubbyLetterStyle}
            skinId={skinId}
            customSkinImage={customSkinImage}
            customSkinContrast={customSkinContrast}
            autoTagLocation={autoTagLocation}
            onSelectLangA={handleSelectLangA}
            onSelectLangB={handleSelectLangB}
            onSwapLanguages={handleSwapLanguages}
            onChangeViewMode={setViewMode}
            onChangeVoiceName={setVoiceName}
            onToggleOutputMuted={setOutputMuted}
            onChangePresetId={setSelectedPresetId}
            onChangeCustomGlossary={setCustomGlossary}
            onToggleOrbitingLetters={setOrbitingLettersEnabled}
            onChangeChubbyLetterStyle={setChubbyLetterStyle}
            onChangeSkinId={setSkinId}
            onUploadCustomSkinImage={handleUploadCustomSkinImage}
            onClearCustomSkinImage={handleClearCustomSkinImage}
            onChangeCustomSkinContrast={setCustomSkinContrast}
            onToggleAutoTagLocation={setAutoTagLocation}
            onLaunchInterpreter={() => handleNavigate("interpreter")}
            onOpenEmergencyPhrasebook={() => setPhrasebookOpen(true)}
            onOpenHistoryLogBook={() => handleNavigate("history")}
            customSituations={customSituations}
            generatingCustomSituation={generatingCustomSituation}
            onOpenSituations={(sitId) => {
              setSelectedSituationId(sitId);
              setSituationsOpen(true);
            }}
            onGenerateCustomSituation={handleGenerateCustomSituation}
          />
        ) : activePage === "history" ? (
          <HistoryLogBook
            entries={conversationLogs}
            activeEntryId={activeLogId}
            orbitingLettersEnabled={orbitingLettersEnabled}
            chubbyLetterStyle={chubbyLetterStyle}
            onUpdateLocation={handleUpdateLogLocation}
            onUpdateNote={handleUpdateLogNote}
            onDeleteEntry={handleDeleteLogEntry}
            onClearAllEntries={handleClearAllLogs}
            onLoadLanguagePair={handleLoadLanguagePair}
            onLogCurrentNow={handleLogCurrentNow}
            canLogCurrent={turns.length > 0}
          />
        ) : (
          <main className="flex-1 min-h-0 max-w-7xl w-full mx-auto px-5 sm:px-8 py-5 flex flex-col gap-4">
            {/* Workspace Toolbar: Language Pair + View Mode + Voice Selector */}
            <section
              aria-label="Interpreter configuration"
              className="shrink-0 flex flex-col lg:flex-row lg:items-center gap-3.5"
            >
              {/* Two-way language selector */}
              <div className="flex-1 flex items-center gap-4 min-w-0">
                <LanguagePicker
                  label="Traveler (Side A)"
                  selected={langA}
                  languages={TRAVEL_LANGUAGES}
                  disabledCode={langB.code}
                  accent="cobalt"
                  orbitingLettersEnabled={orbitingLettersEnabled}
                  chubbyLetterStyle={chubbyLetterStyle}
                  onSelect={handleSelectLangA}
                />

                <motion.button
                  type="button"
                  onClick={handleSwapLanguages}
                  whileHover={{ scale: 1.1, rotate: 180 }}
                  whileTap={{ scaleX: 1.14, scaleY: 0.86 }}
                  transition={bouncySpring}
                  title="Swap languages"
                  aria-label="Swap languages"
                  className="min-h-[52px] min-w-[52px] flex items-center justify-center chabby-field text-[#18221D] hover:bg-[#F5FAF6] hover:shadow-[0_0_16px_-4px_rgba(30,90,182,0.28)] shrink-0 focus-visible:ring-2 focus-visible:ring-[#1E5AB6]"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </motion.button>

                <LanguagePicker
                  label="Partner (Side B)"
                  selected={langB}
                  languages={TRAVEL_LANGUAGES}
                  disabledCode={langA.code}
                  accent="teal"
                  orbitingLettersEnabled={orbitingLettersEnabled}
                  chubbyLetterStyle={chubbyLetterStyle}
                  onSelect={handleSelectLangB}
                />
              </div>

              {/* Segmented View Toggle + Voice Output Selector */}
              <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                <div
                  role="group"
                  aria-label="Caption layout mode"
                  className="flex items-center gap-1 p-1.5 bg-[#DCEADEE0] border-2 border-[#C5DEC9] rounded-[20px] shadow-[inset_0_2px_4px_rgba(24,34,29,0.06)]"
                >
                  <motion.button
                    type="button"
                    whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                    transition={bouncySpring}
                    onClick={() => setViewMode("side-by-side")}
                    className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-2xl transition-colors whitespace-nowrap shrink-0 ${
                      viewMode === "side-by-side"
                        ? "bg-white text-[#18221D] shadow-sm"
                        : "text-[#4B5E53] hover:text-[#18221D]"
                    }`}
                  >
                    Side-by-Side
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                    transition={bouncySpring}
                    onClick={() => setViewMode("face-to-face")}
                    className={`px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-2xl transition-colors whitespace-nowrap shrink-0 ${
                      viewMode === "face-to-face"
                        ? "bg-white text-[#18221D] shadow-sm"
                        : "text-[#4B5E53] hover:text-[#18221D]"
                    }`}
                  >
                    Face-to-Face
                  </motion.button>
                </div>

                <div className="relative">
                  <label htmlFor="voice-select" className="sr-only">
                    Translated audio voice
                  </label>
                  <select
                    id="voice-select"
                    value={voiceName}
                    onChange={(e) => {
                      if (activeSide) stopSession();
                      setVoiceName(e.target.value);
                    }}
                    className="min-h-[48px] pl-3.5 pr-8 py-2 text-xs font-semibold chabby-field text-[#18221D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5AB6]"
                  >
                    <option value="auto">Voice: Mirror Speaker</option>
                    {voices.map((v) => (
                      <option key={v.id} value={v.id}>
                        Voice: {v.displayName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </section>

            {/* Optional Collapsible Travel Context Glossary */}
            {glossaryOpen && (
              <OrbitingLettersFrame
                enabled={orbitingLettersEnabled}
                letterStyle={chubbyLetterStyle}
                variant="travel"
                density="compact"
                duration={18}
              >
                <motion.section
                  initial={{ opacity: 0, scale: 0.97, y: -6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={bouncySpring}
                  aria-label="Travel context glossary"
                  className="shrink-0 chabby-card p-4 flex flex-col md:flex-row md:items-center gap-3"
                >
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {TRAVEL_CONTEXT_PRESETS.map((preset) => (
                      <motion.button
                        key={preset.id}
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scaleX: 1.07, scaleY: 0.91 }}
                        transition={bouncySpring}
                        onClick={() => setSelectedPresetId(preset.id)}
                        className={`px-3 py-1.5 min-h-[36px] text-xs font-semibold rounded-xl border-2 transition-colors whitespace-nowrap ${
                          selectedPresetId === preset.id
                            ? "bg-[#18221D] text-white border-[#18221D]"
                            : "bg-[#F3F8F4] text-[#4B5E53] border-[#D4E4D6] hover:border-[#A9C9AF]"
                        }`}
                      >
                        {preset.label}
                      </motion.button>
                    ))}
                  </div>
                  <input
                    type="text"
                    value={customGlossary}
                    onChange={(e) => setCustomGlossary(e.target.value)}
                    placeholder="Optional custom terms (e.g., Shinkansen, celiac, platform 4)..."
                    className="flex-1 min-w-0 px-3.5 py-2 text-sm bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                  />
                </motion.section>
              </OrbitingLettersFrame>
            )}

            {/* Explicit Error Banner (never silent) */}
            {errorMessage && (
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={bouncySpring}
                role="alert"
                className="shrink-0 flex items-center justify-between gap-3 px-4 py-3 bg-red-50 border-2 border-red-200 text-red-900 rounded-2xl text-sm"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                  <span className="truncate sm:whitespace-normal">{errorMessage}</span>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.88 }}
                  onClick={dismissError}
                  aria-label="Dismiss error"
                  className="p-1.5 rounded-xl hover:bg-red-100 text-red-700 shrink-0"
                >
                  <X className="w-4 h-4" />
                </motion.button>
              </motion.div>
            )}

            {/* Primary Live Captions Stage */}
            <CaptionFeed
              langA={langA}
              langB={langB}
              turns={turns}
              liveDraft={liveDraft}
              activeSide={activeSide}
              connectionState={connectionState}
              viewMode={viewMode}
              inputLevel={inputLevel}
              outputLevel={outputLevel}
              replayingTurnId={replayingTurnId}
              orbitingLettersEnabled={orbitingLettersEnabled}
              chubbyLetterStyle={chubbyLetterStyle}
              onReplayTurn={(t) => void replayTurnAudio(t)}
              onStartSide={(side) => void startSide(side)}
              onOpenPhrasebook={() => setPhrasebookOpen(true)}
              onOpenFirstContact={() => setFirstContactOpen(true)}
            />

            {/* Plump Chabby Two-Way Microphone Dock */}
            <section
              aria-label="Live microphone controls"
              className="shrink-0 chabby-dock p-3 sm:p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-stretch gap-2.5 sm:gap-3">
                {/* Speak Language A (Plump Bevel + Squash + Glow + Zoom) */}
                <motion.button
                  type="button"
                  onClick={() => void startSide("A")}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scaleX: 1.05, scaleY: 0.91 }}
                  animate={
                    activeSide === "A"
                      ? {
                          boxShadow: [
                            "0 0 18px -2px rgba(30, 90, 182, 0.45)",
                            "0 0 32px 2px rgba(30, 90, 182, 0.72)",
                            "0 0 18px -2px rgba(30, 90, 182, 0.45)",
                          ],
                        }
                      : { boxShadow: "0 0 0 0 rgba(30, 90, 182, 0)" }
                  }
                  transition={
                    activeSide === "A"
                      ? {
                          boxShadow: { repeat: Infinity, duration: 1.6, ease: "easeInOut" },
                          default: bouncySpring,
                        }
                      : bouncySpring
                  }
                  className={`flex-1 min-h-[60px] px-4 py-2.5 rounded-[24px] border-2 flex items-center justify-between gap-3 transition-colors focus-visible:ring-2 focus-visible:ring-[#1E5AB6] focus-visible:ring-offset-1 ${
                    activeSide === "A"
                      ? "bg-[#1E5AB6] text-white border-[#174896] shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]"
                      : "bg-[#F3F8F4] hover:bg-[#E7F1E9] hover:shadow-[0_0_20px_-6px_rgba(30,90,182,0.35)] text-[#18221D] border-[#CFE3D2] shadow-[inset_0_2px_0_rgba(255,255,255,0.85)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        activeSide === "A"
                          ? "bg-[#174896] text-white"
                          : "bg-white text-[#1E5AB6] border-2 border-[#D4E4D6]"
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                    </span>
                    <div className="text-left min-w-0">
                      <div className="text-sm font-bold truncate">
                        {activeSide === "A"
                          ? connectionState === "connecting"
                            ? `Connecting ${langA.name}...`
                            : `Listening in ${langA.name}`
                          : `Speak ${langA.name}`}
                      </div>
                      <div
                        className={`text-xs truncate ${
                          activeSide === "A" ? "text-blue-100" : "text-[#5A6E63]"
                        }`}
                      >
                        {activeSide === "A"
                          ? `Translating to ${langB.name} · Tap to stop`
                          : `To ${langB.name}`}
                      </div>
                    </div>
                  </div>
                  <AudioBars
                    level={activeSide === "A" ? inputLevel : 0}
                    active={activeSide === "A" && connectionState === "listening"}
                    tone="cobalt"
                  />
                </motion.button>

                {/* Center Audio Output / Stop Controls */}
                <div className="flex items-center gap-2 shrink-0">
                  {activeSide && (
                    <motion.button
                      type="button"
                      initial={{ opacity: 0, scale: 0.7 }}
                      animate={{ opacity: 1, scale: 1 }}
                      whileHover={{ scale: 1.07 }}
                      whileTap={{ scaleX: 1.1, scaleY: 0.86 }}
                      transition={bouncySpring}
                      onClick={stopSession}
                      title="Stop microphone"
                      aria-label="Stop microphone"
                      className="min-h-[60px] min-w-[54px] px-3 rounded-[22px] bg-[#18221D] hover:bg-[#2A3931] text-white flex items-center justify-center shadow-sm"
                    >
                      <Square className="w-4 h-4 fill-current" />
                    </motion.button>
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.05, y: -1 }}
                    whileTap={{ scaleX: 1.08, scaleY: 0.88 }}
                    transition={bouncySpring}
                    onClick={() => setOutputMuted((prev) => !prev)}
                    title={outputMuted ? "Unmute translated audio" : "Mute translated audio"}
                    aria-label={outputMuted ? "Unmute translated audio" : "Mute translated audio"}
                    aria-pressed={outputMuted}
                    className={`min-h-[60px] min-w-[54px] px-3 rounded-[22px] border-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                      outputMuted
                        ? "bg-amber-50 border-amber-200 text-amber-900"
                        : "bg-white border-[#CBE0CE] hover:bg-[#F3F8F4] text-[#4B5E53]"
                    }`}
                  >
                    {outputMuted ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                    <span className="text-[10px] font-semibold leading-none">
                      {outputMuted ? "Muted" : "Audio"}
                    </span>
                  </motion.button>
                </div>

                {/* Speak Language B (Plump Bevel + Squash + Glow + Zoom) */}
                <motion.button
                  type="button"
                  onClick={() => void startSide("B")}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scaleX: 1.05, scaleY: 0.91 }}
                  animate={
                    activeSide === "B"
                      ? {
                          boxShadow: [
                            "0 0 18px -2px rgba(22, 122, 110, 0.45)",
                            "0 0 32px 2px rgba(22, 122, 110, 0.72)",
                            "0 0 18px -2px rgba(22, 122, 110, 0.45)",
                          ],
                        }
                      : { boxShadow: "0 0 0 0 rgba(22, 122, 110, 0)" }
                  }
                  transition={
                    activeSide === "B"
                      ? {
                          boxShadow: { repeat: Infinity, duration: 1.6, ease: "easeInOut" },
                          default: bouncySpring,
                        }
                      : bouncySpring
                  }
                  className={`flex-1 min-h-[60px] px-4 py-2.5 rounded-[24px] border-2 flex items-center justify-between gap-3 transition-colors focus-visible:ring-2 focus-visible:ring-[#167A6E] focus-visible:ring-offset-1 ${
                    activeSide === "B"
                      ? "bg-[#167A6E] text-white border-[#126258] shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]"
                      : "bg-[#F3F8F4] hover:bg-[#E7F1E9] hover:shadow-[0_0_20px_-6px_rgba(22,122,110,0.35)] text-[#18221D] border-[#CFE3D2] shadow-[inset_0_2px_0_rgba(255,255,255,0.85)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        activeSide === "B"
                          ? "bg-[#126258] text-white"
                          : "bg-white text-[#167A6E] border-2 border-[#D4E4D6]"
                      }`}
                    >
                      <Mic className="w-4 h-4" />
                    </span>
                    <div className="text-left min-w-0">
                      <div className="text-sm font-bold truncate">
                        {activeSide === "B"
                          ? connectionState === "connecting"
                            ? `Connecting ${langB.name}...`
                            : `Listening in ${langB.name}`
                          : `Speak ${langB.name}`}
                      </div>
                      <div
                        className={`text-xs truncate ${
                          activeSide === "B" ? "text-teal-100" : "text-[#5A6E63]"
                        }`}
                      >
                        {activeSide === "B"
                          ? `Translating to ${langA.name} · Tap to stop`
                          : `To ${langA.name}`}
                      </div>
                    </div>
                  </div>
                  <AudioBars
                    level={activeSide === "B" ? inputLevel : 0}
                    active={activeSide === "B" && connectionState === "listening"}
                    tone="teal"
                  />
                </motion.button>
              </div>

              {/* Compact Log Book + GPS Location Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#5A6E63]">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePinCurrentGps()}
                    disabled={pinningGps}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#F3F8F4] hover:bg-[#E4F0E6] border border-[#CBE0CE] text-[#18221D] font-semibold transition-colors"
                  >
                    {pinningGps ? (
                      <Loader2 className="w-3 h-3 animate-spin text-[#1E5AB6]" />
                    ) : activeSessionLocation ? (
                      <MapPin className="w-3 h-3 text-[#C43767]" />
                    ) : (
                      <Crosshair className="w-3 h-3 text-[#1E5AB6]" />
                    )}
                    <span>
                      {pinningGps
                        ? "Locating GPS..."
                        : activeSessionLocation
                          ? activeSessionLocation.shortLabel
                          : "Pin GPS Place"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSituationId("restaurant");
                      setSituationsOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EEF3FC] hover:bg-[#DFEAFA] border border-[#C6D8F4] text-[#1E5AB6] font-semibold transition-colors"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Situations</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleNavigate("history")}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#EEF7F5] hover:bg-[#DCEFE9] border border-[#BFE2DB] text-[#167A6E] font-semibold transition-colors"
                  >
                    <History className="w-3 h-3" />
                    <span>Log Book ({conversationLogs.length})</span>
                  </button>

                  {turns.length > 0 && (
                    <button
                      type="button"
                      onClick={handleStartNewLoggedSession}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white hover:bg-[#F3F8F4] border border-[#CBE0CE] text-[#18221D] font-semibold transition-colors"
                    >
                      <PlusCircle className="w-3 h-3 text-[#1E5AB6]" />
                      <span>New Chat</span>
                    </button>
                  )}

                  {gpsStatusNote && !activeSessionLocation && (
                    <span className="text-amber-800 font-medium">{gpsStatusNote}</span>
                  )}
                </div>

                <span className="hidden lg:inline">
                  {turns.length === 0
                    ? `Shortcuts: 1 (${langA.name}) · 2 (${langB.name}) · F (Intro) · H (History)`
                    : `${turns.length} ${turns.length === 1 ? "exchange" : "exchanges"} auto-saved to Log Book`}
                </span>
              </div>
            </section>
          </main>
        )}
        </div>

        {/* Quick-Access Offline Emergency Phrasebook Modal */}
        <EmergencyPhrasebook
          open={phrasebookOpen}
          langA={langA}
          langB={langB}
          voiceName={voiceName}
          onClose={() => setPhrasebookOpen(false)}
        />

        {/* First Contact Introduction Card Modal */}
        <FirstContactModal
          open={firstContactOpen}
          langA={langA}
          langB={langB}
          voiceName={voiceName}
          onClose={() => setFirstContactOpen(false)}
          onStartConversation={() => void startSide("B")}
        />

        {/* Contextual Travel Situations Modal */}
        <SituationsModal
          open={situationsOpen}
          initialSituationId={selectedSituationId}
          langA={langA}
          langB={langB}
          voiceName={voiceName}
          customSituations={customSituations}
          generatingCustom={generatingCustomSituation}
          onGenerateCustomSituation={handleGenerateCustomSituation}
          onDeleteCustomSituation={handleDeleteCustomSituation}
          onClose={() => setSituationsOpen(false)}
          onApplyGlossaryPreset={(presetId, customTerms) => {
            setSelectedPresetId(presetId);
            if (customTerms) {
              setCustomGlossary(customTerms);
            }
            setActivePage("interpreter");
            setGlossaryOpen(true);
          }}
        />

        {/* Persistent Footer Credit Bar & Slide-Up Drawer */}
        <FooterDrawer
          open={footerDrawerOpen}
          onToggle={() => setFooterDrawerOpen((prev) => !prev)}
          onClose={() => setFooterDrawerOpen(false)}
        />
      </div>
    </MotionConfig>
  );
}
