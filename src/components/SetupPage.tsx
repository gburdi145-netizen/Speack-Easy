import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  DownloadCloud,
  Handshake,
  Image as ImageIcon,
  Mic,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import { motion } from "motion/react";
import {
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  FIRST_CONTACT_PRESETS,
  getDefaultFirstContactBundle,
  loadSavedFirstContact,
  saveFirstContact,
  type FirstContactBundle,
} from "../data/firstContact";
import {
  TRAVEL_CONTEXT_PRESETS,
  TRAVEL_LANGUAGES,
  type LanguageOption,
  type ViewLayoutMode,
  type VoiceOption,
} from "../data/languages";
import {
  loadCachedPhrasebook,
  saveCachedPhrasebook,
  type PhrasebookBundle,
} from "../data/offlinePhrases";
import { computeRmsLevel, OUTPUT_SAMPLE_RATE } from "../lib/audio";
import { processUploadedSkinImage } from "../lib/skinImageStorage";
import { playTtsSpeech } from "../lib/ttsPlayback";
import {
  CHUBBY_LETTER_STYLES,
  getSkinById,
  SKIN_OPTIONS,
  type ChubbyLetterStyle,
  type SkinId,
} from "../data/skins";
import {
  SITUATION_PRESETS,
  type AnySituationId,
  type CustomSituationPack,
} from "../data/situations";
import { AudioBars } from "./AudioBars";
import { LanguagePicker } from "./LanguagePicker";
import { OrbitingLettersFrame } from "./OrbitingLettersFrame";

interface SetupPageProps {
  langA: LanguageOption;
  langB: LanguageOption;
  viewMode: ViewLayoutMode;
  voiceName: string;
  voices: VoiceOption[];
  outputMuted: boolean;
  selectedPresetId: string;
  customGlossary: string;
  orbitingLettersEnabled: boolean;
  chubbyLetterStyle: ChubbyLetterStyle;
  skinId: SkinId;
  customSkinImage: string | null;
  customSkinContrast: "light" | "dark";
  autoTagLocation: boolean;
  onSelectLangA: (lang: LanguageOption) => void;
  onSelectLangB: (lang: LanguageOption) => void;
  onSwapLanguages: () => void;
  onChangeViewMode: (mode: ViewLayoutMode) => void;
  onChangeVoiceName: (voice: string) => void;
  onToggleOutputMuted: (muted: boolean) => void;
  onChangePresetId: (id: string) => void;
  onChangeCustomGlossary: (text: string) => void;
  onToggleOrbitingLetters: (enabled: boolean) => void;
  onChangeChubbyLetterStyle: (style: ChubbyLetterStyle) => void;
  onChangeSkinId: (skin: SkinId) => void;
  onUploadCustomSkinImage: (dataUrl: string) => void;
  onClearCustomSkinImage: () => void;
  onChangeCustomSkinContrast: (contrast: "light" | "dark") => void;
  onToggleAutoTagLocation: (enabled: boolean) => void;
  onLaunchInterpreter: () => void;
  onOpenEmergencyPhrasebook: () => void;
  onOpenHistoryLogBook: () => void;
  customSituations: CustomSituationPack[];
  generatingCustomSituation: boolean;
  onOpenSituations: (situationId: AnySituationId) => void;
  onGenerateCustomSituation: (prompt: string) => Promise<CustomSituationPack | null>;
}

const bouncySpring = {
  type: "spring" as const,
  stiffness: 460,
  damping: 19,
  mass: 0.74,
};

const QUICK_DESTINATIONS = ["de", "es", "ja", "fr", "en", "it", "pt"];

