import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type, type Session } from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// Standard server-side client for structured text generation (phrasebook)
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated module-scope v1beta client for Gemini Live API & /voices
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated module-scope v1beta client for Gemini Text-to-Speech (unary WAV)
export const ttsAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface ClientControlMessage {
  type: "start" | "audio" | "stop";
  targetLanguageCode?: string;
  voiceName?: string;
  glossary?: string;
  data?: string;
}

interface PresetVoiceSummary {
  id: string;
  displayName: string;
  description?: string;
  gender?: string;
  accent?: string;
}

const FALLBACK_PRESET_VOICES: PresetVoiceSummary[] = [
  { id: "Kore", displayName: "Kore", description: "Clear, balanced conversational tone" },
  { id: "Zephyr", displayName: "Zephyr", description: "Bright, articulate travel voice" },
  { id: "Puck", displayName: "Puck", description: "Warm, upbeat cadence" },
  { id: "Charon", displayName: "Charon", description: "Calm, steady baritone" },
  { id: "Fenrir", displayName: "Fenrir", description: "Grounded, crisp delivery" },
  { id: "Aoede", displayName: "Aoede", description: "Natural, expressive delivery" },
];

let cachedVoices: PresetVoiceSummary[] | null = null;
let cachedVoicesAt = 0;

const phrasebookCache = new Map<string, Record<string, unknown>>();
const phrasebookInFlight = new Map<string, Promise<Record<string, unknown>>>();
const firstContactCache = new Map<string, Record<string, unknown>>();
const firstContactInFlight = new Map<string, Promise<Record<string, unknown>>>();
const ttsCache = new Map<string, { audioBase64: string; mimeType: string }>();
const ttsInFlight = new Map<string, Promise<{ audioBase64: string; mimeType: string }>>();
const situationsCache = new Map<string, Record<string, unknown>>();
const situationsInFlight = new Map<string, Promise<Record<string, unknown>>>();
const customSituationsCache = new Map<string, Record<string, unknown>>();
const customSituationsInFlight = new Map<string, Promise<Record<string, unknown>>>();

const SITUATION_BASE_TEXTS: Record<string, Array<{ id: string; english: string }>> = {
  restaurant: [
    { id: "rest-1", english: "Hello, a table for two please." },
    { id: "rest-2", english: "I am vegetarian. Which dishes have no meat or fish?" },
    { id: "rest-3", english: "Excuse me waiter, could you please show me where the restroom is?" },
    { id: "rest-4", english: "I have a food allergy — does this dish contain nuts, dairy, or gluten?" },
    { id: "rest-5", english: "Could we have still water and the bill when you have a moment, please?" },
  ],
  hotel: [
    { id: "hotel-1", english: "Hello, I have a reservation under my name." },
    { id: "hotel-2", english: "What time is check-out, and is breakfast included?" },
    { id: "hotel-3", english: "Could you please share the Wi-Fi password?" },
    { id: "hotel-4", english: "May we leave our luggage here for a few hours after check-out?" },
  ],
  transit: [
    { id: "trans-1", english: "Excuse me, which platform does this train leave from?" },
    { id: "trans-2", english: "Does this train stop at the central station?" },
    { id: "trans-3", english: "Could you show me on the map where we are right now?" },
    { id: "trans-4", english: "Where can I buy a ticket or find a taxi?" },
  ],
  shopping: [
    { id: "shop-1", english: "Excuse me, how much does this cost?" },
    { id: "shop-2", english: "Can I pay by credit card, or only cash?" },
    { id: "shop-3", english: "Do you have this in another size or color?" },
    { id: "shop-4", english: "Just looking for now, thank you very much!" },
  ],
  pharmacy: [
    { id: "pharm-1", english: "I need something mild for a headache or fever." },
    { id: "pharm-2", english: "How many times a day should I take this?" },
    { id: "pharm-3", english: "Could you please speak a little slower or write it down?" },
    { id: "pharm-4", english: "Is there a doctor or clinic nearby?" },
  ],
};

function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function isQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  return raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429");
}

