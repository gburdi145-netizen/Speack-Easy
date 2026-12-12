import {
  Check,
  Compass,
  Copy,
  Maximize2,
  Minimize2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LanguageOption } from "../data/languages";
import {
  getSituationBaseline,
  loadCachedSituation,
  saveCachedSituation,
  SITUATION_PRESETS,
  type AnySituationId,
  type CustomSituationPack,
  type SituationId,
  type SituationPhraseItem,
  type TranslatedSituationBundle,
} from "../data/situations";
import { playTtsSpeech, stopAllTtsPlayback } from "../lib/ttsPlayback";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 460,
  damping: 20,
  mass: 0.75,
};

interface SituationsModalProps {
  open: boolean;
  initialSituationId?: AnySituationId;
  langA: LanguageOption;
  langB: LanguageOption;
  voiceName?: string;
  customSituations: CustomSituationPack[];
  generatingCustom: boolean;
  onGenerateCustomSituation: (prompt: string) => Promise<CustomSituationPack | null>;
  onDeleteCustomSituation: (id: string) => void;
  onClose: () => void;
  onApplyGlossaryPreset: (presetId: string, customTerms?: string) => void;
}

export function SituationsModal({
  open,
  initialSituationId = "restaurant",
  langA,
  langB,
  voiceName,
  customSituations,
  generatingCustom,
  onGenerateCustomSituation,
  onDeleteCustomSituation,
  onClose,
  onApplyGlossaryPreset,
}: SituationsModalProps) {
  const [selectedSituation, setSelectedSituation] =
    useState<AnySituationId>(initialSituationId);
  const [customPromptInput, setCustomPromptInput] = useState("");
  const [bundle, setBundle] = useState<TranslatedSituationBundle | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedPhrase, setExpandedPhrase] = useState<SituationPhraseItem | null>(null);
  const attemptedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (open && initialSituationId) {
      setSelectedSituation(initialSituationId);
    }
  }, [initialSituationId, open]);

  const activeCustomPack = useMemo(
    () => customSituations.find((c) => c.id === selectedSituation) ?? null,
    [customSituations, selectedSituation]
  );

  const activeBuiltInDef = useMemo(
    () => SITUATION_PRESETS.find((s) => s.id === selectedSituation) ?? null,
    [selectedSituation]
  );

  const translateBuiltInSituation = useCallback(
    async (situationId: SituationId, src: LanguageOption, tgt: LanguageOption) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/situations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            situationId,
            sourceLang: { code: src.code, name: src.name },
            targetLang: { code: tgt.code, name: tgt.name },
          }),
        });
        const data = (await res.json()) as TranslatedSituationBundle & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Unable to translate situation phrases.");
        }
        saveCachedSituation(data);
        setBundle(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not translate situation phrases right now."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!open) {
      stopAllTtsPlayback();
      setSpeakingId(null);
      setExpandedPhrase(null);
      return;
    }

    setError(null);

    if (activeCustomPack) {
      setBundle(null);
      return;
    }

    const builtInId: SituationId = activeBuiltInDef ? activeBuiltInDef.id : "restaurant";
    const cached = loadCachedSituation(builtInId, langA.code, langB.code);
    if (cached) {
      setBundle(cached);
      return;
    }

    const baseline = getSituationBaseline(builtInId, langA, langB);
    setBundle(baseline);

    const key = `${builtInId}__${langA.code}__${langB.code}`;
    if (navigator.onLine && !attemptedKeysRef.current.has(key)) {
      attemptedKeysRef.current.add(key);
      void translateBuiltInSituation(builtInId, langA, langB);
    }
  }, [
    activeBuiltInDef,
    activeCustomPack,
    langA,
    langB,
    open,
    translateBuiltInSituation,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (expandedPhrase) setExpandedPhrase(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expandedPhrase, onClose, open]);

  if (!open) return null;

  const activeTitle = activeCustomPack
    ? activeCustomPack.title
    : (activeBuiltInDef ?? SITUATION_PRESETS[0]).label;
  const activeSubtitle = activeCustomPack
    ? activeCustomPack.subtitle
    : (activeBuiltInDef ?? SITUATION_PRESETS[0]).subtitle;
  const displayedPhrases: SituationPhraseItem[] = activeCustomPack
    ? activeCustomPack.phrases
    : (bundle?.phrases ?? []);

  const customLangMismatch =
    activeCustomPack !== null &&
    (activeCustomPack.sourceLangCode !== langA.code ||
      activeCustomPack.targetLangCode !== langB.code);

  const handleGenerateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const clean = customPromptInput.trim();
    if (clean.length < 2 || generatingCustom) return;
    setError(null);
    try {
      const created = await onGenerateCustomSituation(clean);
      if (created) {
        setSelectedSituation(created.id);
        setCustomPromptInput("");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to generate custom situation right now."
      );
    }
  };

  const handleRefreshActive = () => {
    if (activeCustomPack) {
      setError(null);
      void onGenerateCustomSituation(activeCustomPack.prompt)
        .then((updated) => {
          if (updated) setSelectedSituation(updated.id);
        })
        .catch((err) => {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to regenerate situation phrases."
          );
        });
      return;
    }

    const builtInId: SituationId = activeBuiltInDef ? activeBuiltInDef.id : "restaurant";
    void translateBuiltInSituation(builtInId, langA, langB);
  };

  const handleSpeak = (item: SituationPhraseItem) => {
    setSpeakingId(item.id);
    const speakLangCode = activeCustomPack ? activeCustomPack.targetLangCode : langB.code;
    void playTtsSpeech({
      text: item.targetText,
      langCode: speakLangCode,
      voiceName,
    }).finally(() => {
      setSpeakingId((cur) => (cur === item.id ? null : cur));
    });
  };

  const handleCopy = async (item: SituationPhraseItem) => {
    try {
      await navigator.clipboard.writeText(`${item.targetText}\n(${item.sourceText})`);
      setCopiedId(item.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === item.id ? null : cur)), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  const busyTranslating = loading || generatingCustom;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Travel Situations & Context Phrases"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#18221D]/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.93, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={bouncySpring}
        className="chabby-card w-full max-w-4xl h-[92dvh] sm:h-[86vh] rounded-t-[32px] sm:rounded-[32px] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b-2 border-[#D4E4D6] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <Compass className="w-5 h-5 text-[#167A6E] shrink-0" />
              <h2 className="text-lg font-bold text-[#18221D] font-display truncate">
                Situations &amp; Context Phrases
              </h2>
            </div>
            <p className="text-xs text-[#4B5E53] mt-0.5 truncate">
              {langA.name} → {langB.name} · {activeSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
              transition={bouncySpring}
              disabled={busyTranslating}
              onClick={handleRefreshActive}
              className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-50 rounded-2xl inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyTranslating ? "animate-spin" : ""}`} />
              <span>
                {busyTranslating
                  ? "Generating..."
                  : customLangMismatch
                    ? `Translate to ${langB.name}`
                    : "Refresh Pack"}
              </span>
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.88 }}
              transition={bouncySpring}
              onClick={onClose}
              aria-label="Close situations modal"
              className="p-2 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-2xl hover:bg-[#EDF5EE] text-[#4B5E53]"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </div>
        </div>

        {/* Situation Tabs (Built-in + AI-Generated Custom Packs) */}
        <div className="px-5 py-3 bg-[#F4F9F5] border-b-2 border-[#E2EFE4] flex items-center gap-2 overflow-x-auto shrink-0">
          {SITUATION_PRESETS.map((sit) => {
            const active = sit.id === selectedSituation;
            return (
              <motion.button
                key={sit.id}
                type="button"
                whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                transition={bouncySpring}
                onClick={() => setSelectedSituation(sit.id)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-2xl border-2 whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#167A6E] text-white border-[#167A6E]"
                    : "bg-white text-[#4B5E53] border-[#CBE0CE] hover:border-[#9AC2A3]"
                }`}
              >
                {sit.label}
              </motion.button>
            );
          })}

          {customSituations.map((custom) => {
            const active = custom.id === selectedSituation;
            return (
              <div
                key={custom.id}
                className={`min-h-[38px] inline-flex items-center rounded-2xl border-2 whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#1E5AB6] text-white border-[#1E5AB6]"
                    : "bg-white text-[#1E5AB6] border-[#BBD4F2] hover:border-[#7CA7E2]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedSituation(custom.id)}
                  className="pl-3 pr-1.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span>{custom.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCustomSituation(custom.id);
                    if (selectedSituation === custom.id) {
                      setSelectedSituation("restaurant");
                    }
                  }}
                  aria-label={`Remove ${custom.title}`}
                  className={`pr-2 pl-1 py-1.5 rounded-r-2xl hover:opacity-75 ${
                    active ? "text-white/85" : "text-[#5A6E63]"
                  }`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        {/* AI Custom Situation Input Generator */}
        <form
          onSubmit={handleGenerateSubmit}
          className="px-5 py-3 bg-[#EEF6F0] border-b-2 border-[#D9E9DC] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0"
        >
          <div className="flex-1 min-w-0">
            <label htmlFor="custom-situation-input" className="sr-only">
              Describe a custom travel situation to generate phrases
            </label>
            <input
              id="custom-situation-input"
              type="text"
              value={customPromptInput}
              onChange={(e) => setCustomPromptInput(e.target.value)}
              placeholder={`Describe any situation to generate in ${langB.name} (e.g., Car rental, Hairdresser, Lost luggage)...`}
              className="w-full min-h-[42px] px-3.5 py-2 text-xs sm:text-sm chabby-field text-[#18221D] placeholder:text-[#6A7F73] focus:outline-none focus:border-[#1E5AB6]"
            />
          </div>

          <motion.button
            type="submit"
            disabled={generatingCustom || customPromptInput.trim().length < 2}
            whileHover={{ scale: 1.03 }}
            whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
            transition={bouncySpring}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#167A6E] hover:bg-[#126258] disabled:opacity-50 rounded-2xl inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            {generatingCustom ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            <span>{generatingCustom ? "Creating Pack..." : "AI Generate Situation"}</span>
          </motion.button>
        </form>

        {error && (
          <div className="mx-5 mt-3 px-4 py-2.5 bg-amber-50 border-2 border-amber-200 text-amber-900 rounded-2xl text-xs shrink-0">
            {error}
          </div>
        )}

        {customLangMismatch && (
          <div className="mx-5 mt-3 px-4 py-2.5 bg-blue-50 border-2 border-blue-200 text-blue-950 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span>
              This custom pack was generated for {activeCustomPack.sourceLangCode.toUpperCase()} →{" "}
              {activeCustomPack.targetLangCode.toUpperCase()}. Click{" "}
              <strong>Translate to {langB.name}</strong> above to regenerate it in your current pair.
            </span>
          </div>
        )}

        {/* Phrase Cards */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-3">
          {displayedPhrases.map((item) => (
            <div
              key={item.id}
              className="chabby-field p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-[#5A6E63]">{item.sourceText}</p>
                <p className="text-base sm:text-lg font-bold text-[#18221D] leading-snug">
                  {item.targetText}
                </p>
                {item.pronunciation && (
                  <p className="text-xs text-[#167A6E] italic">{item.pronunciation}</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={() => handleSpeak(item)}
                  className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-2xl inline-flex items-center gap-1.5 ${
                    speakingId === item.id
                      ? "bg-[#167A6E] text-white"
                      : "bg-[#EBF7F5] hover:bg-[#D7EEEA] text-[#167A6E]"
                  }`}
                >
                  <Volume2 className="w-4 h-4" />
                  <span>{speakingId === item.id ? "Speaking..." : "Speak"}</span>
                </motion.button>

                <button
                  type="button"
                  onClick={() => void handleCopy(item)}
                  aria-label="Copy phrase"
                  className="min-h-[40px] min-w-[40px] p-2 rounded-2xl bg-white border border-[#CBE0CE] hover:bg-[#F3F8F4] text-[#4B5E53] flex items-center justify-center"
                >
                  {copiedId === item.id ? (
                    <Check className="w-4 h-4 text-[#167A6E]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setExpandedPhrase(item)}
                  aria-label="Show phrase fullscreen"
                  className="min-h-[40px] min-w-[40px] p-2 rounded-2xl bg-white border border-[#CBE0CE] hover:bg-[#F3F8F4] text-[#1E5AB6] flex items-center justify-center"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Footer Action */}
        <div className="px-5 py-3.5 bg-[#F4F9F5] border-t-2 border-[#D4E4D6] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#4B5E53]">
            Use these ready phrases directly or bias your live mic glossary for{" "}
            <strong className="text-[#18221D]">{activeTitle}</strong>.
          </span>
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
            transition={bouncySpring}
            onClick={() => {
              if (activeCustomPack) {
                onApplyGlossaryPreset("general", activeCustomPack.glossaryHint);
              } else {
                const presetId = (activeBuiltInDef ?? SITUATION_PRESETS[0]).glossaryPresetId;
                onApplyGlossaryPreset(presetId);
              }
              onClose();
            }}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#167A6E] hover:bg-[#126258] rounded-2xl inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Use {activeTitle} in Live Mic</span>
          </motion.button>
        </div>

        {/* Fullscreen Show Card */}
        {expandedPhrase && (
          <div className="fixed inset-0 z-60 bg-[#18221D]/92 flex flex-col items-center justify-center p-6 text-center text-white">
            <button
              type="button"
              onClick={() => setExpandedPhrase(null)}
              aria-label="Minimize phrase card"
              className="absolute top-5 right-5 min-h-[44px] px-4 py-2 rounded-2xl bg-white/15 hover:bg-white/25 inline-flex items-center gap-2 text-xs font-semibold"
            >
              <Minimize2 className="w-4 h-4" />
              <span>Close Card</span>
            </button>
            <p className="text-sm text-white/75 mb-3">{expandedPhrase.sourceText}</p>
            <p className="text-3xl sm:text-5xl font-bold font-display max-w-3xl leading-tight mb-6">
              {expandedPhrase.targetText}
            </p>
            {expandedPhrase.pronunciation && (
              <p className="text-base text-teal-200 italic mb-6">
                {expandedPhrase.pronunciation}
              </p>
            )}
            <button
              type="button"
              onClick={() => handleSpeak(expandedPhrase)}
              className="min-h-[50px] px-6 py-3 rounded-2xl bg-[#167A6E] hover:bg-[#126258] text-white font-semibold inline-flex items-center gap-2"
            >
              <Volume2 className="w-5 h-5" />
              <span>{speakingId === expandedPhrase.id ? "Speaking..." : "Speak Aloud"}</span>
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
