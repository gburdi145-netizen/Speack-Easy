import {
  Check,
  Copy,
  FlipVertical2,
  Handshake,
  Mic,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  FIRST_CONTACT_PRESETS,
  getDefaultFirstContactBundle,
  loadSavedFirstContact,
  saveFirstContact,
  type FirstContactBundle,
} from "../data/firstContact";
import type { LanguageOption } from "../data/languages";
import { playTtsSpeech, stopAllTtsPlayback } from "../lib/ttsPlayback";

interface FirstContactModalProps {
  open: boolean;
  langA: LanguageOption;
  langB: LanguageOption;
  voiceName?: string;
  onClose: () => void;
  onStartConversation: () => void;
}

const bouncySpring = {
  type: "spring" as const,
  stiffness: 460,
  damping: 20,
  mass: 0.75,
};

export function FirstContactModal({
  open,
  langA,
  langB,
  voiceName,
  onClose,
  onStartConversation,
}: FirstContactModalProps) {
  const [bundle, setBundle] = useState<FirstContactBundle | null>(null);
  const [draftMessage, setDraftMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flippedForPartner, setFlippedForPartner] = useState(false);
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const translateIntro = useCallback(
    async (customText: string, src: LanguageOption, tgt: LanguageOption) => {
      const clean = customText.trim();
      if (!clean) return;
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/first-contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceLang: { code: src.code, name: src.name },
            targetLang: { code: tgt.code, name: tgt.name },
            message: clean,
          }),
        });
        const data = (await res.json()) as FirstContactBundle & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Unable to translate first contact message.");
        }
        saveFirstContact(data);
        setBundle(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not translate custom intro right now."
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const autoAttemptedPairsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setError(null);
    const saved = loadSavedFirstContact(langA.code, langB.code);
    if (saved) {
      setBundle(saved);
      setDraftMessage(saved.sourceMessage);
      return;
    }

    const baseline = getDefaultFirstContactBundle(langA, langB);
    setBundle(baseline);
    setDraftMessage(baseline.sourceMessage);

    const pairKey = `${langA.code}__${langB.code}`;
    if (navigator.onLine && !autoAttemptedPairsRef.current.has(pairKey)) {
      autoAttemptedPairsRef.current.add(pairKey);
      void translateIntro(baseline.sourceMessage, langA, langB);
    }
  }, [open, langA, langB, translateIntro]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      stopAllTtsPlayback();
      setSpeaking(false);
    }
  }, [open]);

  const handleSpeakPartner = () => {
    if (!bundle?.targetMessage) return;
    setSpeaking(true);
    void playTtsSpeech({
      text: bundle.targetMessage,
      langCode: langB.code,
      voiceName,
    }).finally(() => {
      setSpeaking(false);
    });
  };

  const handleCopy = async () => {
    if (!bundle?.targetMessage) return;
    try {
      await navigator.clipboard.writeText(bundle.targetMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="First Contact Introduction Message"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#18221D]/45 backdrop-blur-sm p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={bouncySpring}
        className="chabby-card w-full max-w-3xl max-h-[92dvh] rounded-t-[32px] sm:rounded-[32px] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b-2 border-[#D4E4D6] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0 flex items-center gap-3">
            <motion.div
              whileHover={{ rotate: [0, -8, 8, 0], scale: 1.08 }}
              transition={{ duration: 0.35 }}
              className="w-11 h-11 rounded-2xl bg-[#EAF6F4] border-2 border-[#BFE2DC] flex items-center justify-center text-[#167A6E] shrink-0"
            >
              <Handshake className="w-5 h-5" />
            </motion.div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#18221D] font-display truncate">
                First Contact Intro Card
              </h2>
              <p className="text-xs text-[#4B5E53] truncate">
                Explain how this app works in {langB.name} before your conversation starts
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            onClick={onClose}
            whileHover={{ scale: 1.08 }}
            whileTap={{ scaleX: 1.1, scaleY: 0.88 }}
            transition={bouncySpring}
            aria-label="Close first contact intro"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-2xl border-2 border-[#D4E4D6] bg-white hover:bg-[#EEF5EF] text-[#18221D]"
          >
            <X className="w-4 h-4" />
          </motion.button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Partner Display Card (Flippable 180deg) */}
          <motion.div
            animate={{ rotate: flippedForPartner ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 22 }}
            className="chabby-card border-[#A8DAD1] p-5 sm:p-6 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-[#5A6E63]">
              <span className="font-semibold text-[#167A6E]">
                Show to {langB.name} speaker
              </span>
              <span className="font-mono-tabular">
                {langA.name} → {langB.name}
              </span>
            </div>

            {loading ? (
              <div className="py-6 space-y-2.5 animate-pulse">
                <div className="h-5 bg-[#E3EFE5] rounded-lg w-11/12" />
                <div className="h-5 bg-[#E3EFE5] rounded-lg w-4/5" />
                <div className="h-5 bg-[#E3EFE5] rounded-lg w-2/3" />
              </div>
            ) : (
              <>
                <p className="text-xl sm:text-2xl font-semibold text-[#18221D] leading-snug">
                  {bundle?.targetMessage}
                </p>
                {bundle?.pronunciation && (
                  <p className="text-xs sm:text-sm text-[#167A6E] font-medium">
                    Pronunciation: {bundle.pronunciation}
                  </p>
                )}
              </>
            )}

            <div className="pt-3 border-t border-[#E6F1E8] flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                onClick={handleSpeakPartner}
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                transition={bouncySpring}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-[#167A6E] hover:bg-[#126258] text-white rounded-xl inline-flex items-center gap-1.5 shadow-sm hover:shadow-[0_0_20px_-4px_rgba(22,122,110,0.5)]"
              >
                <Volume2 className="w-4 h-4" />
                <span>{speaking ? "Speaking..." : `Speak in ${langB.name}`}</span>
              </motion.button>

              <motion.button
                type="button"
                onClick={() => setFlippedForPartner((prev) => !prev)}
                whileHover={{ scale: 1.04, y: -1 }}
                whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                transition={bouncySpring}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium bg-[#EEF5EF] hover:bg-[#DFECE1] text-[#18221D] rounded-xl inline-flex items-center gap-1.5"
              >
                <FlipVertical2 className="w-4 h-4" />
                <span>{flippedForPartner ? "Unflip Card" : "Flip 180° for Partner"}</span>
              </motion.button>

              <motion.button
                type="button"
                onClick={() => void handleCopy()}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                transition={bouncySpring}
                className="min-h-[42px] px-3.5 py-2 text-xs font-medium border border-[#D4E4D6] hover:bg-[#F3F8F4] text-[#4B5E53] rounded-xl inline-flex items-center gap-1.5"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#167A6E]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Customize First Contact Message */}
          <div className="bg-white border border-[#D4E4D6] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="first-contact-input"
                className="text-sm font-semibold text-[#18221D]"
              >
                Customize your message ({langA.name})
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {FIRST_CONTACT_PRESETS.map((preset) => (
                  <motion.button
                    key={preset.id}
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                    transition={bouncySpring}
                    onClick={() => {
                      const nextText = preset.buildTemplate(langA.name, langB.name);
                      setDraftMessage(nextText);
                      void translateIntro(nextText, langA, langB);
                    }}
                    className="min-h-[34px] px-2.5 py-1 text-xs font-medium bg-[#F3F8F4] hover:bg-[#E4F0E6] text-[#18221D] border border-[#D4E4D6] rounded-lg"
                  >
                    {preset.label}
                  </motion.button>
                ))}
              </div>
            </div>

            <textarea
              id="first-contact-input"
              rows={3}
              value={draftMessage}
              onChange={(e) => setDraftMessage(e.target.value)}
              placeholder={`Write your first-contact intro in ${langA.name}...`}
              className="w-full px-3.5 py-2.5 text-sm bg-[#F6FAF7] border border-[#D4E4D6] rounded-xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
            />

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <motion.button
                type="button"
                disabled={loading || !draftMessage.trim()}
                onClick={() => void translateIntro(draftMessage, langA, langB)}
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scaleX: 1.06, scaleY: 0.91 }}
                transition={bouncySpring}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-50 text-white rounded-xl inline-flex items-center gap-1.5 shadow-sm hover:shadow-[0_0_20px_-4px_rgba(30,90,182,0.5)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{loading ? "Translating..." : `Save & Translate to ${langB.name}`}</span>
              </motion.button>

              <motion.button
                type="button"
                onClick={() => {
                  onClose();
                  onStartConversation();
                }}
                whileHover={{ scale: 1.03, y: -1 }}
                whileTap={{ scaleX: 1.06, scaleY: 0.91 }}
                transition={bouncySpring}
                className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-[#18221D] hover:bg-[#2A3931] text-white rounded-xl inline-flex items-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5" />
                <span>Start Live Conversation</span>
              </motion.button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
