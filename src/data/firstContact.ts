import type { LanguageOption } from "./languages";

export interface FirstContactBundle {
  sourceLangCode: string;
  targetLangCode: string;
  sourceLangName: string;
  targetLangName: string;
  sourceMessage: string;
  targetMessage: string;
  pronunciation: string;
  generatedAt: number;
  source: "gemini" | "offline-baseline";
}

export interface FirstContactPreset {
  id: string;
  label: string;
  buildTemplate: (sourceLangName: string, targetLangName: string) => string;
}

export const FIRST_CONTACT_PRESETS: FirstContactPreset[] = [
  {
    id: "general",
    label: "General Introduction",
    buildTemplate: (src, tgt) =>
      `Hello! I speak ${src} and I cannot speak ${tgt}. I am using this live translation app so we can communicate easily. Please speak naturally into the microphone when it is your turn, and you will hear and read my reply in ${tgt}.`,
  },
  {
    id: "directions",
    label: "Asking for Help / Transit",
    buildTemplate: (src, tgt) =>
      `Excuse me, I speak ${src} and don't speak ${tgt}. Could you help me for a moment using this translation app? Just speak clearly into the phone and it will translate between us automatically.`,
  },
  {
    id: "service",
    label: "Hotel / Shop / Dining",
    buildTemplate: (src, tgt) =>
      `Hi! I only speak ${src}, not ${tgt}. I am using a real-time translator on my screen so we can talk comfortably—feel free to reply normally in ${tgt}!`,
  },
];

const STORAGE_PREFIX = "wayfare_first_contact_v1:";

export function loadSavedFirstContact(
  sourceCode: string,
  targetCode: string
): FirstContactBundle | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${sourceCode}__${targetCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FirstContactBundle;
    if (!parsed?.targetMessage || !parsed?.sourceMessage) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveFirstContact(bundle: FirstContactBundle): void {
  try {
    localStorage.setItem(
      `${STORAGE_PREFIX}${bundle.sourceLangCode}__${bundle.targetLangCode}`,
      JSON.stringify(bundle)
    );
  } catch {
    // Ignore storage errors
  }
}

const OFFLINE_INTRO_BY_TARGET: Record<
  string,
  { text: (srcName: string) => string; pronunciation: string }
> = {
  de: {
    text: (src) =>
      `Hallo! Ich spreche ${src} und leider kein Deutsch. Ich benutze diese Live-Übersetzungs-App, damit wir uns verständigen können. Bitte sprechen Sie einfach normal ins Mikrofon, wenn Sie an der Reihe sind.`,
    pronunciation:
      "HAH-loh! ikh SHPREH-kheh ... oont LY-der kine doytsh. ikh beh-NOOT-seh DEE-zeh app...",
  },
  es: {
    text: (src) =>
      `¡Hola! Hablo ${src} y no hablo español. Uso esta aplicación de traducción en vivo para que podamos comunicarnos. Por favor, hable con naturalidad cuando sea su turno.`,
    pronunciation:
      "OH-lah! AH-bloh ... ee noh AH-bloh es-pah-NYOL. OO-soh ES-tah ah-plee-kah-SYON...",
  },
  fr: {
    text: (src) =>
      `Bonjour ! Je parle ${src} et je ne parle pas français. J'utilise cette application de traduction en direct pour que nous puissions communiquer. Parlez simplement naturellement quand c'est votre tour.`,
    pronunciation:
      "bohn-ZHOOR! zhuh parl ... ay zhuh nuh parl pah frahn-SEH...",
  },
  it: {
    text: (src) =>
      `Ciao! Parlo ${src} e non parlo italiano. Sto usando questa app di traduzione dal vivo per comunicare con lei. Può parlare normalmente quando è il suo turno.`,
    pronunciation:
      "CHOW! PAR-loh ... eh non PAR-loh ee-tah-LYAH-noh...",
  },
  ja: {
    text: (src) =>
      `こんにちは！私は${src}を話しますが、日本語が話せません。会話ができるようにこのリアルタイム翻訳アプリを使っています。順番が来たら、普段通りに話してください。`,
    pronunciation:
      "kon-ni-chi-wa! wa-ta-shi wa ... o ha-na-shi-ma-su ga, ni-hon-go ga ha-na-se-ma-sen.",
  },
  pt: {
    text: (src) =>
      `Olá! Eu falo ${src} e não falo português. Estou usando este aplicativo de tradução ao vivo para nos comunicarmos. Por favor, fale normalmente na sua vez.`,
    pronunciation:
      "oh-LAH! eh-oo FAH-loo ... ee nowm FAH-loo por-too-GAYS...",
  },
  ko: {
    text: (src) =>
      `안녕하세요! 저는 ${src}를 사용하며 한국어를 하지 못합니다. 서로 대화할 수 있도록 실시간 번역 앱을 사용하고 있습니다. 차례가 되면 편하게 말씀해 주세요.`,
    pronunciation:
      "an-nyeong-ha-se-yo! jeo-neun ... han-goo-geo-reul ha-ji mot-ham-ni-da.",
  },
  zh: {
    text: (src) =>
      `您好！我说${src}，不会说中文。我正在使用这个实时翻译应用与您交流。轮到您时，请自然地对着麦克风说话即可。`,
    pronunciation:
      "nin hao! wo shuo ..., bu hui shuo zhong-wen. wo zheng-zai shi-yong zhe-ge shi-shi fan-yi ying-yong.",
  },
  en: {
    text: (src) =>
      `Hello! I speak ${src} and I do not speak English well. I am using this live translation app so we can talk together—please speak naturally when it is your turn.`,
    pronunciation: "",
  },
};

export function getDefaultFirstContactBundle(
  langA: LanguageOption,
  langB: LanguageOption
): FirstContactBundle {
  const sourceMessage = FIRST_CONTACT_PRESETS[0].buildTemplate(langA.name, langB.name);
  const offlineTarget = OFFLINE_INTRO_BY_TARGET[langB.code];

  return {
    sourceLangCode: langA.code,
    targetLangCode: langB.code,
    sourceLangName: langA.name,
    targetLangName: langB.name,
    sourceMessage,
    targetMessage: offlineTarget
      ? offlineTarget.text(langA.name)
      : sourceMessage,
    pronunciation: offlineTarget?.pronunciation ?? "",
    generatedAt: Date.now(),
    source: "offline-baseline",
  };
}
