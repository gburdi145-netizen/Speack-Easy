import type { LanguageOption } from "./languages";

export type EmergencyCategory =
  | "medical"
  | "safety"
  | "documents"
  | "transit"
  | "essentials";

export type EmergencyUrgency = "critical" | "high" | "standard";

export interface EmergencyPhrase {
  id: string;
  category: EmergencyCategory;
  urgency: EmergencyUrgency;
  sourcePhrase: string;
  targetPhrase: string;
  pronunciation: string;
  contextNote: string;
}

export interface PhrasebookBundle {
  sourceLangCode: string;
  targetLangCode: string;
  sourceLangName: string;
  targetLangName: string;
  generatedAt: number;
  source: "gemini" | "offline-baseline";
  phrases: EmergencyPhrase[];
}

export const EMERGENCY_CATEGORIES: Array<{ id: EmergencyCategory | "all"; label: string }> = [
  { id: "all", label: "All Phrases" },
  { id: "medical", label: "Medical" },
  { id: "safety", label: "Police & Safety" },
  { id: "documents", label: "Documents" },
  { id: "transit", label: "Transit" },
  { id: "essentials", label: "Essentials" },
];

const STORAGE_PREFIX = "wayfare_emergency_phrasebook_v1:";

export function getPhrasebookStorageKey(sourceCode: string, targetCode: string): string {
  return `${STORAGE_PREFIX}${sourceCode}__${targetCode}`;
}