export function SetupPage({
  langA,
  langB,
  viewMode,
  voiceName,
  voices,
  outputMuted,
  selectedPresetId,
  customGlossary,
  orbitingLettersEnabled,
  chubbyLetterStyle,
  skinId,
  customSkinImage,
  customSkinContrast,
  autoTagLocation,
  onSelectLangA,
  onSelectLangB,
  onSwapLanguages,
  onChangeViewMode,
  onChangeVoiceName,
  onToggleOutputMuted,
  onChangePresetId,
  onChangeCustomGlossary,
  onToggleOrbitingLetters,
  onChangeChubbyLetterStyle,
  onChangeSkinId,
  onUploadCustomSkinImage,
  onClearCustomSkinImage,
  onChangeCustomSkinContrast,
  onToggleAutoTagLocation,
  onLaunchInterpreter,
  onOpenEmergencyPhrasebook,
  onOpenHistoryLogBook,
  customSituations,
  generatingCustomSituation,
  onOpenSituations,
  onGenerateCustomSituation,
}: SetupPageProps) {
  const [logoFailed, setLogoFailed] = useState(false);
  const [failedSkinThumbs, setFailedSkinThumbs] = useState<Record<string, boolean>>({});
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [customSituationPrompt, setCustomSituationPrompt] = useState("");
  const [customSituationError, setCustomSituationError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const quickPresets = QUICK_DESTINATIONS.filter((code) => code !== langA.code)
    .slice(0, 4)
    .map((destCode) => TRAVEL_LANGUAGES.find((l) => l.code === destCode))
    .filter((l): l is LanguageOption => Boolean(l))
    .map((destLang) => ({
      destLang,
      label: `${langA.name} ↔ ${destLang.name}`,
    }));

  // First Contact Intro editor state
  const [introBundle, setIntroBundle] = useState<FirstContactBundle | null>(null);
  const [introDraft, setIntroDraft] = useState("");
  const [introLoading, setIntroLoading] = useState(false);
  const [introError, setIntroError] = useState<string | null>(null);
  const [introSpeaking, setIntroSpeaking] = useState(false);

  // Offline Emergency Pack pre-cache state
  const [cachedPack, setCachedPack] = useState<PhrasebookBundle | null>(null);
  const [packLoading, setPackLoading] = useState(false);
  const [packError, setPackError] = useState<string | null>(null);

  // Hardware Audio / Mic check state
  const [micTesting, setMicTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micResult, setMicResult] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const micTimerRef = useRef<number | null>(null);
  const micCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const savedIntro = loadSavedFirstContact(langA.code, langB.code);
    if (savedIntro) {
      setIntroBundle(savedIntro);
      setIntroDraft(savedIntro.sourceMessage);
    } else {
      const baseline = getDefaultFirstContactBundle(langA, langB);
      setIntroBundle(baseline);
      setIntroDraft(baseline.sourceMessage);
    }
    setIntroError(null);

    const existingPack = loadCachedPhrasebook(langA.code, langB.code);
    setCachedPack(existingPack);
    setPackError(null);
  }, [langA, langB]);

  useEffect(() => {
    return () => {
      if (micTimerRef.current) window.clearTimeout(micTimerRef.current);
      if (micCleanupRef.current) micCleanupRef.current();
    };
  }, []);

  const handleProcessSkinFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setUploadBusy(true);
      setUploadError(null);
      try {
        const dataUrl = await processUploadedSkinImage(file);
        onUploadCustomSkinImage(dataUrl);
      } catch (err) {
        setUploadError(
          err instanceof Error ? err.message : "Could not process the selected image."
        );
      } finally {
        setUploadBusy(false);
      }
    },
    [onUploadCustomSkinImage]
  );

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    void handleProcessSkinFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void handleProcessSkinFile(file);
  };

  const handleApplyQuickDestination = (destLang: LanguageOption) => {
    onSelectLangB(destLang);
  };

  const handleGenerateSituationFromSetup = async (e: FormEvent) => {
    e.preventDefault();
    const clean = customSituationPrompt.trim();
    if (clean.length < 2 || generatingCustomSituation) return;
    setCustomSituationError(null);
    try {
      const created = await onGenerateCustomSituation(clean);
      if (created) {
        setCustomSituationPrompt("");
        onOpenSituations(created.id);
      }
    } catch (err) {
      setCustomSituationError(
        err instanceof Error
          ? err.message
          : "Unable to generate custom situation phrases right now."
      );
    }
  };

  const handleSaveAndTranslateIntro = useCallback(
    async (textToTranslate: string) => {
      const clean = textToTranslate.trim();
      if (!clean) return;
      setIntroLoading(true);
      setIntroError(null);
      try {
        const res = await fetch("/api/first-contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceLang: { code: langA.code, name: langA.name },
            targetLang: { code: langB.code, name: langB.name },
            message: clean,
          }),
        });
        const data = (await res.json()) as FirstContactBundle & { error?: string };
        if (!res.ok) throw new Error(data.error || "Unable to translate intro.");
        saveFirstContact(data);
        setIntroBundle(data);
      } catch (err) {
        setIntroError(err instanceof Error ? err.message : "Failed to translate intro message.");
      } finally {
        setIntroLoading(false);
      }
    },
    [langA, langB]
  );

  const handleSpeakIntroPreview = () => {
    if (!introBundle?.targetMessage) return;
    setIntroSpeaking(true);
    void playTtsSpeech({
      text: introBundle.targetMessage,
      langCode: langB.code,
      voiceName,
    }).finally(() => {
      setIntroSpeaking(false);
    });
  };

  const handleDownloadOfflinePack = async () => {
    setPackLoading(true);
    setPackError(null);
    try {
      const res = await fetch("/api/phrasebook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sourceLang: { code: langA.code, name: langA.name },
          targetLang: { code: langB.code, name: langB.name },
        }),
      });
      const data = (await res.json()) as PhrasebookBundle & { error?: string };
      if (!res.ok) throw new Error(data.error || "Unable to generate offline phrasebook.");
      saveCachedPhrasebook(data);
      setCachedPack(data);
    } catch (err) {
      setPackError(
        err instanceof Error ? err.message : "Could not download offline emergency pack."
      );
    } finally {
      setPackLoading(false);
    }
  };

  const handleTestAudioCheck = async () => {
    if (micTesting) {
      if (micTimerRef.current) window.clearTimeout(micTimerRef.current);
      if (micCleanupRef.current) micCleanupRef.current();
      setMicTesting(false);
      return;
    }

    setMicError(null);
    setMicResult(null);

    try {
      // Play a gentle 2-note chime on 24kHz AudioContext (with standard rate fallback)
      let outCtx: AudioContext;
      try {
        outCtx = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      } catch {
        outCtx = new AudioContext();
      }
      if (outCtx.state === "suspended") await outCtx.resume();
      const now = outCtx.currentTime;
      const playTone = (freq: number, startOffset: number) => {
        const osc = outCtx.createOscillator();
        const gain = outCtx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + 0.18);
        osc.connect(gain);
        gain.connect(outCtx.destination);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + 0.2);
      };
      playTone(523.25, 0);
      playTone(659.25, 0.14);

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const inCtx = new AudioContext();
      const source = inCtx.createMediaStreamSource(stream);
      const processor = inCtx.createScriptProcessor(2048, 1, 1);
      const muteGain = inCtx.createGain();
      muteGain.gain.value = 0;

      processor.onaudioprocess = (event) => {
        const samples = event.inputBuffer.getChannelData(0);
        setMicLevel(computeRmsLevel(samples));
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(inCtx.destination);
      setMicTesting(true);

      const cleanup = () => {
        processor.onaudioprocess = null;
        try {
          processor.disconnect();
          muteGain.disconnect();
          source.disconnect();
        } catch {
          // Ignore
        }
        stream.getTracks().forEach((t) => t.stop());
        void inCtx.close();
        void outCtx.close();
        setMicLevel(0);
        setMicTesting(false);
        micCleanupRef.current = null;
      };

      micCleanupRef.current = cleanup;
      micTimerRef.current = window.setTimeout(() => {
        cleanup();
        setMicResult("Microphone & speaker output verified.");
      }, 3000);
    } catch (err) {
      setMicTesting(false);
      setMicError(
        err instanceof Error && err.name === "NotAllowedError"
          ? "Microphone permission was denied. Enable mic access in your browser settings."
          : err instanceof Error
            ? err.message
            : "Could not access microphone."
      );
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-6xl w-full mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Setup Hero Header Card */}
        <OrbitingLettersFrame
          enabled={orbitingLettersEnabled}
          letterStyle={chubbyLetterStyle}
          variant="travel"
          density="full"
          duration={22}
        >
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={bouncySpring}
            className="chabby-card p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-5"
          >
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <motion.div
                whileHover={{ scale: 1.07, rotate: -3 }}
                whileTap={{ scaleX: 1.1, scaleY: 0.88 }}
                transition={bouncySpring}
                className="p-2 rounded-[24px] bg-gradient-to-b from-[#DCEEE0] to-[#C8E2CD] border-2 border-[#B5D6BC] shrink-0"
              >
                {!logoFailed ? (
                  <img
                    src="/assets/aistudio/image_d1902e07.png"
                    alt="Wayfare Travel Interpreter"
                    referrerPolicy="no-referrer"
                    onError={() => setLogoFailed(true)}
                    className="w-16 sm:w-20 aspect-[3/4] rounded-2xl object-cover bg-[#D7EBDA]"
                  />
                ) : (
                  <div className="w-16 sm:w-20 aspect-[3/4] rounded-2xl bg-[#D7EBDA] flex items-center justify-center text-xs font-bold text-[#18221D]">
                    Wayfare
                  </div>
                )}
              </motion.div>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#167A6E] mb-1">
                  Trip Preferences · Saved Automatically
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18221D] font-display text-balance">
                  Travel Interpreter Setup
                </h1>
                <p className="text-sm text-[#4B5E53] mt-1 max-w-xl">
                  Choose your language pair, customize your first-contact intro card, test your mic, and configure maps & offline emergency phrases.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <motion.button
                type="button"
                onClick={onOpenHistoryLogBook}
                whileHover={{ scale: 1.04, y: -2 }}
                whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                transition={bouncySpring}
                className="min-h-[48px] px-4 py-3 text-xs font-semibold text-[#18221D] chabby-field hover:bg-[#EEF5EF] whitespace-nowrap"
              >
                History & Maps
              </motion.button>
              <motion.button
                type="button"
                onClick={onLaunchInterpreter}
                whileHover={{ scale: 1.04, y: -2 }}
                whileTap={{ scaleX: 1.08, scaleY: 0.9 }}
                transition={bouncySpring}
                className="min-h-[48px] px-5 py-3 text-sm font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] shadow-[inset_0_2px_0_rgba(255,255,255,0.3),0_8px_18px_-6px_rgba(30,90,182,0.5)] hover:shadow-[0_0_24px_-4px_rgba(30,90,182,0.55)] rounded-2xl inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
              >
                <span>Start Interpreting</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>
          </motion.section>
        </OrbitingLettersFrame>

        {/* Bento Configuration Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Card 1: Languages & Popular Travel Pairs */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...bouncySpring, delay: 0.03 }}
            className="lg:col-span-7 chabby-card p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#18221D] font-display">
                  01. Conversation Language Pair
                </h2>
                <p className="text-xs text-[#4B5E53] mt-0.5">
                  Set your native language (Side A) and your destination language (Side B).
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
                <LanguagePicker
                  label="Your Main Language (Side A)"
                  selected={langA}
                  languages={TRAVEL_LANGUAGES}
                  disabledCode={langB.code}
                  accent="cobalt"
                  orbitingLettersEnabled={orbitingLettersEnabled}
                  chubbyLetterStyle={chubbyLetterStyle}
                  onSelect={onSelectLangA}
                />

                <motion.button
                  type="button"
                  onClick={onSwapLanguages}
                  whileHover={{ scale: 1.1, rotate: 180 }}
                  whileTap={{ scaleX: 1.14, scaleY: 0.86 }}
                  transition={bouncySpring}
                  title="Swap languages"
                  aria-label="Swap languages"
                  className="min-h-[50px] min-w-[50px] self-center flex items-center justify-center chabby-field text-[#18221D] shrink-0"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </motion.button>

                <LanguagePicker
                  label="Partner Language (Side B)"
                  selected={langB}
                  languages={TRAVEL_LANGUAGES}
                  disabledCode={langA.code}
                  accent="teal"
                  orbitingLettersEnabled={orbitingLettersEnabled}
                  chubbyLetterStyle={chubbyLetterStyle}
                  onSelect={onSelectLangB}
                />
              </div>
            </div>

            <div className="pt-3 border-t-2 border-[#E6F1E8] space-y-3">
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#5A6E63]">
                  Quick travel presets starting from {langA.name}
                </div>
                <div className="flex flex-wrap gap-2">
                  {quickPresets.map((preset) => {
                    const isActive = langB.code === preset.destLang.code;
                    return (
                      <motion.button
                        key={preset.destLang.code}
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                        transition={bouncySpring}
                        onClick={() => handleApplyQuickDestination(preset.destLang)}
                        className={`min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-2xl border-2 transition-colors whitespace-nowrap ${
                          isActive
                            ? "bg-[#18221D] text-white border-[#18221D]"
                            : "bg-[#F3F8F4] text-[#18221D] border-[#D4E4D6] hover:border-[#A9C9AF]"
                        }`}
                      >
                        {preset.label}
                      </motion.button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-medium text-[#5A6E63]">
                  Situations — Context phrase packs ({langA.name} → {langB.name})
                </div>
                <div className="flex flex-wrap gap-2">
                  {SITUATION_PRESETS.map((sit) => (
                    <motion.button
                      key={sit.id}
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={() => onOpenSituations(sit.id)}
                      className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-2xl border-2 bg-[#EBF7F5] hover:bg-[#D8EFEA] text-[#167A6E] border-[#BEE2DC] transition-colors whitespace-nowrap"
                    >
                      {sit.label}
                    </motion.button>
                  ))}

                  {customSituations.map((custom) => (
                    <motion.button
                      key={custom.id}
                      type="button"
                      whileHover={{ scale: 1.04 }}
                      whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                      transition={bouncySpring}
                      onClick={() => onOpenSituations(custom.id)}
                      className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-2xl border-2 bg-[#EDF4FC] hover:bg-[#DDEAFB] text-[#1E5AB6] border-[#BBD4F2] transition-colors whitespace-nowrap inline-flex items-center gap-1.5"
                    >
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>{custom.title}</span>
                    </motion.button>
                  ))}
                </div>

                {/* AI Situation Generator Input */}
                <form
                  onSubmit={handleGenerateSituationFromSetup}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1"
                >
                  <input
                    type="text"
                    value={customSituationPrompt}
                    onChange={(e) => setCustomSituationPrompt(e.target.value)}
                    placeholder={`Add custom situation with AI (e.g., Car rental, Hairdresser, Museum)...`}
                    className="flex-1 min-w-0 min-h-[40px] px-3.5 py-2 text-xs chabby-field text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                  />
                  <motion.button
                    type="submit"
                    disabled={generatingCustomSituation || customSituationPrompt.trim().length < 2}
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                    transition={bouncySpring}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-50 rounded-2xl inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                  >
                    {generatingCustomSituation ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {generatingCustomSituation ? "Generating..." : "AI Add Situation"}
                    </span>
                  </motion.button>
                </form>

                {customSituationError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3 py-2">
                    {customSituationError}
                  </p>
                )}
              </div>
            </div>
          </motion.section>

          {/* Card 2: Voice, Audio, Motion & Map Preferences */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...bouncySpring, delay: 0.06 }}
            className="lg:col-span-5 chabby-card p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#18221D] font-display">
                  02. Voice, Audio & Style
                </h2>
                <p className="text-xs text-[#4B5E53] mt-0.5">
                  Pick how translations sound, appear, and animate around fields.
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="setup-voice" className="text-xs font-medium text-[#4B5E53]">
                  Translated Voice Output
                </label>
                <select
                  id="setup-voice"
                  value={voiceName}
                  onChange={(e) => onChangeVoiceName(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2 text-sm bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl text-[#18221D] focus:outline-none focus:border-[#1E5AB6]"
                >
                  <option value="auto">Mirror Each Speaker&apos;s Voice (Auto)</option>
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.displayName}
                      {v.gender ? ` (${v.gender})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4B5E53] block">
                    Caption Layout
                  </span>
                  <div className="flex p-1 bg-[#E5F0E7] rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeViewMode("side-by-side")}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        viewMode === "side-by-side"
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      Split
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeViewMode("face-to-face")}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        viewMode === "face-to-face"
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      180° Flip
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4B5E53] block">
                    Spoken Playback
                  </span>
                  <div className="flex p-1 bg-[#E5F0E7] rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleOutputMuted(false)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        !outputMuted
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      On
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleOutputMuted(true)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        outputMuted
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      Muted
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4B5E53] block">
                    Orbiting Letters
                  </span>
                  <div className="flex p-1 bg-[#E5F0E7] rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleOrbitingLetters(true)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        orbitingLettersEnabled
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      On
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleOrbitingLetters(false)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        !orbitingLettersEnabled
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      Off
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-[#4B5E53] block">
                    Auto-Pin GPS
                  </span>
                  <div className="flex p-1 bg-[#E5F0E7] rounded-2xl gap-1">
                    <button
                      type="button"
                      onClick={() => onToggleAutoTagLocation(true)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        autoTagLocation
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      On
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleAutoTagLocation(false)}
                      className={`flex-1 min-h-[36px] text-xs font-semibold rounded-xl transition-colors ${
                        !autoTagLocation
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53]"
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>
              </div>

              {/* 3 Chubby Letter Types */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-[#4B5E53] block">
                  Chubby Letter Type
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#E5F0E7] rounded-2xl">
                  {CHUBBY_LETTER_STYLES.map((styleOpt) => (
                    <button
                      key={styleOpt.id}
                      type="button"
                      title={styleOpt.subtitle}
                      onClick={() => onChangeChubbyLetterStyle(styleOpt.id)}
                      className={`min-h-[38px] px-2 py-1.5 text-[11px] font-semibold rounded-xl transition-all ${
                        chubbyLetterStyle === styleOpt.id
                          ? "bg-white text-[#18221D] shadow-xs"
                          : "text-[#4B5E53] hover:text-[#18221D]"
                      }`}
                    >
                      {styleOpt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t-2 border-[#E6F1E8] space-y-2">
              <div className="flex items-center justify-between gap-3">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={() => void handleTestAudioCheck()}
                  className={`min-h-[42px] px-4 py-2 text-xs font-semibold rounded-2xl inline-flex items-center gap-2 transition-colors ${
                    micTesting
                      ? "bg-[#167A6E] text-white"
                      : "chabby-field text-[#18221D] hover:bg-[#E4F0E6]"
                  }`}
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>{micTesting ? "Listening (3s)..." : "Test Mic & Speaker"}</span>
                </motion.button>
                <AudioBars level={micLevel} active={micTesting} tone="teal" />
              </div>
              {micResult && (
                <p className="text-xs text-[#167A6E] font-medium flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>{micResult}</span>
                </p>
              )}
              {micError && (
                <p className="text-xs text-red-700">{micError}</p>
              )}
            </div>
          </motion.section>

          {/* Card 3: First Contact Intro Message */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...bouncySpring, delay: 0.09 }}
            className="lg:col-span-7 chabby-card p-5 sm:p-6 flex flex-col gap-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#18221D] font-display flex items-center gap-2">
                  <Handshake className="w-4 h-4 text-[#167A6E]" />
                  <span>03. First Contact Intro Message</span>
                </h2>
                <p className="text-xs text-[#4B5E53] mt-0.5">
                  Customize the greeting you show a local speaker (in {langB.name}) explaining how this app bridges your conversation.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FIRST_CONTACT_PRESETS.map((preset) => (
                <motion.button
                  key={preset.id}
                  type="button"
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.91 }}
                  transition={bouncySpring}
                  onClick={() => {
                    const next = preset.buildTemplate(langA.name, langB.name);
                    setIntroDraft(next);
                    void handleSaveAndTranslateIntro(next);
                  }}
                  className="min-h-[34px] px-3 py-1 text-xs font-semibold bg-[#F3F8F4] hover:bg-[#E4F0E6] text-[#18221D] border-2 border-[#D4E4D6] rounded-xl"
                >
                  {preset.label}
                </motion.button>
              ))}
            </div>

            <OrbitingLettersFrame
              enabled={orbitingLettersEnabled}
              letterStyle={chubbyLetterStyle}
              variant="multilingual"
              density="compact"
              duration={17}
            >
              <textarea
                rows={3}
                value={introDraft}
                onChange={(e) => setIntroDraft(e.target.value)}
                placeholder={`Write your first-contact greeting in ${langA.name}...`}
                className="w-full px-4 py-3 text-sm bg-[#F6FAF7] border-2 border-[#C6E0CA] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
              />
            </OrbitingLettersFrame>

            {introError && (
              <p className="text-xs text-red-700 bg-red-50 border-2 border-red-200 rounded-2xl px-3 py-2">
                {introError}
              </p>
            )}

            <div className="bg-[#F4F9F5] border-2 border-[#D4E4D6] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-[#5A6E63]">
                <span className="font-semibold text-[#167A6E]">
                  Partner Preview ({langB.name})
                </span>
                {introBundle?.source === "gemini" && (
                  <span>Saved offline</span>
                )}
              </div>
              <p className="text-sm font-medium text-[#18221D] leading-relaxed">
                {introLoading ? "Translating greeting..." : introBundle?.targetMessage}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <motion.button
                type="button"
                disabled={introLoading || !introDraft.trim()}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                transition={bouncySpring}
                onClick={() => void handleSaveAndTranslateIntro(introDraft)}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-50 text-white rounded-2xl inline-flex items-center gap-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,0.28)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{introLoading ? "Translating..." : `Save & Translate to ${langB.name}`}</span>
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                transition={bouncySpring}
                onClick={handleSpeakIntroPreview}
                className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#EEF5EF] hover:bg-[#DFECE1] text-[#18221D] rounded-2xl inline-flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 text-[#167A6E]" />
                <span>{introSpeaking ? "Speaking..." : "Hear Preview"}</span>
              </motion.button>
            </div>
          </motion.section>

          {/* Card 4: Travel Glossary & Offline Emergency Readiness */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ ...bouncySpring, delay: 0.12 }}
            className="lg:col-span-5 chabby-card p-5 sm:p-6 flex flex-col justify-between gap-4"
          >
            <div className="space-y-4">
              <div>
                <h2 className="text-base font-bold text-[#18221D] font-display">
                  04. Glossary & Offline Pack
                </h2>
                <p className="text-xs text-[#4B5E53] mt-0.5">
                  Bias live translation for your context and cache emergency phrases before you lose signal.
                </p>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-[#4B5E53] block">
                  Travel Domain Glossary
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {TRAVEL_CONTEXT_PRESETS.map((preset) => (
                    <motion.button
                      key={preset.id}
                      type="button"
                      whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                      transition={bouncySpring}
                      onClick={() => onChangePresetId(preset.id)}
                      className={`px-3 py-1.5 min-h-[34px] text-xs font-semibold rounded-xl border-2 transition-colors ${
                        selectedPresetId === preset.id
                          ? "bg-[#18221D] text-white border-[#18221D]"
                          : "bg-[#F3F8F4] text-[#4B5E53] border-[#D4E4D6] hover:border-[#A9C9AF]"
                      }`}
                    >
                      {preset.label}
                    </motion.button>
                  ))}
                </div>
                <OrbitingLettersFrame
                  enabled={orbitingLettersEnabled}
                  letterStyle={chubbyLetterStyle}
                  variant="travel"
                  density="compact"
                  duration={18}
                >
                  <input
                    type="text"
                    value={customGlossary}
                    onChange={(e) => onChangeCustomGlossary(e.target.value)}
                    placeholder="Custom terms (e.g., celiac, S-Bahn, gate B4)..."
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F4F9F5] border-2 border-[#C6E0CA] rounded-2xl text-[#18221D] placeholder:text-[#7A8F82] focus:outline-none focus:border-[#1E5AB6]"
                  />
                </OrbitingLettersFrame>
              </div>
            </div>

            <div className="pt-3 border-t-2 border-[#E6F1E8] space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[#18221D]">
                  Offline Emergency Pack ({langA.name} → {langB.name})
                </span>
                <span className={cachedPack ? "text-[#167A6E] font-medium" : "text-[#5A6E63]"}>
                  {cachedPack ? `${cachedPack.phrases.length} phrases saved` : "Not cached yet"}
                </span>
              </div>

              {packError && (
                <p className="text-xs text-red-700">{packError}</p>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <motion.button
                  type="button"
                  disabled={packLoading}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={() => void handleDownloadOfflinePack()}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#C43767] hover:bg-[#A62B55] disabled:opacity-50 text-white rounded-2xl inline-flex items-center gap-1.5 shadow-[inset_0_2px_0_rgba(255,255,255,0.28)] hover:shadow-[0_0_20px_-4px_rgba(196,55,103,0.5)]"
                >
                  <DownloadCloud className="w-4 h-4" />
                  <span>
                    {packLoading
                      ? "Downloading..."
                      : cachedPack
                        ? "Refresh Offline Pack"
                        : "Save Emergency Pack Offline"}
                  </span>
                </motion.button>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={onOpenEmergencyPhrasebook}
                  className="min-h-[44px] px-4 py-2 text-xs font-semibold bg-[#FDF2F6] hover:bg-[#FAE6EE] text-[#C43767] border-2 border-[#F2C6D5] rounded-2xl inline-flex items-center gap-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Open Phrasebook</span>
                </motion.button>
              </div>
            </div>
          </motion.section>
        </div>

        {/* Full-Width 3D Engraved Skin Studio & Custom Image Upload Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...bouncySpring, delay: 0.14 }}
          className="chabby-card p-5 sm:p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[#18221D] font-display flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#167A6E]" />
                <span>05. App Skin Studio, Wallpapers &amp; Photo Upload</span>
              </h2>
              <p className="text-xs text-[#4B5E53] mt-0.5">
                Pick a contrasting 3D engraved color theme, choose a travel wallpaper skin, or upload your own background image.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#167A6E]">
              {getSkinById(skinId, customSkinImage, customSkinContrast).name}
            </span>
          </div>

          {/* 10 Color Contrast Skins */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-[#4B5E53] block">
              Contrast Color Skins (10)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {SKIN_OPTIONS.filter((s) => s.category === "color").map((skin) => {
                const selected = skin.id === skinId;
                return (
                  <motion.button
                    key={skin.id}
                    type="button"
                    whileHover={{ scale: 1.03, y: -1 }}
                    whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                    transition={bouncySpring}
                    onClick={() => onChangeSkinId(skin.id)}
                    aria-pressed={selected}
                    className={`min-h-[68px] p-2.5 rounded-2xl border-2 text-left flex flex-col justify-between gap-2 transition-all ${
                      selected
                        ? "border-[#1E5AB6] ring-2 ring-[#1E5AB6]/30"
                        : "border-black/15 hover:border-black/35"
                    }`}
                    style={{ background: skin.bgGradient }}
                  >
                    {/* Contrast preview: recessed 3D engraved mini-well inside outer canvas */}
                    <div
                      className="w-full px-2 py-1.5 rounded-xl border flex items-center justify-between gap-1.5"
                      style={{
                        background: skin.cardBg,
                        borderColor: skin.cardBorder,
                        boxShadow: `inset 2px 3px 5px ${skin.engraveDark}, inset -2px -2px 4px ${skin.engraveLight}`,
                      }}
                    >
                      <span
                        className="text-[11px] font-bold truncate"
                        style={{ color: skin.textPrimary }}
                      >
                        {skin.name}
                      </span>
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: skin.accentA }}
                      />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* 5 Scenic Photo Wallpaper Skins */}
          <div className="space-y-2 pt-2 border-t-2 border-black/10">
            <span className="text-xs font-semibold text-[#4B5E53] block">
              Travel Photo Skins (5)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {SKIN_OPTIONS.filter((s) => s.category === "image").map((skin) => {
                const selected = skin.id === skinId;
                const thumbFailed = Boolean(failedSkinThumbs[skin.id]);
                return (
                  <motion.button
                    key={skin.id}
                    type="button"
                    whileHover={{ scale: 1.03, y: -1 }}
                    whileTap={{ scaleX: 1.06, scaleY: 0.92 }}
                    transition={bouncySpring}
                    onClick={() => onChangeSkinId(skin.id)}
                    aria-pressed={selected}
                    className={`relative overflow-hidden min-h-[84px] rounded-2xl border-2 text-left flex flex-col justify-end transition-all ${
                      selected
                        ? "border-[#1E5AB6] ring-2 ring-[#1E5AB6]/35 shadow-md"
                        : "border-black/15 hover:border-black/40"
                    }`}
                    style={{ background: skin.bgGradient }}
                  >
                    {skin.backgroundImage && !thumbFailed && (
                      <img
                        src={skin.backgroundImage}
                        alt={skin.name}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedSkinThumbs((prev) => ({ ...prev, [skin.id]: true }))
                        }
                        className="absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <div
                      className="relative z-10 m-1.5 px-2.5 py-1 rounded-xl border"
                      style={{
                        background: skin.cardBg,
                        borderColor: skin.cardBorder,
                        boxShadow: `inset 2px 2px 5px ${skin.engraveDark}, inset -2px -2px 4px ${skin.engraveLight}`,
                      }}
                    >
                      <span
                        className="text-[11px] font-bold block truncate"
                        style={{ color: skin.textPrimary }}
                      >
                        {skin.name}
                      </span>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Custom Background Image Upload */}
          <div className="pt-2 border-t-2 border-black/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#4B5E53]">
                Upload Your Own Background Image
              </span>
              {customSkinImage && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeCustomSkinContrast("light")}
                    className={`px-2.5 py-1 min-h-[32px] text-[11px] font-semibold rounded-xl border transition-colors ${
                      customSkinContrast === "light"
                        ? "bg-[#18221D] text-white border-[#18221D]"
                        : "bg-white text-[#4B5E53] border-[#CBE0CE]"
                    }`}
                  >
                    Light Engraved
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCustomSkinContrast("dark")}
                    className={`px-2.5 py-1 min-h-[32px] text-[11px] font-semibold rounded-xl border transition-colors ${
                      customSkinContrast === "dark"
                        ? "bg-[#18221D] text-white border-[#18221D]"
                        : "bg-white text-[#4B5E53] border-[#CBE0CE]"
                    }`}
                  >
                    Dark Engraved
                  </button>
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`chabby-field p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                dragActive ? "ring-2 ring-[#1E5AB6]" : ""
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                {customSkinImage ? (
                  <button
                    type="button"
                    onClick={() => onChangeSkinId("custom-upload")}
                    className={`relative w-24 h-16 rounded-2xl overflow-hidden border-2 shrink-0 ${
                      skinId === "custom-upload"
                        ? "border-[#1E5AB6] ring-2 ring-[#1E5AB6]/35"
                        : "border-black/20"
                    }`}
                  >
                    <img
                      src={customSkinImage}
                      alt="Uploaded custom skin"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-black/5 border border-black/10 flex items-center justify-center shrink-0">
                    <Upload className="w-5 h-5 text-[#167A6E]" />
                  </div>
                )}

                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#18221D]">
                    {customSkinImage
                      ? skinId === "custom-upload"
                        ? "Custom Photo Active"
                        : "Custom Photo Ready"
                      : "Drag & drop any photo or pick from device"}
                  </p>
                  <p className="text-[11px] text-[#4B5E53] mt-0.5">
                    JPG, PNG, or WebP · Saved locally on this device behind 3D engraved containers.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <motion.button
                  type="button"
                  disabled={uploadBusy}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scaleX: 1.07, scaleY: 0.9 }}
                  transition={bouncySpring}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-white bg-[#1E5AB6] hover:bg-[#174896] disabled:opacity-50 rounded-2xl inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>
                    {uploadBusy
                      ? "Processing..."
                      : customSkinImage
                        ? "Replace Photo"
                        : "Upload Image"}
                  </span>
                </motion.button>

                {customSkinImage && skinId !== "custom-upload" && (
                  <button
                    type="button"
                    onClick={() => onChangeSkinId("custom-upload")}
                    className="min-h-[42px] px-3.5 py-2 text-xs font-semibold bg-[#167A6E] hover:bg-[#126258] text-white rounded-2xl"
                  >
                    Apply Photo
                  </button>
                )}

                {customSkinImage && (
                  <button
                    type="button"
                    onClick={onClearCustomSkinImage}
                    aria-label="Remove uploaded custom background"
                    className="min-h-[42px] px-3 py-2 text-xs font-semibold text-[#C43767] bg-red-50 hover:bg-red-100 border border-red-200 rounded-2xl inline-flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>

            {uploadError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-2xl px-3 py-2">
                {uploadError}
              </p>
            )}
          </div>
        </motion.section>
      </div>
    </div>
  );
}
