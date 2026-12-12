export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  region?: string;
}

export interface VoiceOption {
  id: string;
  displayName: string;
  description?: string;
  gender?: string;
  accent?: string;
}

export interface TravelContextPreset {
  id: string;
  label: string;
  glossary: string;
}

export type ActiveSide = "A" | "B" | null;
export type ViewLayoutMode = "side-by-side" | "face-to-face";

export interface TranslationTurn {
  id: string;
  speakerSide: "A" | "B";
  sourceLangCode: string;
  targetLangCode: string;
  sourceText: string;
  translatedText: string;
  audioChunks: string[];
  timestamp: number;
}

export interface LiveDraftTurn {
  speakerSide: "A" | "B";
  sourceLangCode: string;
  targetLangCode: string;
  sourceText: string;
  translatedText: string;
  audioChunks: string[];
}

export const TRAVEL_LANGUAGES: LanguageOption[] = [
  { code: "en", name: "English", nativeName: "English", region: "Global" },
  { code: "es", name: "Spanish", nativeName: "Español", region: "Spain & LatAm" },
  { code: "ja", name: "Japanese", nativeName: "日本語", region: "Japan" },
  { code: "fr", name: "French", nativeName: "Français", region: "France & Canada" },
  { code: "it", name: "Italian", nativeName: "Italiano", region: "Italy" },
  { code: "de", name: "German", nativeName: "Deutsch", region: "DACH" },
  { code: "pt", name: "Portuguese", nativeName: "Português", region: "Brazil & Portugal" },
  { code: "ko", name: "Korean", nativeName: "한국어", region: "South Korea" },
  { code: "zh", name: "Mandarin Chinese", nativeName: "中文 (普通话)", region: "China & Taiwan" },
  { code: "ar", name: "Arabic", nativeName: "العربية", region: "Middle East & North Africa" },
  { code: "th", name: "Thai", nativeName: "ไทย", region: "Thailand" },
  { code: "vi", name: "Vietnamese", nativeName: "Tiếng Việt", region: "Vietnam" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी", region: "India" },
  { code: "tr", name: "Turkish", nativeName: "Türkçe", region: "Türkiye" },
  { code: "nl", name: "Dutch", nativeName: "Nederlands", region: "Netherlands & Belgium" },
  { code: "el", name: "Greek", nativeName: "Ελληνικά", region: "Greece" },
  { code: "pl", name: "Polish", nativeName: "Polski", region: "Poland" },
  { code: "sv", name: "Swedish", nativeName: "Svenska", region: "Sweden" },
  { code: "no", name: "Norwegian", nativeName: "Norsk", region: "Norway" },
  { code: "da", name: "Danish", nativeName: "Dansk", region: "Denmark" },
  { code: "fi", name: "Finnish", nativeName: "Suomi", region: "Finland" },
  { code: "cs", name: "Czech", nativeName: "Čeština", region: "Czechia" },
  { code: "hu", name: "Hungarian", nativeName: "Magyar", region: "Hungary" },
  { code: "ro", name: "Romanian", nativeName: "Română", region: "Romania" },
  { code: "uk", name: "Ukrainian", nativeName: "Українська", region: "Ukraine" },
  { code: "ru", name: "Russian", nativeName: "Русский", region: "Eastern Europe" },
  { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia", region: "Indonesia" },
  { code: "ms", name: "Malay", nativeName: "Bahasa Melayu", region: "Malaysia" },
  { code: "tl", name: "Filipino", nativeName: "Tagalog", region: "Philippines" },
  { code: "he", name: "Hebrew", nativeName: "עברית", region: "Israel" },
  { code: "sw", name: "Swahili", nativeName: "Kiswahili", region: "East Africa" },
  { code: "hr", name: "Croatian", nativeName: "Hrvatski", region: "Croatia" },
  { code: "ca", name: "Catalan", nativeName: "Català", region: "Catalonia" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা", region: "Bangladesh & India" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்", region: "India & Sri Lanka" },
  { code: "ur", name: "Urdu", nativeName: "اردو", region: "Pakistan" },
];

export const TRAVEL_CONTEXT_PRESETS: TravelContextPreset[] = [
  { id: "general", label: "General Travel", glossary: "" },
  {
    id: "dining",
    label: "Dining & Allergies",
    glossary: "dietary restrictions, food allergy, gluten-free, peanuts, shellfish, vegetarian, bill, tip, reservation",
  },
  {
    id: "transit",
    label: "Transit & Hotel",
    glossary: "platform, boarding pass, express train, check-in, check-out, luggage storage, keycard, taxi meter",
  },
  {
    id: "medical",
    label: "Pharmacy & Care",
    glossary: "prescription, dosage, pain reliever, fever, clinic, insurance, pharmacist, allergic reaction",
  },
];