export function loadCachedPhrasebook(
  sourceCode: string,
  targetCode: string
): PhrasebookBundle | null {
  try {
    const raw = localStorage.getItem(getPhrasebookStorageKey(sourceCode, targetCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PhrasebookBundle;
    if (!Array.isArray(parsed?.phrases) || parsed.phrases.length === 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedPhrasebook(bundle: PhrasebookBundle): void {
  try {
    localStorage.setItem(
      getPhrasebookStorageKey(bundle.sourceLangCode, bundle.targetLangCode),
      JSON.stringify(bundle)
    );
  } catch {
    // Ignore storage quota errors
  }
}

interface BaselineEntry {
  text: string;
  pronunciation: string;
}

const BASELINE_TEMPLATES: Array<{
  id: string;
  category: EmergencyCategory;
  urgency: EmergencyUrgency;
  en: string;
  contextNote: string;
  translations: Record<string, BaselineEntry>;
}> = [
  {
    id: "base-med-1",
    category: "medical",
    urgency: "critical",
    en: "Please call an ambulance. I need a doctor immediately.",
    contextNote: "Use in acute medical emergencies",
    translations: {
      es: {
        text: "Por favor, llame a una ambulancia. Necesito un médico de inmediato.",
        pronunciation: "por fah-VOR, YAH-meh ah OO-nah ahm-boo-LAHN-syah. neh-seh-SEE-toh oon MEH-dee-koh deh een-meh-DYAH-toh",
      },
      ja: {
        text: "救急車を呼んでください。今すぐ医者が必要です。",
        pronunciation: "kyoo-kyoo-sha o yon-de ku-da-sai. i-ma su-gu i-sha ga hi-tsu-yoo desu",
      },
      fr: {
        text: "Appelez une ambulance s'il vous plaît. J'ai besoin d'un médecin tout de suite.",
        pronunciation: "ah-puh-LAY oon ahm-byoo-LAHNS seel voo play. zhay buh-ZWAHN duhn mayd-SAHN too duh sweet",
      },
      it: {
        text: "Per favore, chiami un'ambulanza. Ho bisogno subito di un medico.",
        pronunciation: "per fah-VOH-reh, KYAH-mee oon ahm-boo-LAHN-tsah. oh bee-ZOHN-yoh SOO-bee-toh dee oon MEH-dee-koh",
      },
      de: {
        text: "Bitte rufen Sie einen Krankenwagen. Ich brauche sofort einen Arzt.",
        pronunciation: "BIT-teh ROO-fen zee EYE-nen KRAHN-ken-vah-gen. ikh BROW-kheh zo-FORT EYE-nen artst",
      },
      pt: {
        text: "Por favor, chame uma ambulância. Preciso de um médico imediatamente.",
        pronunciation: "por fah-VOR, SHAH-mee OO-mah ahm-boo-LAHN-syah. preh-SEE-zoo dee oom MEH-jee-koo",
      },
      ko: {
        text: "구급차를 불러주세요. 지금 당장 의사가 필요합니다.",
        pronunciation: "goo-geup-cha-reul bool-leo-joo-se-yo. ji-geum dang-jang eui-sa-ga pil-yo-ham-ni-da",
      },
      zh: {
        text: "请叫救护车。我立刻需要看医生。",
        pronunciation: "qing jiao jiu-hu-che. wo li-ke xu-yao kan yi-sheng",
      },
    },
  },
  {
    id: "base-med-2",
    category: "medical",
    urgency: "critical",
    en: "I have a severe allergy. I cannot eat nuts, shellfish, or dairy.",
    contextNote: "Show to restaurant staff or paramedics",
    translations: {
      es: {
        text: "Tengo una alergia grave. No puedo comer frutos secos, mariscos ni lácteos.",
        pronunciation: "TEN-goh OO-nah ah-LER-hyah GRAH-veh. noh PWEH-doh koh-MER FROO-tohs SEH-kohs",
      },
      ja: {
        text: "重いアレルギーがあります。ナッツ、甲殻類、乳製品は食べられません。",
        pronunciation: "o-mo-i a-re-ru-gee ga a-ri-ma-su. nat-tsu, koo-ka-ku-rui, nyoo-sei-hin wa ta-be-ra-re-ma-sen",
      },
      fr: {
        text: "J'ai une allergie grave. Je ne peux pas manger de noix, de crustacés ni de produits laitiers.",
        pronunciation: "zhay oon ah-ler-ZHEE grahv. zhuh nuh puh pah mahn-ZHAY duh nwah",
      },
      it: {
        text: "Ho una grave allergia. Non posso mangiare frutta a guscio, crostacei o latticini.",
        pronunciation: "oh OO-nah GRAH-veh ah-ler-JEE-ah. non POHS-soh mahn-JAH-reh FROOT-tah ah GOO-shoh",
      },
      de: {
        text: "Ich habe eine schwere Allergie. Ich darf keine Nüsse, Schalentiere oder Milchprodukte essen.",
        pronunciation: "ikh HAH-beh EYE-neh SHVEH-reh ah-ler-GEE",
      },
      pt: {
        text: "Tenho uma alergia grave. Não posso comer nozes, frutos do mar nem laticínios.",
        pronunciation: "TEN-yoo OO-mah ah-ler-ZHEE-ah GRAH-vee",
      },
      ko: {
        text: "심한 알레르기가 있습니다. 견과류, 갑각류, 유제품을 먹을 수 없습니다.",
        pronunciation: "shim-han al-le-reu-gi-ga it-seum-ni-da",
      },
      zh: {
        text: "我有严重过敏。不能吃坚果、贝类或乳制品。",
        pronunciation: "wo you yan-zhong guo-min. bu neng chi jian-guo, bei-lei huo ru-zhi-pin",
      },
    },
  },
  {
    id: "base-safe-1",
    category: "safety",
    urgency: "critical",
    en: "Please help me. Call the police right away.",
    contextNote: "Immediate personal safety request",
    translations: {
      es: {
        text: "Por favor, ayúdeme. Llame a la policía ahora mismo.",
        pronunciation: "por fah-VOR, ah-YOO-deh-meh. YAH-meh ah lah poh-lee-SEE-ah ah-OH-rah MEES-moh",
      },
      ja: {
        text: "助けてください。すぐに警察を呼んでください。",
        pronunciation: "ta-su-ke-te ku-da-sai. su-gu ni kei-sa-tsu o yon-de ku-da-sai",
      },
      fr: {
        text: "Aidez-moi s'il vous plaît. Appelez la police tout de suite.",
        pronunciation: "eh-day-MWAH seel voo play. ah-puh-LAY lah poh-LEES too duh sweet",
      },
      it: {
        text: "Per favore, mi aiuti. Chiami subito la polizia.",
        pronunciation: "per fah-VOH-reh, mee ah-YOO-tee. KYAH-mee SOO-bee-toh lah poh-lee-TSEE-ah",
      },
      de: {
        text: "Bitte helfen Sie mir. Rufen Sie sofort die Polizei.",
        pronunciation: "BIT-teh HEL-fen zee meer. ROO-fen zee zo-FORT dee poh-lee-TSYE",
      },
      pt: {
        text: "Por favor, me ajude. Chame a polícia imediatamente.",
        pronunciation: "por fah-VOR, mee ah-ZHOO-jee. SHAH-mee ah poh-LEE-syah",
      },
      ko: {
        text: "도와주세요. 지금 바로 경찰을 불러주세요.",
        pronunciation: "do-wa-joo-se-yo. ji-geum ba-ro gyeong-chal-eul bool-leo-joo-se-yo",
      },
      zh: {
        text: "请帮帮我。请马上报警。",
        pronunciation: "qing bang-bang wo. qing ma-shang bao-jing",
      },
    },
  },
  {
    id: "base-doc-1",
    category: "documents",
    urgency: "high",
    en: "My passport and wallet were stolen. Where is the nearest police station?",
    contextNote: "Needed for embassy replacement and insurance report",
    translations: {
      es: {
        text: "Me robaron el pasaporte y la billetera. ¿Dónde está la comisaría más cercana?",
        pronunciation: "meh roh-BAH-rohn el pah-sah-POR-teh ee lah bee-yeh-TEH-rah",
      },
      ja: {
        text: "パスポートと財布を盗まれました。一番近い警察署はどこですか？",
        pronunciation: "pa-su-poo-to to sai-fu o nu-su-ma-re-ma-shi-ta. i-chi-ban chi-kai kei-sa-tsu-sho wa do-ko desu ka",
      },
      fr: {
        text: "On m'a volé mon passeport et mon portefeuille. Où est le commissariat le plus proche ?",
        pronunciation: "ohn mah voh-LAY mohn pahs-POR ay mohn port-FUH-yuh",
      },
      it: {
        text: "Mi hanno rubato il passaporto e il portafoglio. Dov'è la stazione di polizia più vicina?",
        pronunciation: "mee AHN-noh roo-BAH-toh eel pahs-sah-POR-toh",
      },
      de: {
        text: "Mein Reisepass und mein Portemonnaie wurden gestohlen. Wo ist die nächste Polizeiwache?",
        pronunciation: "mine RYE-zeh-pahs oont mine port-moh-NEH voor-den geh-SHTOH-len",
      },
      pt: {
        text: "Roubaram meu passaporte e minha carteira. Onde fica a delegacia mais próxima?",
        pronunciation: "hoh-BAH-rahm meh-oo pah-sah-POR-chee",
      },
      ko: {
        text: "여권과 지갑을 도난당했습니다. 가장 가까운 경찰서가 어디인가요?",
        pronunciation: "yeo-gwon-gwa ji-gab-eul do-nan-dang-het-seum-ni-da",
      },
      zh: {
        text: "我的护照和钱包被偷了。最近的派出所在哪里？",
        pronunciation: "wo de hu-zhao he qian-bao bei tou le. zui-jin de pai-chu-suo zai na-li",
      },
    },
  },
  {
    id: "base-trans-1",
    category: "transit",
    urgency: "high",
    en: "I am lost. Please help me get back to this address or main train station.",
    contextNote: "Hold up with hotel card or map pin",
    translations: {
      es: {
        text: "Estoy perdido. Por favor, ayúdeme a volver a esta dirección o a la estación principal.",
        pronunciation: "es-TOY per-DEE-doh. por fah-VOR, ah-YOO-deh-meh ah vol-VER",
      },
      ja: {
        text: "道に迷いました。この住所か主要駅まで行く方法を教えてください。",
        pronunciation: "mi-chi ni ma-yo-i-ma-shi-ta. ko-no jyoo-sho ka shu-yoo-e-ki ma-de",
      },
      fr: {
        text: "Je suis perdu. Pouvez-vous m'aider à rejoindre cette adresse ou la gare principale ?",
        pronunciation: "zhuh swee per-DOO. poo-vay-VOO meh-DAY",
      },
      it: {
        text: "Mi sono perso. Può aiutarmi a raggiungere questo indirizzo o la stazione centrale?",
        pronunciation: "mee SOH-noh PER-soh. pwoh ah-yoo-TAR-mee",
      },
      de: {
        text: "Ich habe mich verlaufen. Bitte helfen Sie mir, zu dieser Adresse oder zum Hauptbahnhof zu kommen.",
        pronunciation: "ikh HAH-beh mikh fer-LOW-fen",
      },
      pt: {
        text: "Estou perdido. Por favor, ajude-me a chegar a este endereço ou à estação central.",
        pronunciation: "es-TOH per-JEE-doo",
      },
      ko: {
        text: "길을 잃었습니다. 이 주소나 중앙역으로 가는 길을 알려주세요.",
        pronunciation: "gil-eul il-eot-seum-ni-da",
      },
      zh: {
        text: "我迷路了。请帮我回到这个地址或主火车站。",
        pronunciation: "wo mi-lu le. qing bang wo hui-dao zhe-ge di-zhi",
      },
    },
  },
  {
    id: "base-ess-1",
    category: "essentials",
    urgency: "standard",
    en: "Please speak slowly or write it down. I am using an offline phrasebook.",
    contextNote: "Slows conversation down when offline",
    translations: {
      es: {
        text: "Por favor, hable despacio o escríbalo. Estoy usando una guía sin conexión.",
        pronunciation: "por fah-VOR, AH-bleh des-PAH-syoh oh es-KREE-bah-loh",
      },
      ja: {
        text: "ゆっくり話すか、紙に書いてください。オフラインの会話帳を使っています。",
        pronunciation: "yuk-ku-ri ha-na-su ka, ka-mi ni ka-i-te ku-da-sai",
      },
      fr: {
        text: "Parlez lentement ou écrivez-le s'il vous plaît. J'utilise un guide hors ligne.",
        pronunciation: "par-LAY lahnt-MAHN oo ay-kree-vay-LUH",
      },
      it: {
        text: "Per favore, parli lentamente o lo scriva. Sto usando un frasario offline.",
        pronunciation: "per fah-VOH-reh, PAR-lee len-tah-MEN-teh",
      },
      de: {
        text: "Bitte sprechen Sie langsam oder schreiben Sie es auf.",
        pronunciation: "BIT-teh SHPREH-khen zee LAHNG-zahm",
      },
      pt: {
        text: "Por favor, fale devagar ou escreva. Estou usando um guia offline.",
        pronunciation: "por fah-VOR, FAH-lee deh-vah-GAR",
      },
      ko: {
        text: "천천히 말씀하시거나 적어주세요. 오프라인 회화집을 사용하고 있습니다.",
        pronunciation: "cheon-cheon-hi mal-sseum-ha-si-geo-na jeo-geo-joo-se-yo",
      },
      zh: {
        text: "请说慢一点，或者写下来。我正在使用离线短语手册。",
        pronunciation: "qing shuo man yi-dian, huo-zhe xie xia-lai",
      },
    },
  },
];

export function getOfflineBaselinePhrasebook(
  langA: LanguageOption,
  langB: LanguageOption
): PhrasebookBundle | null {
  const phrases: EmergencyPhrase[] = [];

  for (const tpl of BASELINE_TEMPLATES) {
    const srcText =
      langA.code === "en" ? tpl.en : tpl.translations[langA.code]?.text;
    const tgtEntry =
      langB.code === "en"
        ? { text: tpl.en, pronunciation: "" }
        : tpl.translations[langB.code];

    if (srcText && tgtEntry) {
      phrases.push({
        id: tpl.id,
        category: tpl.category,
        urgency: tpl.urgency,
        sourcePhrase: srcText,
        targetPhrase: tgtEntry.text,
        pronunciation: tgtEntry.pronunciation,
        contextNote: tpl.contextNote,
      });
    }
  }

  if (phrases.length === 0) return null;

  return {
    sourceLangCode: langA.code,
    targetLangCode: langB.code,
    sourceLangName: langA.name,
    targetLangName: langB.name,
    generatedAt: Date.now(),
    source: "offline-baseline",
    phrases,
  };
}
