const ttsCache = new Map<string, string>();
let activeAudioEl: HTMLAudioElement | null = null;
let activeAbortController: AbortController | null = null;

export function stopAllTtsPlayback(): void {
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudioEl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

function speakWithBrowserFallback(text: string, langCode: string): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = langCode;
      utterance.rate = 0.94;
      const voices = window.speechSynthesis.getVoices();
      const matched = voices.find((v) =>
        v.lang.toLowerCase().startsWith(langCode.toLowerCase())
      );
      if (matched) utterance.voice = matched;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
      // Failsafe timeout if browser speechSynthesis silently hangs
      window.setTimeout(resolve, Math.min(14000, Math.max(3000, text.length * 140)));
    } catch {
      resolve();
    }
  });
}

async function playAudioBlobUrl(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(url);
    activeAudioEl = audio;
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      resolve();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      reject(new Error("Audio element playback failed"));
    };
    void audio.play().catch((err) => {
      if (activeAudioEl === audio) activeAudioEl = null;
      reject(err);
    });
  });
}

export async function playTtsSpeech(params: {
  text: string;
  langCode: string;
  voiceName?: string;
}): Promise<void> {
  const cleanText = params.text.trim();
  if (!cleanText) return;

  stopAllTtsPlayback();

  const effectiveVoice =
    params.voiceName && params.voiceName !== "auto" && !params.voiceName.startsWith("voice_")
      ? params.voiceName
      : "Kore";
  const cacheKey = `${effectiveVoice}__${params.langCode}__${cleanText}`;

  const cachedUrl = ttsCache.get(cacheKey);
  if (cachedUrl) {
    try {
      await playAudioBlobUrl(cachedUrl);
      return;
    } catch {
      // Fall back below
    }
  }

  if (typeof navigator !== "undefined" && navigator.onLine) {
    const controller = new AbortController();
    activeAbortController = controller;
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          text: cleanText,
          langCode: params.langCode,
          voiceName: effectiveVoice,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { audioBase64?: string; mimeType?: string };
        if (data.audioBase64) {
          const byteChars = atob(data.audioBase64);
          const byteArray = new Uint8Array(byteChars.length);
          for (let i = 0; i < byteChars.length; i++) {
            byteArray[i] = byteChars.charCodeAt(i);
          }
          const blob = new Blob([byteArray], { type: data.mimeType || "audio/wav" });
          const objectUrl = URL.createObjectURL(blob);
          ttsCache.set(cacheKey, objectUrl);
          if (controller.signal.aborted) return;
          await playAudioBlobUrl(objectUrl);
          return;
        }
      }
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
    }
  }

  await speakWithBrowserFallback(cleanText, params.langCode);
}