function getGeminiHttpStatus(err: unknown): number {
  if (isQuotaError(err)) return 429;
  const raw = err instanceof Error ? err.message : String(err ?? "");
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return 403;
  }
  return 500;
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Translation session error");
  if (raw.includes("API_KEY_INVALID") || raw.includes("400") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return "Gemini API key issue detected. Please check your GEMINI_API_KEY in Settings > Secrets.";
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return "Daily free-tier AI quota reached. Offline phrases remain ready, or add a billing-enabled key in Settings > Secrets.";
  }
  return raw;
}

async function createAppServer() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get("/api/voices", async (_req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.json({ voices: FALLBACK_PRESET_VOICES, source: "preset" });
      return;
    }

    const now = Date.now();
    if (cachedVoices && now - cachedVoicesAt < 10 * 60 * 1000) {
      res.json({ voices: cachedVoices, source: "api" });
      return;
    }

    try {
      const result = await liveAi.voices.list({
        type: ["prebuilt"],
        page_size: 24,
      });
      const list = (result.voices ?? [])
        .filter((v) => v.id && !v.id.startsWith("voice_"))
        .map((v) => ({
          id: v.id as string,
          displayName: (v.display_name || v.id) as string,
          description: v.description || undefined,
          gender: v.gender || undefined,
          accent: v.accent || undefined,
        }));

      if (list.length > 0) {
        cachedVoices = list;
        cachedVoicesAt = now;
        res.json({ voices: list, source: "api" });
        return;
      }
    } catch (err) {
      console.warn("Unable to fetch /voices list, using curated preset list:", err);
    }

    res.json({ voices: FALLBACK_PRESET_VOICES, source: "preset" });
  });

  app.get("/api/geocode", async (req, res) => {
    const mapsApiKey = process.env.VITE_GOOGLE_MAPS_API_KEY;
    if (!mapsApiKey) {
      res.status(503).json({
        error: "Google Maps API key is not configured.",
      });
      return;
    }

    const latRaw = typeof req.query.lat === "string" ? req.query.lat : undefined;
    const lngRaw = typeof req.query.lng === "string" ? req.query.lng : undefined;
    const addressRaw = typeof req.query.address === "string" ? req.query.address.trim() : undefined;
    const languageCode =
      typeof req.query.languageCode === "string" && req.query.languageCode.trim()
        ? req.query.languageCode.trim()
        : "en";

    try {
      let targetUrl: URL;
      if (latRaw !== undefined && lngRaw !== undefined) {
        const lat = Number(latRaw);
        const lng = Number(lngRaw);
        if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
          res.status(400).json({ error: "Invalid latitude or longitude coordinates." });
          return;
        }
        targetUrl = new URL("https://geocode.googleapis.com/v4/geocode/location");
        targetUrl.searchParams.set("location.latitude", String(lat));
        targetUrl.searchParams.set("location.longitude", String(lng));
        targetUrl.searchParams.set("languageCode", languageCode);
      } else if (addressRaw) {
        if (addressRaw.length > 300) {
          res.status(400).json({ error: "Address query is too long." });
          return;
        }
        targetUrl = new URL(
          `https://geocode.googleapis.com/v4/geocode/address/${encodeURIComponent(addressRaw)}`
        );
        targetUrl.searchParams.set("languageCode", languageCode);
      } else {
        res.status(400).json({ error: "Provide either lat & lng or an address query." });
        return;
      }

      const upstream = await fetch(targetUrl.toString(), {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": mapsApiKey,
          "X-Goog-FieldMask":
            "results.placeId,results.formattedAddress,results.addressComponents,results.location,results.plusCode",
          "X-Goog-Maps-Solution-ID": "gmp_mcp_codeassist_v1_aistudio",
        },
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        error?: { status?: string; message?: string };
        results?: Array<{
          placeId?: string;
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          addressComponents?: Array<{ longText?: string; shortText?: string; types?: string[] }>;
          plusCode?: { compoundCode?: string; globalCode?: string };
        }>;
      };

      if (!upstream.ok) {
        const isQuota =
          upstream.status === 429 || payload.error?.status === "RESOURCE_EXHAUSTED";
        res.status(isQuota ? 429 : upstream.status).json({
          error: payload.error?.message || `Geocoding failed with status ${upstream.status}`,
          quotaExceeded: isQuota,
        });
        return;
      }

      const top = payload.results?.[0];
      if (!top) {
        res.json({ result: null });
        return;
      }

      const localityComp = top.addressComponents?.find(
        (c) =>
          c.types?.includes("locality") ||
          c.types?.includes("sublocality") ||
          c.types?.includes("neighborhood")
      );
      const countryComp = top.addressComponents?.find((c) => c.types?.includes("country"));
      const shortLabel =
        [localityComp?.longText || localityComp?.shortText, countryComp?.shortText]
          .filter(Boolean)
          .join(", ") ||
        top.formattedAddress ||
        top.plusCode?.compoundCode ||
        "Pinned Location";

      res.json({
        result: {
          placeId: top.placeId || undefined,
          formattedAddress: top.formattedAddress || shortLabel,
          shortLabel,
          lat: top.location?.latitude ?? (latRaw ? Number(latRaw) : undefined),
          lng: top.location?.longitude ?? (lngRaw ? Number(lngRaw) : undefined),
        },
      });
    } catch (err) {
      console.error("Geocoding proxy error:", err);
      res.status(502).json({ error: "Unable to reach Google Geocoding service." });
    }
  });

  app.post("/api/phrasebook", async (req, res) => {
    const { sourceLang, targetLang } = req.body as {
      sourceLang?: { code?: string; name?: string };
      targetLang?: { code?: string; name?: string };
    };

    if (!sourceLang?.code || !sourceLang?.name || !targetLang?.code || !targetLang?.name) {
      res.status(400).json({ error: "Both sourceLang and targetLang with code and name are required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to generate custom phrasebooks.",
      });
      return;
    }

    const cacheKey = `${sourceLang.code}__${targetLang.code}`;
    const cached = phrasebookCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      let pending = phrasebookInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Generate an offline emergency travel phrasebook for a traveler speaking ${sourceLang.name} (${sourceLang.code}) visiting a region speaking ${targetLang.name} (${targetLang.code}).

Produce exactly 15 high-stakes, practical emergency and urgent travel phrases covering:
- 3 phrases in category "medical" (doctor/ambulance, severe allergy, nearest pharmacy/hospital)
- 3 phrases in category "safety" (help/emergency, stolen bag/wallet, call police)
- 3 phrases in category "documents" (lost passport/embassy, police report for insurance, cannot access bank card)
- 3 phrases in category "transit" (lost/return to address, urgent ride to station/airport, unsafe/wrong stop)
- 3 phrases in category "essentials" (do you speak my language, please write it down/speak slowly, safe drinking water/emergency charger)

For each phrase, provide:
- sourcePhrase: clear, concise phrase in ${sourceLang.name}
- targetPhrase: natural, polite, idiomatic equivalent in ${targetLang.name}
- pronunciation: intuitive phonetic pronunciation guide for a ${sourceLang.name} speaker reading ${targetLang.name} aloud (use readable syllables)
- contextNote: brief 5-10 word usage tip (e.g., "Show to pharmacist or emergency responder")
- urgency: "critical" for life/safety/medical, "high" for theft/passport/police, "standard" for communication helpers.`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction:
                "You are a precision travel linguistics assistant creating life-saving, culturally natural offline emergency phrasebooks.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  phrases: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        category: {
                          type: Type.STRING,
                          enum: ["medical", "safety", "documents", "transit", "essentials"],
                        },
                        urgency: {
                          type: Type.STRING,
                          enum: ["critical", "high", "standard"],
                        },
                        sourcePhrase: { type: Type.STRING },
                        targetPhrase: { type: Type.STRING },
                        pronunciation: { type: Type.STRING },
                        contextNote: { type: Type.STRING },
                      },
                      required: [
                        "id",
                        "category",
                        "urgency",
                        "sourcePhrase",
                        "targetPhrase",
                        "pronunciation",
                        "contextNote",
                      ],
                    },
                  },
                },
                required: ["phrases"],
              },
            },
          });

          const parsed = JSON.parse((response.text ?? "{}").trim()) as {
            phrases?: Array<{
              id?: string;
              category?: string;
              urgency?: string;
              sourcePhrase?: string;
              targetPhrase?: string;
              pronunciation?: string;
              contextNote?: string;
            }>;
          };

          const phrases = (parsed.phrases ?? [])
            .filter((p) => p.sourcePhrase && p.targetPhrase)
            .map((p, index) => ({
              id: p.id || `phrase-${index + 1}`,
              category: (p.category || "essentials") as string,
              urgency: (p.urgency || "high") as string,
              sourcePhrase: p.sourcePhrase as string,
              targetPhrase: p.targetPhrase as string,
              pronunciation: p.pronunciation || "",
              contextNote: p.contextNote || "",
            }));

          const resultPayload = {
            sourceLangCode: sourceLang.code,
            targetLangCode: targetLang.code,
            sourceLangName: sourceLang.name,
            targetLangName: targetLang.name,
            generatedAt: Date.now(),
            source: "gemini",
            phrases,
          };
          phrasebookCache.set(cacheKey, resultPayload);
          return resultPayload;
        })();

        phrasebookInFlight.set(cacheKey, pending);
        pending.finally(() => phrasebookInFlight.delete(cacheKey));
      }

      const payload = await pending;
      res.json(payload);
    } catch (err) {
      const status = getGeminiHttpStatus(err);
      if (status === 429) {
        console.warn("Phrasebook generation quota reached (429).");
      } else {
        console.error("Phrasebook generation error:", err);
      }
      res.status(status).json({
        error: formatGeminiError(err),
      });
    }
  });

  app.post("/api/first-contact", async (req, res) => {
    const { sourceLang, targetLang, message } = req.body as {
      sourceLang?: { code?: string; name?: string };
      targetLang?: { code?: string; name?: string };
      message?: string;
    };

    if (!sourceLang?.code || !sourceLang?.name || !targetLang?.code || !targetLang?.name) {
      res.status(400).json({ error: "Both sourceLang and targetLang with code and name are required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets to translate custom intro messages.",
      });
      return;
    }

    const cleanMessage =
      message?.trim() ||
      `Hello! I speak ${sourceLang.name} and I cannot speak ${targetLang.name}. I am using this live translation app so we can talk together—please speak naturally when it is your turn.`;

    const introCacheKey = `${sourceLang.code}__${targetLang.code}__${cleanMessage}`;
    const cachedIntro = firstContactCache.get(introCacheKey);
    if (cachedIntro) {
      res.json(cachedIntro);
      return;
    }

    try {
      let pending = firstContactInFlight.get(introCacheKey);
      if (!pending) {
        pending = (async () => {
          const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Translate this traveler's First Contact introduction message from ${sourceLang.name} (${sourceLang.code}) into warm, polite, natural ${targetLang.name} (${targetLang.code}) so a local person immediately understands how to speak with them using the live two-way interpreter app.

Message to translate:
"${cleanMessage}"

Return:
- sourceMessage: the message in ${sourceLang.name}
- targetMessage: natural, polite translation in ${targetLang.name}
- pronunciation: intuitive phonetic pronunciation guide for a ${sourceLang.name} speaker`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction:
                "You are a courteous travel interpreter crafting clear first-contact greeting cards between travelers and locals.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  sourceMessage: { type: Type.STRING },
                  targetMessage: { type: Type.STRING },
                  pronunciation: { type: Type.STRING },
                },
                required: ["sourceMessage", "targetMessage", "pronunciation"],
              },
            },
          });

          const parsed = JSON.parse((response.text ?? "{}").trim()) as {
            sourceMessage?: string;
            targetMessage?: string;
            pronunciation?: string;
          };

          const resultPayload = {
            sourceLangCode: sourceLang.code,
            targetLangCode: targetLang.code,
            sourceLangName: sourceLang.name,
            targetLangName: targetLang.name,
            sourceMessage: parsed.sourceMessage || cleanMessage,
            targetMessage: parsed.targetMessage || cleanMessage,
            pronunciation: parsed.pronunciation || "",
            generatedAt: Date.now(),
            source: "gemini",
          };
          firstContactCache.set(introCacheKey, resultPayload);
          return resultPayload;
        })();

        firstContactInFlight.set(introCacheKey, pending);
        pending.finally(() => firstContactInFlight.delete(introCacheKey));
      }

      const payload = await pending;
      res.json(payload);
    } catch (err) {
      const status = getGeminiHttpStatus(err);
      if (status === 429) {
        console.warn("First contact generation quota reached (429).");
      } else {
        console.error("First contact generation error:", err);
      }
      res.status(status).json({
        error: formatGeminiError(err),
      });
    }
  });

  app.post("/api/tts", async (req, res) => {
    const { text, langCode, voiceName } = req.body as {
      text?: string;
      langCode?: string;
      voiceName?: string;
    };

    const cleanText = text?.trim();
    if (!cleanText) {
      res.status(400).json({ error: "Text is required for speech output." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured.",
      });
      return;
    }

    const safeVoice =
      voiceName && voiceName !== "auto" && !voiceName.startsWith("voice_")
        ? voiceName
        : "Kore";
    const safeLang = (langCode || "en").trim();
    const ttsKey = `${safeVoice}__${safeLang}__${cleanText.slice(0, 600)}`;

    const cachedAudio = ttsCache.get(ttsKey);
    if (cachedAudio) {
      res.json(cachedAudio);
      return;
    }

    try {
      let pending = ttsInFlight.get(ttsKey);
      if (!pending) {
        pending = (async () => {
          const response = await ttsAi.models.generateContent({
            model: "gemini-3.8-flash-lite-tts",
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: cleanText.slice(0, 600),
                  },
                ],
              },
            ],
            config: {
              responseModalities: ["AUDIO"],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: safeVoice },
                },
              },
            },
          });

          const inline = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
          if (!inline?.data) {
            throw new Error("No audio data returned by TTS service.");
          }

          const payload = {
            audioBase64: inline.data,
            mimeType: inline.mimeType || "audio/wav",
          };

          if (ttsCache.size >= 100) {
            const firstKey = ttsCache.keys().next().value;
            if (firstKey) ttsCache.delete(firstKey);
          }
          ttsCache.set(ttsKey, payload);
          return payload;
        })();

        ttsInFlight.set(ttsKey, pending);
        pending.finally(() => ttsInFlight.delete(ttsKey));
      }

      const payload = await pending;
      res.json(payload);
    } catch (err) {
      const status = getGeminiHttpStatus(err);
      if (status === 429) {
        console.warn("TTS generation quota reached (429).");
      } else {
        console.error("TTS generation error:", err);
      }
      res.status(status).json({
        error: formatGeminiError(err),
      });
    }
  });

  app.post("/api/situations", async (req, res) => {
    const { situationId, sourceLang, targetLang } = req.body as {
      situationId?: string;
      sourceLang?: { code?: string; name?: string };
      targetLang?: { code?: string; name?: string };
    };

    const items = situationId ? SITUATION_BASE_TEXTS[situationId] : undefined;
    if (!items || !sourceLang?.code || !sourceLang?.name || !targetLang?.code || !targetLang?.name) {
      res.status(400).json({ error: "Valid situationId, sourceLang, and targetLang are required." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured.",
      });
      return;
    }

    const cacheKey = `${situationId}__${sourceLang.code}__${targetLang.code}`;
    const cached = situationsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      let pending = situationsInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const numbered = items.map((p) => `${p.id}: ${p.english}`).join("\n");
          const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Translate these practical "${situationId}" travel phrases into BOTH ${sourceLang.name} (${sourceLang.code}) and ${targetLang.name} (${targetLang.code}). Make both polite, conversational, and natural for travelers.

Phrases:
${numbered}

For each item keep the exact same id and return:
- id
- sourceText (natural phrase in ${sourceLang.name})
- targetText (natural polite phrase in ${targetLang.name})
- pronunciation (intuitive phonetic pronunciation of targetText for a ${sourceLang.name} speaker)`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction:
                "You translate travel context phrase packs naturally and accurately.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  phrases: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        sourceText: { type: Type.STRING },
                        targetText: { type: Type.STRING },
                        pronunciation: { type: Type.STRING },
                      },
                      required: ["id", "sourceText", "targetText", "pronunciation"],
                    },
                  },
                },
                required: ["phrases"],
              },
            },
          });

          const parsed = JSON.parse((response.text ?? "{}").trim()) as {
            phrases?: Array<{
              id?: string;
              sourceText?: string;
              targetText?: string;
              pronunciation?: string;
            }>;
          };

          const resultPayload = {
            situationId,
            sourceLangCode: sourceLang.code,
            targetLangCode: targetLang.code,
            source: "gemini",
            phrases: (parsed.phrases ?? []).filter((p) => p.sourceText && p.targetText),
          };

          situationsCache.set(cacheKey, resultPayload);
          return resultPayload;
        })();

        situationsInFlight.set(cacheKey, pending);
        pending.finally(() => situationsInFlight.delete(cacheKey));
      }

      const payload = await pending;
      res.json(payload);
    } catch (err) {
      const status = getGeminiHttpStatus(err);
      if (status === 429) {
        console.warn("Situations translation quota reached (429).");
      } else {
        console.error("Situations translation error:", err);
      }
      res.status(status).json({
        error: formatGeminiError(err),
      });
    }
  });

  app.post("/api/situations/generate", async (req, res) => {
    const { prompt, sourceLang, targetLang } = req.body as {
      prompt?: string;
      sourceLang?: { code?: string; name?: string };
      targetLang?: { code?: string; name?: string };
    };

    const cleanPrompt = prompt?.trim().slice(0, 220);
    if (
      !cleanPrompt ||
      cleanPrompt.length < 2 ||
      !sourceLang?.code ||
      !sourceLang?.name ||
      !targetLang?.code ||
      !targetLang?.name
    ) {
      res.status(400).json({
        error: "Please enter a situation description and select both languages.",
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "GEMINI_API_KEY is not configured. Add it in Settings > Secrets.",
      });
      return;
    }

    const cacheKey = `${cleanPrompt.toLowerCase()}__${sourceLang.code}__${targetLang.code}`;
    const cached = customSituationsCache.get(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    try {
      let pending = customSituationsInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const response = await ai.models.generateContent({
            model: "gemini-3.5-flash-lite",
            contents: `Create a practical travel conversation phrase pack for this user-requested situation:
"${cleanPrompt}"

Languages:
- Traveler's language (sourceText): ${sourceLang.name} (${sourceLang.code})
- Local partner's language (targetText): ${targetLang.name} (${targetLang.code})

Generate:
- title: short clear label in ${sourceLang.name} or English (2 to 4 words max, e.g. "Car Rental Desk", "Lost Baggage", "Museum Tour")
- subtitle: concise 1-line description of what this pack covers
- glossaryHint: comma-separated domain vocabulary words for live speech recognition in this scenario
- phrases: 5 to 6 realistic, polite, conversational phrases the traveler actually needs in "${cleanPrompt}", ordered chronologically (opening greeting -> specific needs/questions -> polite follow-up/thank you). Each item must include:
  - id (unique short string like "p-1")
  - sourceText (natural phrasing in ${sourceLang.name})
  - targetText (polite, idiomatic translation in ${targetLang.name})
  - pronunciation (clear intuitive phonetic guide for a ${sourceLang.name} speaker)`,
            config: {
              thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              systemInstruction:
                "You are an expert bilingual travel concierge creating ultra-practical, polite, real-world phrase packs for travelers.",
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  glossaryHint: { type: Type.STRING },
                  phrases: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        id: { type: Type.STRING },
                        sourceText: { type: Type.STRING },
                        targetText: { type: Type.STRING },
                        pronunciation: { type: Type.STRING },
                      },
                      required: ["id", "sourceText", "targetText", "pronunciation"],
                    },
                  },
                },
                required: ["title", "subtitle", "glossaryHint", "phrases"],
              },
            },
          });

          const parsed = JSON.parse((response.text ?? "{}").trim()) as {
            title?: string;
            subtitle?: string;
            glossaryHint?: string;
            phrases?: Array<{
              id?: string;
              sourceText?: string;
              targetText?: string;
              pronunciation?: string;
            }>;
          };

          const phrases = (parsed.phrases ?? [])
            .filter((p) => p.sourceText?.trim() && p.targetText?.trim())
            .slice(0, 8)
            .map((p, idx) => ({
              id: p.id?.trim() || `gen-${idx + 1}`,
              sourceText: p.sourceText!.trim(),
              targetText: p.targetText!.trim(),
              pronunciation: p.pronunciation?.trim() || "",
            }));

          if (phrases.length === 0) {
            throw new Error("Could not generate phrases for this situation. Try rephrasing.");
          }

          const slug = cleanPrompt
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 24);

          const resultPayload = {
            id: `custom-${slug || "pack"}-${Date.now()}`,
            title: parsed.title?.trim() || cleanPrompt.slice(0, 28),
            subtitle: parsed.subtitle?.trim() || cleanPrompt,
            prompt: cleanPrompt,
            glossaryHint: parsed.glossaryHint?.trim() || cleanPrompt,
            sourceLangCode: sourceLang.code,
            targetLangCode: targetLang.code,
            phrases,
            createdAt: Date.now(),
            source: "gemini",
          };

          if (customSituationsCache.size >= 40) {
            const firstKey = customSituationsCache.keys().next().value;
            if (firstKey) customSituationsCache.delete(firstKey);
          }
          customSituationsCache.set(cacheKey, resultPayload);
          return resultPayload;
        })();

        customSituationsInFlight.set(cacheKey, pending);
        pending.finally(() => customSituationsInFlight.delete(cacheKey));
      }

      const payload = await pending;
      res.json(payload);
    } catch (err) {
      const status = getGeminiHttpStatus(err);
      if (status === 429) {
        console.warn("Custom situation generation quota reached (429).");
      } else {
        console.error("Custom situation generation error:", err);
      }
      res.status(status).json({
        error: formatGeminiError(err),
      });
    }
  });

  if (isProduction) {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    const reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    if (reqUrl.pathname === "/ws/translate") {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    }
  });

  wss.on("connection", (clientWs) => {
    let activeSession: Session | null = null;
    let sessionGeneration = 0;
    let isConnecting = false;
    let pendingAudioChunks: string[] = [];

    const closeActiveSession = () => {
      sessionGeneration += 1;
      isConnecting = false;
      pendingAudioChunks = [];
      if (activeSession) {
        try {
          activeSession.close();
        } catch {
          // Ignore already-closed session errors
        }
        activeSession = null;
      }
    };

    const startTranslationSession = async (
      targetLanguageCode: string,
      voiceName?: string,
      glossary?: string
    ) => {
      closeActiveSession();

      if (!process.env.GEMINI_API_KEY) {
        sendJson(clientWs, {
          type: "error",
          message: "GEMINI_API_KEY is not set. Add your API key in Settings > Secrets.",
        });
        return;
      }

      const currentGen = sessionGeneration;
      isConnecting = true;
      pendingAudioChunks = [];

      const connectConfig: {
        responseModalities: Modality[];
        inputAudioTranscription: Record<string, never>;
        outputAudioTranscription: Record<string, never>;
        translationConfig: {
          targetLanguageCode: string;
          echoTargetLanguage: boolean;
        };
        speechConfig?: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: string };
          };
        };
        systemInstruction?: string;
      } = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode,
          echoTargetLanguage: false,
        },
      };

      if (voiceName && voiceName !== "auto" && !voiceName.startsWith("voice_")) {
        connectConfig.speechConfig = {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName },
          },
        };
      }

      const cleanGlossary = glossary?.trim();
      if (cleanGlossary) {
        connectConfig.systemInstruction = `Travel glossary context for accurate terms: ${cleanGlossary.slice(0, 300)}`;
      }

      try {
        const session = await liveAi.live.connect({
          model: "gemini-4-live-translate",
          config: connectConfig,
          callbacks: {
            onopen: () => {
              if (currentGen !== sessionGeneration) return;
              sendJson(clientWs, { type: "ready", targetLanguageCode });
            },
            onmessage: (message: LiveServerMessage) => {
              if (currentGen !== sessionGeneration) return;
              const content = message.serverContent;

              if (content?.inputTranscription?.text) {
                sendJson(clientWs, {
                  type: "inputTranscript",
                  text: content.inputTranscription.text,
                });
              }

              if (content?.outputTranscription?.text) {
                sendJson(clientWs, {
                  type: "outputTranscript",
                  text: content.outputTranscription.text,
                });
              }

              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  sendJson(clientWs, {
                    type: "audio",
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || "audio/pcm;rate=24000",
                  });
                }
              }

              if (content?.interrupted) {
                sendJson(clientWs, { type: "interrupted" });
              }

              if (content?.turnComplete) {
                sendJson(clientWs, { type: "turnComplete" });
              }
            },
            onerror: (err: unknown) => {
              if (currentGen !== sessionGeneration) return;
              console.error("Gemini Live error:", err);
              sendJson(clientWs, {
                type: "error",
                message: formatGeminiError(err),
              });
            },
            onclose: (event: CloseEvent) => {
              if (currentGen !== sessionGeneration) return;
              activeSession = null;
              isConnecting = false;
              if (event?.code && event.code !== 1000 && event.code !== 1005) {
                sendJson(clientWs, {
                  type: "error",
                  message: event.reason || `Live translation closed (code ${event.code})`,
                });
              } else {
                sendJson(clientWs, { type: "stopped" });
              }
            },
          },
        });

        if (currentGen !== sessionGeneration) {
          try {
            session.close();
          } catch {
            // Ignore
          }
          return;
        }

        activeSession = session;
        isConnecting = false;

        // Flush queued audio chunks captured while connecting
        for (const chunk of pendingAudioChunks) {
          session.sendRealtimeInput({
            audio: { data: chunk, mimeType: "audio/pcm;rate=16000" },
          });
        }
        pendingAudioChunks = [];
      } catch (err) {
        if (currentGen !== sessionGeneration) return;
        isConnecting = false;
        pendingAudioChunks = [];
        console.error("Failed to connect Gemini Live translation:", err);
        sendJson(clientWs, {
          type: "error",
          message: formatGeminiError(err),
        });
      }
    };

    clientWs.on("message", (rawData) => {
      try {
        const msg = JSON.parse(rawData.toString()) as ClientControlMessage;

        if (msg.type === "start") {
          if (!msg.targetLanguageCode) {
            sendJson(clientWs, { type: "error", message: "Missing target language code." });
            return;
          }
          void startTranslationSession(msg.targetLanguageCode, msg.voiceName, msg.glossary);
          return;
        }

        if (msg.type === "audio" && msg.data) {
          if (activeSession) {
            activeSession.sendRealtimeInput({
              audio: { data: msg.data, mimeType: "audio/pcm;rate=16000" },
            });
          } else if (isConnecting) {
            if (pendingAudioChunks.length < 40) {
              pendingAudioChunks.push(msg.data);
            }
          }
          return;
        }

        if (msg.type === "stop") {
          closeActiveSession();
          sendJson(clientWs, { type: "stopped" });
        }
      } catch (err) {
        console.error("Invalid client WS message:", err);
      }
    });

    clientWs.on("close", () => {
      closeActiveSession();
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Wayfare server listening on http://0.0.0.0:${PORT}`);
  });
}

createAppServer().catch((err) => {
  console.error("Fatal server startup error:", err);
  process.exit(1);
});
