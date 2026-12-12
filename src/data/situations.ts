import type { LanguageOption } from "./languages";

export type SituationId = "restaurant" | "hotel" | "transit" | "shopping" | "pharmacy";

export interface SituationPhraseItem {
  id: string;
  sourceText: string;
  targetText: string;
  pronunciation?: string;
}

export interface SituationDefinition {
  id: SituationId;
  label: string;
  glossaryPresetId: string;
  subtitle: string;
  basePhrases: Array<{ id: string; english: string; italian: string }>;
}

export interface TranslatedSituationBundle {
  situationId: SituationId;
  sourceLangCode: string;
  targetLangCode: string;
  phrases: SituationPhraseItem[];
  source: "gemini" | "baseline";
}

export const SITUATION_PRESETS: SituationDefinition[] = [
  {
    id: "restaurant",
    label: "Restaurant & Café",
    glossaryPresetId: "dining",
    subtitle: "Ordering, allergies, vegetarian needs & asking for the restroom",
    basePhrases: [
      {
        id: "rest-1",
        english: "Hello, a table for two please.",
        italian: "Buongiorno, un tavolo per due per favore.",
      },
      {
        id: "rest-2",
        english: "I am vegetarian. Which dishes have no meat or fish?",
        italian: "Sono vegetariana. Quali piatti non contengono carne né pesce?",
      },
      {
        id: "rest-3",
        english: "Excuse me waiter, could you please show me where the restroom is?",
        italian: "Mi scusi cameriere, mi può indicare dov'è il bagno per favore?",
      },
      {
        id: "rest-4",
        english: "I have a food allergy — does this dish contain nuts, dairy, or gluten?",
        italian: "Ho un'allergia alimentare — questo piatto contiene noci, latticini o glutine?",
      },
      {
        id: "rest-5",
        english: "Could we have still water and the bill when you have a moment, please?",
        italian: "Possiamo avere acqua naturale e il conto quando può, per favore?",
      },
    ],
  },
  {
    id: "hotel",
    label: "Hotel & Check-In",
    glossaryPresetId: "transit",
    subtitle: "Reservation, Wi-Fi, luggage storage & check-out times",
    basePhrases: [
      {
        id: "hotel-1",
        english: "Hello, I have a reservation under my name.",
        italian: "Buongiorno, ho una prenotazione a mio nome.",
      },
      {
        id: "hotel-2",
        english: "What time is check-out, and is breakfast included?",
        italian: "A che ora è il check-out e la colazione è inclusa?",
      },
      {
        id: "hotel-3",
        english: "Could you please share the Wi-Fi password?",
        italian: "Potrebbe darmi la password del Wi-Fi, per favore?",
      },
      {
        id: "hotel-4",
        english: "May we leave our luggage here for a few hours after check-out?",
        italian: "Possiamo lasciare i bagagli qui per qualche ora dopo il check-out?",
      },
    ],
  },
  {
    id: "transit",
    label: "Transit & Tickets",
    glossaryPresetId: "transit",
    subtitle: "Platforms, train stops, directions & taxis",
    basePhrases: [
      {
        id: "trans-1",
        english: "Excuse me, which platform does this train leave from?",
        italian: "Mi scusi, da quale binario parte questo treno?",
      },
      {
        id: "trans-2",
        english: "Does this train stop at the central station?",
        italian: "Questo treno ferma alla stazione centrale?",
      },
      {
        id: "trans-3",
        english: "Could you show me on the map where we are right now?",
        italian: "Potrebbe indicarmi sulla mappa dove ci troviamo adesso?",
      },
      {
        id: "trans-4",
        english: "Where can I buy a ticket or find a taxi?",
        italian: "Dove posso comprare un biglietto o trovare un taxi?",
      },
    ],
  },
  {
    id: "shopping",
    label: "Shops & Markets",
    glossaryPresetId: "general",
    subtitle: "Prices, card payments, sizes & receipts",
    basePhrases: [
      {
        id: "shop-1",
        english: "Excuse me, how much does this cost?",
        italian: "Mi scusi, quanto costa questo?",
      },
      {
        id: "shop-2",
        english: "Can I pay by credit card, or only cash?",
        italian: "Posso pagare con la carta o solo in contanti?",
      },
      {
        id: "shop-3",
        english: "Do you have this in another size or color?",
        italian: "Ce l'ha in un'altra taglia o colore?",
      },
      {
        id: "shop-4",
        english: "Just looking for now, thank you very much!",
        italian: "Sto solo guardando per ora, grazie mille!",
      },
    ],
  },
  {
    id: "pharmacy",
    label: "Pharmacy & Help",
    glossaryPresetId: "medical",
    subtitle: "Common remedies, dosage instructions & asking to speak slowly",
    basePhrases: [
      {
        id: "pharm-1",
        english: "I need something mild for a headache or fever.",
        italian: "Avrei bisogno di qualcosa per il mal di testa o la febbre.",
      },
      {
        id: "pharm-2",
        english: "How many times a day should I take this?",
        italian: "Quante volte al giorno devo prenderlo?",
      },
      {
        id: "pharm-3",
        english: "Could you please speak a little slower or write it down?",
        italian: "Potrebbe parlare un po' più lentamente o scriverlo, per favore?",
      },
      {
        id: "pharm-4",
        english: "Is there a doctor or clinic nearby?",
        italian: "C'è un medico o una clinica qui vicino?",
      },
    ],
  },
];

