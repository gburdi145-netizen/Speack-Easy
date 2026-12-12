import {
  AlertTriangle,
  Check,
  Copy,
  Maximize2,
  Minimize2,
  RefreshCw,
  Search,
  Volume2,
  WifiOff,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 460,
  damping: 20,
  mass: 0.75,
};
import type { LanguageOption } from "../data/languages";
import {
  EMERGENCY_CATEGORIES,
  getOfflineBaselinePhrasebook,
  loadCachedPhrasebook,
  saveCachedPhrasebook,
  type EmergencyCategory,
  type EmergencyPhrase,
  type PhrasebookBundle,
} from "../data/offlinePhrases";

import { playTtsSpeech, stopAllTtsPlayback } from "../lib/ttsPlayback";

interface EmergencyPhrasebookProps {
  open: boolean;
  langA: LanguageOption;
  langB: LanguageOption;
  voiceName?: string;
  onClose: () => void;
}

export function EmergencyPhrasebook({
  open,
  langA,
  langB,
  voiceName,
  onClose,
}: EmergencyPhrasebookProps) {
  const [bundle, setBundle] = useState<PhrasebookBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<EmergencyCategory | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [expandedPhrase, setExpandedPhrase] = useState<EmergencyPhrase | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);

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

  const generateForPair = useCallback(
    async (src: LanguageOption, tgt: LanguageOption) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/phrasebook", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceLang: { code: src.code, name: src.name },
            targetLang: { code: tgt.code, name: tgt.name },
          }),
        });
        const data = (await res.json()) as PhrasebookBundle & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Unable to generate emergency phrasebook.");
        }
        saveCachedPhrasebook(data);
        setBundle(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach phrasebook generator. Showing saved offline phrases if available."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const autoAttemptedPairsRef = useRef<Set<string>>(new Set());

  // Load cached phrasebook or baseline immediately, and auto-generate at most once per pair when online
  useEffect(() => {
    if (!open) return;

    setExpandedPhrase(null);
    setError(null);

    const cached = loadCachedPhrasebook(langA.code, langB.code);
    if (cached) {
      setBundle(cached);
      return;
    }

    const baseline = getOfflineBaselinePhrasebook(langA, langB);
    setBundle(baseline);

    const pairKey = `${langA.code}__${langB.code}`;
    if (navigator.onLine && !autoAttemptedPairsRef.current.has(pairKey)) {
      autoAttemptedPairsRef.current.add(pairKey);
      void generateForPair(langA, langB);
    }
  }, [open, langA, langB, generateForPair]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (expandedPhrase) {
          setExpandedPhrase(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, expandedPhrase, onClose]);

  const filteredPhrases = useMemo(() => {
    const list = bundle?.phrases ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((item) => {
      const catMatch = selectedCategory === "all" || item.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        item.sourcePhrase.toLowerCase().includes(q) ||
        item.targetPhrase.toLowerCase().includes(q) ||
        item.pronunciation.toLowerCase().includes(q) ||
        item.contextNote.toLowerCase().includes(q)
      );
    });
  }, [bundle, selectedCategory, searchQuery]);

  useEffect(() => {
    if (!open) {
      stopAllTtsPlayback();
      setSpeakingId(null);
    }
  }, [open]);

  const handleSpeakOffline = (phrase: EmergencyPhrase) => {
    setSpeakingId(phrase.id);
    void playTtsSpeech({
      text: phrase.targetPhrase,
      langCode: langB.code,
      voiceName,
    }).finally(() => {
      setSpeakingId((cur) => (cur === phrase.id ? null : cur));
    });
  };

  const handleCopy = async (phrase: EmergencyPhrase) => {
    try {
      await navigator.clipboard.writeText(`${phrase.targetPhrase}\n(${phrase.sourcePhrase})`);
      setCopiedId(phrase.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === phrase.id ? null : cur)), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Offline Emergency Phrasebook"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#18221D]/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={bouncySpring}
        className="chabby-card w-full max-w-4xl h-[92dvh] sm:h-[85vh] rounded-t-[32px] sm:rounded-[32px] flex flex-col overflow-hidden"
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 bg-white border-b-2 border-[#D4E4D6] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 text-[#C43767] shrink-0" />
              <h2 className="text-lg font-bold text-[#18221D] font-display truncate">
                Emergency Phrasebook
              </h2>
            </div>
            <p className="text-xs text-[#4B5E53] mt-0.5 truncate">
              {langA.name} to {langB.name}
              <span aria-hidden="true" className="mx-1.5">·</span>
              <span>
                {bundle?.source === "gemini"
                  ? "Saved offline on this device"
                  : bundle?.source === "offline-baseline"
                    ? "Offline emergency baseline"
                    : "Not cached yet"}
              </span>
              {!isOnline && (
                <>
                  <span aria-hidden="true" className="mx-1.5">·</span>
                  <span className="inline-flex items-center gap-1 text-[#C43767] font-medium">
                    <WifiOff className="w-3 h-3" />
                    Offline mode
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={loading || !isOnline}
              onClick={() => void generateForPair(langA, langB)}
              className="min-h-[40px] px-3.5 py-2 text-xs font-medium bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-45 disabled:cursor-not-allowed text-white rounded-xl transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>{loading ? "Generating..." : bundle?.source === "gemini" ? "Refresh Pack" : "Generate Full Pack"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close emergency phrasebook"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-[#D4E4D6] bg-white hover:bg-[#EEF5EF] text-[#18221D] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Full-Screen Flash Card View for Showing to Responders/Locals */}
        {expandedPhrase ? (
          <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 bg-white overflow-y-auto">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs font-medium text-[#C43767]">
                {expandedPhrase.category.charAt(0).toUpperCase() + expandedPhrase.category.slice(1)}
                <span aria-hidden="true" className="mx-1.5">·</span>
                {langB.name}
              </span>
              <button
                type="button"
                onClick={() => setExpandedPhrase(null)}
                className="min-h-[40px] px-3.5 py-2 text-xs font-medium text-[#18221D] bg-[#EEF5EF] hover:bg-[#DFECE1] rounded-xl inline-flex items-center gap-1.5 transition-colors"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Back to list</span>
              </button>
            </div>

            <div className="my-auto py-8 space-y-6">
              <p className="text-3xl sm:text-5xl font-bold text-[#18221D] leading-tight text-balance">
                {expandedPhrase.targetPhrase}
              </p>
              {expandedPhrase.pronunciation && (
                <p className="text-base sm:text-lg text-[#167A6E] font-medium">
                  Pronunciation: {expandedPhrase.pronunciation}
                </p>
              )}
              <div className="pt-4 border-t border-[#E3EFE5]">
                <p className="text-base sm:text-lg text-[#4B5E53]">
                  {expandedPhrase.sourcePhrase}
                </p>
                {expandedPhrase.contextNote && (
                  <p className="text-xs text-[#617569] mt-1.5">
                    {expandedPhrase.contextNote}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 pt-4 border-t border-[#E3EFE5]">
              <button
                type="button"
                onClick={() => handleSpeakOffline(expandedPhrase)}
                className="min-h-[48px] px-5 py-2.5 text-sm font-semibold bg-[#167A6E] hover:bg-[#126258] text-white rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                <Volume2 className="w-4 h-4" />
                <span>{speakingId === expandedPhrase.id ? "Speaking..." : "Speak Aloud Offline"}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopy(expandedPhrase)}
                className="min-h-[48px] px-4 py-2.5 text-sm font-medium bg-[#EEF5EF] hover:bg-[#DFECE1] text-[#18221D] rounded-xl inline-flex items-center gap-2 transition-colors"
              >
                {copiedId === expandedPhrase.id ? <Check className="w-4 h-4 text-[#167A6E]" /> : <Copy className="w-4 h-4" />}
                <span>{copiedId === expandedPhrase.id ? "Copied" : "Copy"}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Filter & Search Bar */}
            <div className="px-5 py-3 bg-[#F3F8F4] border-b border-[#D4E4D6] flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {EMERGENCY_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`min-h-[38px] px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      selectedCategory === cat.id
                        ? "bg-[#18221D] text-white"
                        : "bg-white text-[#4B5E53] border border-[#D4E4D6] hover:text-[#18221D]"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full md:w-64 shrink-0">
                <Search className="w-4 h-4 text-[#617569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search allergy, police, passport..."
                  className="w-full min-h-[38px] pl-9 pr-3 py-1.5 text-sm bg-white border border-[#D4E4D6] rounded-lg text-[#18221D] placeholder:text-[#74887C] focus:outline-none focus:border-[#1E5AB6]"
                />
              </div>
            </div>

            {error && (
              <div className="mx-5 mt-3 px-4 py-2.5 bg-red-50 border border-red-200 text-red-900 rounded-xl text-xs">
                {error}
              </div>
            )}

            {/* Phrase List */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loading && (!bundle || bundle.phrases.length === 0) ? (
                <div className="space-y-3">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-28 bg-white border border-[#D4E4D6] rounded-xl p-4 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredPhrases.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <p className="text-sm text-[#4B5E53]">
                    {bundle
                      ? "No phrases match your filter."
                      : `No cached emergency phrases for ${langA.name} to ${langB.name} yet.`}
                  </p>
                  {isOnline && !bundle && (
                    <button
                      type="button"
                      onClick={() => void generateForPair(langA, langB)}
                      className="min-h-[44px] px-5 py-2.5 text-sm font-medium bg-[#1E5AB6] text-white rounded-xl hover:bg-[#174896] transition-colors"
                    >
                      Generate Offline Pack Now
                    </button>
                  )}
                </div>
              ) : (
                filteredPhrases.map((phrase) => (
                  <motion.article
                    key={phrase.id}
                    whileHover={{ scale: 1.01, y: -2 }}
                    transition={bouncySpring}
                    className="bg-white border border-[#D4E4D6] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#A9C9AF] hover:shadow-[0_8px_24px_-12px_rgba(24,34,29,0.16)] transition-colors"
                  >
                    <div className="min-w-0 space-y-1.5 flex-1">
                      <div className="flex items-center gap-1.5 text-xs text-[#617569]">
                        <span
                          className={`font-semibold ${
                            phrase.urgency === "critical"
                              ? "text-[#C43767]"
                              : phrase.urgency === "high"
                                ? "text-[#1E5AB6]"
                                : "text-[#167A6E]"
                          }`}
                        >
                          {phrase.category.charAt(0).toUpperCase() + phrase.category.slice(1)}
                        </span>
                        {phrase.contextNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{phrase.contextNote}</span>
                          </>
                        )}
                      </div>

                      <p className="text-lg font-semibold text-[#18221D] leading-snug">
                        {phrase.targetPhrase}
                      </p>

                      {phrase.pronunciation && (
                        <p className="text-xs font-medium text-[#167A6E]">
                          {phrase.pronunciation}
                        </p>
                      )}

                      <p className="text-sm text-[#4B5E53]">
                        {phrase.sourcePhrase}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                        transition={bouncySpring}
                        onClick={() => handleSpeakOffline(phrase)}
                        title="Speak phrase offline"
                        className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-[#EEF5EF] hover:bg-[#DFECE1] text-[#18221D] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-[#167A6E]" />
                        <span>{speakingId === phrase.id ? "Speaking" : "Speak"}</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                        transition={bouncySpring}
                        onClick={() => setExpandedPhrase(phrase)}
                        title="Show large flashcard"
                        className="min-h-[40px] px-3 py-1.5 text-xs font-medium bg-[#EEF5EF] hover:bg-[#DFECE1] text-[#18221D] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>Show Large</span>
                      </motion.button>

                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                        transition={bouncySpring}
                        onClick={() => void handleCopy(phrase)}
                        aria-label="Copy phrase"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center border border-[#D4E4D6] hover:bg-[#EEF5EF] text-[#4B5E53] rounded-lg transition-colors"
                      >
                        {copiedId === phrase.id ? (
                          <Check className="w-3.5 h-3.5 text-[#167A6E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </motion.button>
                    </div>
                  </motion.article>
                ))
              )}
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
