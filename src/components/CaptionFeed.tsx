import { AlertTriangle, Check, Copy, Handshake, RotateCcw, Volume2 } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type {
  ActiveSide,
  LanguageOption,
  LiveDraftTurn,
  TranslationTurn,
  ViewLayoutMode,
} from "../data/languages";
import type { ConnectionState } from "../hooks/useLiveInterpreter";
import type { ChubbyLetterStyle } from "../data/skins";
import { AudioBars } from "./AudioBars";
import { OrbitingLettersFrame } from "./OrbitingLettersFrame";

const bouncySpring = {
  type: "spring" as const,
  stiffness: 480,
  damping: 18,
  mass: 0.72,
};

interface CaptionFeedProps {
  langA: LanguageOption;
  langB: LanguageOption;
  turns: TranslationTurn[];
  liveDraft: LiveDraftTurn | null;
  activeSide: ActiveSide;
  connectionState: ConnectionState;
  viewMode: ViewLayoutMode;
  inputLevel: number;
  outputLevel: number;
  replayingTurnId: string | null;
  orbitingLettersEnabled?: boolean;
  chubbyLetterStyle?: ChubbyLetterStyle;
  onReplayTurn: (turn: TranslationTurn) => void;
  onStartSide: (side: "A" | "B") => void;
  onOpenPhrasebook: () => void;
  onOpenFirstContact: () => void;
}

function formatTurnTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CaptionFeed({
  langA,
  langB,
  turns,
  liveDraft,
  activeSide,
  connectionState,
  viewMode,
  inputLevel,
  outputLevel,
  replayingTurnId,
  orbitingLettersEnabled = true,
  chubbyLetterStyle = "inflated-balloon",
  onReplayTurn,
  onStartSide,
  onOpenPhrasebook,
  onOpenFirstContact,
}: CaptionFeedProps) {
  const bottomRef = useRef<HTMLDivElement>(null);
  const faceBottomARef = useRef<HTMLDivElement>(null);
  const faceBottomBRef = useRef<HTMLDivElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    if (viewMode === "side-by-side") {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    } else {
      faceBottomARef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
      faceBottomBRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, liveDraft?.sourceText, liveDraft?.translatedText, viewMode]);

  const handleCopy = async (id: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // Clipboard unavailable
    }
  };

  if (viewMode === "face-to-face") {
    const getTextForSide = (turn: TranslationTurn | LiveDraftTurn, panelSide: "A" | "B") => {
      if (panelSide === "A") {
        return turn.speakerSide === "A" ? turn.sourceText : turn.translatedText;
      }
      return turn.speakerSide === "B" ? turn.sourceText : turn.translatedText;
    };

    const renderFacePane = (panelSide: "A" | "B", rotated: boolean) => {
      const lang = panelSide === "A" ? langA : langB;
      const accentText = panelSide === "A" ? "text-[#1E5AB6]" : "text-[#167A6E]";
      const isSpeakingThisSide = activeSide === panelSide;
      const isReceivingTranslation = activeSide !== null && activeSide !== panelSide;

      return (
        <section
          aria-label={`${lang.name} captions`}
          className={`chabby-card flex flex-col overflow-hidden ${
            rotated ? "rotate-180" : ""
          }`}
        >
          <div className="px-5 py-3 border-b-2 border-[#E3EFE5] flex items-center justify-between gap-3 bg-[#F3F8F4]">
            <div className="flex items-baseline gap-2 min-w-0">
              <span className={`text-sm font-semibold ${accentText} truncate`}>
                {lang.name}
              </span>
              <span className="text-xs text-[#5A6E63] truncate">{lang.nativeName}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#5A6E63] shrink-0">
              {isSpeakingThisSide && (
                <>
                  <AudioBars
                    level={inputLevel}
                    active={connectionState === "listening"}
                    tone={panelSide === "A" ? "cobalt" : "teal"}
                  />
                  <span className="font-medium text-[#18221D]">
                    {connectionState === "connecting" ? "Connecting..." : "Listening"}
                  </span>
                </>
              )}
              {isReceivingTranslation && (
                <>
                  <AudioBars level={outputLevel} active={outputLevel > 0.02} tone="slate" />
                  <span className="font-medium text-[#18221D]">Interpreting</span>
                </>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {turns.length === 0 && !liveDraft ? (
              <div className="h-full flex items-center justify-center text-center py-6">
                <p className="text-sm text-[#5A6E63] max-w-sm">
                  {panelSide === "B"
                    ? `Captions in ${lang.name} will appear here for your conversation partner.`
                    : `Tap Speak ${lang.name} or Speak ${langB.name} below to begin live translation.`}
                </p>
              </div>
            ) : (
              <>
                {turns.map((turn) => {
                  const text = getTextForSide(turn, panelSide);
                  if (!text) return null;
                  const isTranslation = turn.speakerSide !== panelSide;
                  return (
                    <div
                      key={`${turn.id}-${panelSide}`}
                      className="pb-3 border-b border-[#EDF4EE] last:border-b-0 last:pb-0"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="text-[11px] text-[#5A6E63]">
                          {isTranslation ? "Translated" : "Spoken"}
                          <span aria-hidden="true" className="mx-1.5">·</span>
                          <span className="font-mono-tabular">{formatTurnTime(turn.timestamp)}</span>
                        </span>
                        {isTranslation && turn.audioChunks.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onReplayTurn(turn)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5E53] hover:text-[#18221D] px-2 py-1 rounded-md hover:bg-[#EEF5EF] transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>{replayingTurnId === turn.id ? "Playing" : "Replay"}</span>
                          </button>
                        )}
                      </div>
                      <p
                        className={`text-lg leading-snug ${
                          isTranslation ? "font-medium text-[#18221D]" : "text-[#4B5E53]"
                        }`}
                      >
                        {text}
                      </p>
                    </div>
                  );
                })}
                {liveDraft && (
                  <div className="pt-1">
                    <div className="text-[11px] text-[#5A6E63] mb-1">
                      {liveDraft.speakerSide === panelSide ? "Listening now" : "Translating live"}
                    </div>
                    <p className="text-lg font-medium leading-snug text-[#18221D]">
                      {getTextForSide(liveDraft, panelSide) || (
                        <span className="text-[#7A8F82] font-normal">
                          {liveDraft.speakerSide === panelSide
                            ? `Speak in ${lang.name}...`
                            : "Waiting for speech..."}
                        </span>
                      )}
                    </p>
                  </div>
                )}
              </>
            )}
            <div ref={panelSide === "A" ? faceBottomARef : faceBottomBRef} />
          </div>
        </section>
      );
    };

    return (
      <div className="flex-1 min-h-0 grid grid-rows-2 gap-3">
        {renderFacePane("B", true)}
        {renderFacePane("A", false)}
      </div>
    );
  }

  // Side-by-Side Live Captions Mode
  const renderCell = (
    text: string,
    role: "spoken" | "translated",
    lang: LanguageOption,
    side: "A" | "B",
    timestamp?: number,
    turnForActions?: TranslationTurn,
    isLive = false
  ) => {
    const labelColor =
      side === "A"
        ? role === "spoken"
          ? "text-[#1E5AB6]"
          : "text-[#4B5E53]"
        : role === "spoken"
          ? "text-[#167A6E]"
          : "text-[#4B5E53]";

    const copyKey = turnForActions ? `${turnForActions.id}-${side}` : "";

    return (
      <div className="px-5 py-4 flex flex-col justify-between gap-2 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs text-[#5A6E63] min-w-0">
            <span className={`font-medium ${labelColor}`}>
              {role === "spoken" ? "Spoken" : "Translated"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="truncate lg:hidden">{lang.name}</span>
            <span className="lg:hidden" aria-hidden="true">·</span>
            {isLive ? (
              <span className="text-[#18221D] font-medium">Live</span>
            ) : timestamp ? (
              <span className="font-mono-tabular">{formatTurnTime(timestamp)}</span>
            ) : null}
          </div>

          {turnForActions && text && (
            <div className="flex items-center gap-1 shrink-0">
              {role === "translated" && turnForActions.audioChunks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onReplayTurn(turnForActions)}
                  title="Replay translated audio"
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#4B5E53] hover:text-[#18221D] hover:bg-[#EEF5EF] rounded-lg transition-colors whitespace-nowrap"
                >
                  {replayingTurnId === turnForActions.id ? (
                    <Volume2 className="w-3.5 h-3.5 text-[#1E5AB6]" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  <span>{replayingTurnId === turnForActions.id ? "Playing" : "Replay"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCopy(copyKey, text)}
                title="Copy caption"
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center px-2 py-1 text-xs text-[#5A6E63] hover:text-[#18221D] hover:bg-[#EEF5EF] rounded-lg transition-colors"
                aria-label="Copy caption text"
              >
                {copiedId === copyKey ? (
                  <Check className="w-3.5 h-3.5 text-[#167A6E]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}
        </div>

        <p
          className={`text-base sm:text-[17px] leading-relaxed break-words ${
            role === "translated" ? "font-medium text-[#18221D]" : "text-[#4B5E53]"
          }`}
        >
          {text ? (
            text
          ) : (
            <span className="text-[#7A8F82] font-normal">
              {isLive
                ? role === "spoken"
                  ? `Listening in ${lang.name}...`
                  : `Translating into ${lang.name}...`
                : "—"}
            </span>
          )}
        </p>
      </div>
    );
  };

  return (
    <OrbitingLettersFrame
      enabled={orbitingLettersEnabled}
      letterStyle={chubbyLetterStyle}
      variant="travel"
      density="full"
      duration={26}
      className="flex-1 min-h-0 flex flex-col"
    >
      <section
        aria-label="Side-by-side live captions"
        className="flex-1 min-h-0 chabby-card flex flex-col overflow-hidden"
      >
        {/* Synchronized Column Headers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 border-b-2 border-[#D4E4D6] bg-[#F3F8F4] shrink-0">
          <div className="px-5 py-3 flex items-center justify-between gap-3 lg:border-r-2 lg:border-[#D4E4D6]">
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-sm font-bold text-[#1E5AB6] truncate">
                {langA.name}
              </h2>
              <span className="text-xs text-[#5A6E63] truncate">{langA.nativeName}</span>
            </div>
            <div className="text-xs text-[#5A6E63] shrink-0">
              {activeSide === "A"
                ? connectionState === "connecting"
                  ? "Connecting..."
                  : "Speaking"
                : activeSide === "B"
                  ? "Receiving translation"
                  : "Traveler"}
            </div>
          </div>

          <div className="hidden lg:flex px-5 py-3 items-center justify-between gap-3">
            <div className="flex items-baseline gap-2 min-w-0">
              <h2 className="text-sm font-bold text-[#167A6E] truncate">
                {langB.name}
              </h2>
              <span className="text-xs text-[#5A6E63] truncate">{langB.nativeName}</span>
            </div>
            <div className="text-xs text-[#5A6E63] shrink-0">
              {activeSide === "B"
                ? connectionState === "connecting"
                  ? "Connecting..."
                  : "Speaking"
                : activeSide === "A"
                  ? "Receiving translation"
                  : "Partner"}
            </div>
          </div>
        </div>

        {/* Caption Rows */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EDF4EE]">
          {turns.length === 0 && !liveDraft ? (
            <div className="h-full min-h-[280px] flex items-center justify-center px-6 py-8">
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="max-w-2xl w-full flex flex-col sm:flex-row items-center gap-7 sm:gap-9 text-center sm:text-left"
              >
                <motion.div
                  whileHover={{ scale: 1.06, rotate: -2 }}
                  whileTap={{ scaleX: 1.1, scaleY: 0.88 }}
                  transition={bouncySpring}
                  className="p-3 rounded-[28px] bg-gradient-to-b from-[#DCEEE0] to-[#C8E2CD] border-2 border-[#B2D5B9] shadow-[inset_0_2px_0_rgba(255,255,255,0.8),0_14px_34px_-10px_rgba(22,122,110,0.3)] hover:shadow-[0_14px_38px_-6px_rgba(30,90,182,0.36)] shrink-0 cursor-pointer"
                >
                  {!logoFailed ? (
                    <img
                      src="/assets/aistudio/image_d1902e07.png"
                      alt="Travel Interpreter App sculptural typography"
                      referrerPolicy="no-referrer"
                      onError={() => setLogoFailed(true)}
                      className="w-28 sm:w-36 aspect-[3/4] rounded-[20px] object-cover bg-[#D7EBDA]"
                    />
                  ) : (
                    <div className="w-28 sm:w-36 aspect-[3/4] rounded-[20px] bg-[#D7EBDA] flex items-center justify-center text-sm font-bold text-[#18221D]">
                      Wayfare
                    </div>
                  )}
                </motion.div>

                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#167A6E] mb-1.5">
                    Live Speech-to-Speech Interpreter · {langA.name} & {langB.name}
                  </p>
                  <h3 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#18221D] mb-2.5 text-balance font-display leading-tight">
                    Natural two-way travel conversations, translated aloud
                  </h3>
                  <p className="text-sm text-[#4B5E53] mb-6 leading-relaxed">
                    Tap either speaker microphone below to speak naturally with aligned side-by-side captions, show a First Contact intro card, or open the offline emergency phrasebook.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04, y: -2 }}
                      whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={() => void onStartSide("A")}
                      className="min-h-[46px] px-4.5 py-2 text-sm font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] shadow-[inset_0_2px_0_rgba(255,255,255,0.3),0_8px_18px_-6px_rgba(30,90,182,0.5)] hover:shadow-[0_0_24px_-4px_rgba(30,90,182,0.6)] rounded-2xl transition-shadow whitespace-nowrap"
                    >
                      Speak {langA.name}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04, y: -2 }}
                      whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={() => void onStartSide("B")}
                      className="min-h-[46px] px-4.5 py-2 text-sm font-semibold text-white bg-[#167A6E] hover:bg-[#126258] shadow-[inset_0_2px_0_rgba(255,255,255,0.3),0_8px_18px_-6px_rgba(22,122,110,0.5)] hover:shadow-[0_0_24px_-4px_rgba(22,122,110,0.6)] rounded-2xl transition-shadow whitespace-nowrap"
                    >
                      Speak {langB.name}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04, y: -2 }}
                      whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={onOpenFirstContact}
                      className="min-h-[46px] px-4 py-2 text-sm font-semibold text-[#18221D] chabby-field hover:bg-[#E4F0E6] rounded-2xl transition-shadow whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <Handshake className="w-4 h-4 text-[#167A6E]" />
                      <span>First Contact Intro</span>
                    </motion.button>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.04, y: -2 }}
                      whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={onOpenPhrasebook}
                      className="min-h-[46px] px-4 py-2 text-sm font-semibold text-[#C43767] bg-[#FDF2F6] hover:bg-[#FAE6EE] border-2 border-[#F2C6D5] hover:shadow-[0_0_18px_-4px_rgba(196,55,103,0.4)] rounded-2xl transition-shadow whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-4 h-4" />
                      <span>Emergency Phrases</span>
                    </motion.button>
                  </div>
                </div>
              </motion.div>
            </div>
          ) : (
          <>
            {turns.map((turn) => {
              const textA = turn.speakerSide === "A" ? turn.sourceText : turn.translatedText;
              const textB = turn.speakerSide === "B" ? turn.sourceText : turn.translatedText;
              const roleA = turn.speakerSide === "A" ? "spoken" : "translated";
              const roleB = turn.speakerSide === "B" ? "spoken" : "translated";

              return (
                <motion.div
                  key={turn.id}
                  initial={{ opacity: 0, scale: 0.97, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={bouncySpring}
                  className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#EDF4EE] hover:bg-[#F7FBF8] transition-colors"
                >
                  {renderCell(textA, roleA, langA, "A", turn.timestamp, turn, false)}
                  {renderCell(textB, roleB, langB, "B", turn.timestamp, turn, false)}
                </motion.div>
              );
            })}

            {liveDraft && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#D4E4D6] ${
                  liveDraft.speakerSide === "A" ? "bg-[#EDF4FC]" : "bg-[#ECF7F5]"
                }`}
              >
                {renderCell(
                  liveDraft.speakerSide === "A"
                    ? liveDraft.sourceText
                    : liveDraft.translatedText,
                  liveDraft.speakerSide === "A" ? "spoken" : "translated",
                  langA,
                  "A",
                  undefined,
                  undefined,
                  true
                )}
                {renderCell(
                  liveDraft.speakerSide === "B"
                    ? liveDraft.sourceText
                    : liveDraft.translatedText,
                  liveDraft.speakerSide === "B" ? "spoken" : "translated",
                  langB,
                  "B",
                  undefined,
                  undefined,
                  true
                )}
              </motion.div>
            )}
          </>
        )}
          <div ref={bottomRef} />
        </div>
      </section>
    </OrbitingLettersFrame>
  );
}