export interface CustomSituationPack {
  id: string;
  title: string;
  subtitle: string;
  prompt: string;
  glossaryHint: string;
  sourceLangCode: string;
  targetLangCode: string;
  phrases: SituationPhraseItem[];
  createdAt: number;
  source: "gemini";
}

export type AnySituationId = SituationId | string;

const SITUATION_STORAGE_PREFIX = "wayfare_situation_v1_";
const CUSTOM_SITUATIONS_STORAGE_KEY = "wayfare_custom_situations_v1";

export function getSituationBaseline(
  situationId: SituationId,
  langA: LanguageOption,
  langB: LanguageOption
): TranslatedSituationBundle {
  const def = SITUATION_PRESETS.find((s) => s.id === situationId) ?? SITUATION_PRESETS[0];
  return {
    situationId: def.id,
    sourceLangCode: langA.code,
    targetLangCode: langB.code,
    source: "baseline",
    phrases: def.basePhrases.map((p) => ({
      id: p.id,
      sourceText: langA.code === "it" ? p.italian : p.english,
      targetText: langB.code === "it" ? p.italian : p.english,
    })),
  };
}

export function loadCachedSituation(
  situationId: SituationId,
  sourceCode: string,
  targetCode: string
): TranslatedSituationBundle | null {
  try {
    const raw = localStorage.getItem(
      `${SITUATION_STORAGE_PREFIX}${situationId}_${sourceCode}_${targetCode}`
    );
    if (!raw) return null;
    return JSON.parse(raw) as TranslatedSituationBundle;
  } catch {
    return null;
  }
}

export function saveCachedSituation(bundle: TranslatedSituationBundle): void {
  try {
    localStorage.setItem(
      `${SITUATION_STORAGE_PREFIX}${bundle.situationId}_${bundle.sourceLangCode}_${bundle.targetLangCode}`,
      JSON.stringify(bundle)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomSituations(): CustomSituationPack[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SITUATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CustomSituationPack[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomSituations(packs: CustomSituationPack[]): void {
  try {
    localStorage.setItem(CUSTOM_SITUATIONS_STORAGE_KEY, JSON.stringify(packs.slice(0, 12)));
  } catch {
    // Ignore storage quota errors
  }
}

export async function requestCustomSituationPack(
  prompt: string,
  sourceLang: LanguageOption,
  targetLang: LanguageOption
): Promise<CustomSituationPack> {
  const res = await fetch("/api/situations/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt,
      sourceLang: { code: sourceLang.code, name: sourceLang.name },
      targetLang: { code: targetLang.code, name: targetLang.name },
    }),
  });
  const data = (await res.json()) as CustomSituationPack & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Unable to generate custom situation phrases.");
  }
  return data;
}
