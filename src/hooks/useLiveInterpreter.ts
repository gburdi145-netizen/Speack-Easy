import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActiveSide,
  LanguageOption,
  LiveDraftTurn,
  TranslationTurn,
} from "../data/languages";
import {
  computeRmsLevel,
  decodeBase64Pcm24k,
  downsampleTo16k,
  INPUT_SAMPLE_RATE,
  OUTPUT_SAMPLE_RATE,
  pcmFloat32ToBase64,
} from "../lib/audio";
import { playTtsSpeech, stopAllTtsPlayback } from "../lib/ttsPlayback";

export type ConnectionState = "idle" | "connecting" | "listening" | "error";

interface UseLiveInterpreterParams {
  langA: LanguageOption;
  langB: LanguageOption;
  voiceName: string;
  glossary: string;
  outputMuted: boolean;
}

export function useLiveInterpreter({
  langA,
  langB,
  voiceName,
  glossary,
  outputMuted,
}: UseLiveInterpreterParams) {
  const [activeSide, setActiveSide] = useState<ActiveSide>(null);
  const [connectionState, setConnectionState] = useState<ConnectionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turns, setTurns] = useState<TranslationTurn[]>([]);
  const [liveDraft, setLiveDraft] = useState<LiveDraftTurn | null>(null);
  const [inputLevel, setInputLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [replayingTurnId, setReplayingTurnId] = useState<string | null>(null);

  // Refs to prevent stale closures inside audio & WS callbacks
  const wsRef = useRef<WebSocket | null>(null);
  const activeSideRef = useRef<ActiveSide>(null);
  const langARef = useRef(langA);
  const langBRef = useRef(langB);
  const voiceNameRef = useRef(voiceName);
  const outputMutedRef = useRef(outputMuted);
  const draftRef = useRef<LiveDraftTurn | null>(null);

  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteGainNodeRef = useRef<GainNode | null>(null);

  const nextStartTimeRef = useRef<number>(0);
  const playbackEpochRef = useRef<number>(0);
  const audioScheduleQueueRef = useRef<Promise<void>>(Promise.resolve());
  const activePlaybackNodesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const outputLevelDecayRef = useRef<number | null>(null);

  useEffect(() => {
    langARef.current = langA;
  }, [langA]);

  useEffect(() => {
    langBRef.current = langB;
  }, [langB]);

  useEffect(() => {
    voiceNameRef.current = voiceName;
  }, [voiceName]);

  const stopScheduledPlayback = useCallback(() => {
    playbackEpochRef.current += 1;
    audioScheduleQueueRef.current = Promise.resolve();
    stopAllTtsPlayback();
    for (const node of activePlaybackNodesRef.current) {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activePlaybackNodesRef.current.clear();
    nextStartTimeRef.current = 0;
    setOutputLevel(0);
    setReplayingTurnId(null);
  }, []);

  useEffect(() => {
    outputMutedRef.current = outputMuted;
    if (outputMuted) {
      stopScheduledPlayback();
    }
  }, [outputMuted, stopScheduledPlayback]);

  const ensureOutputAudioContext = useCallback(async () => {
    if (!outputAudioCtxRef.current || outputAudioCtxRef.current.state === "closed") {
      try {
        outputAudioCtxRef.current = new AudioContext({ sampleRate: OUTPUT_SAMPLE_RATE });
      } catch {
        outputAudioCtxRef.current = new AudioContext();
      }
    }
    if (outputAudioCtxRef.current.state === "suspended") {
      await outputAudioCtxRef.current.resume();
    }
    return outputAudioCtxRef.current;
  }, []);

  // Serialize chunk decoding & WebAudio scheduling so overlapping chunks never share the same startTime
  const schedulePcmChunk = useCallback(
    (base64Pcm: string, mimeType?: string, forcePlay = false) => {
      if (outputMutedRef.current && !forcePlay) return Promise.resolve();
      const myEpoch = playbackEpochRef.current;

      const task = audioScheduleQueueRef.current.then(async () => {
        if (myEpoch !== playbackEpochRef.current) return;
        if (outputMutedRef.current && !forcePlay) return;

        const ctx = await ensureOutputAudioContext();
        if (myEpoch !== playbackEpochRef.current) return;

        const { buffer, rms } = decodeBase64Pcm24k(base64Pcm, ctx, mimeType);
        if (buffer.length <= 1 && rms === 0) return;

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const now = ctx.currentTime;
        const startTime = Math.max(now + 0.015, nextStartTimeRef.current);
        nextStartTimeRef.current = startTime + buffer.duration;

        activePlaybackNodesRef.current.add(source);
        setOutputLevel(rms);
        if (outputLevelDecayRef.current) {
          window.clearTimeout(outputLevelDecayRef.current);
        }
        outputLevelDecayRef.current = window.setTimeout(() => {
          if (activePlaybackNodesRef.current.size === 0) {
            setOutputLevel(0);
          }
        }, Math.ceil((startTime - now + buffer.duration) * 1000) + 140);

        source.onended = () => {
          activePlaybackNodesRef.current.delete(source);
          if (activePlaybackNodesRef.current.size === 0) {
            setOutputLevel(0);
            setReplayingTurnId((current) => (forcePlay ? null : current));
          }
        };

        source.start(startTime);
      });

      audioScheduleQueueRef.current = task.catch(() => {
        // Keep queue alive even if one audio chunk fails to decode
      });
      return task;
    },
    [ensureOutputAudioContext]
  );

  const commitDraftTurn = useCallback(() => {
    const draft = draftRef.current;
    if (!draft) return;

    const cleanSource = draft.sourceText.trim();
    const cleanTranslated = draft.translatedText.trim();

    if (cleanSource || cleanTranslated || draft.audioChunks.length > 0) {
      const committed: TranslationTurn = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        speakerSide: draft.speakerSide,
        sourceLangCode: draft.sourceLangCode,
        targetLangCode: draft.targetLangCode,
        sourceText: cleanSource,
        translatedText: cleanTranslated,
        audioChunks: draft.audioChunks,
        timestamp: Date.now(),
      };
      setTurns((prev) => [...prev, committed]);
    }

    draftRef.current = null;
    setLiveDraft(null);
  }, []);

  const ensureDraftForActiveSide = useCallback((): LiveDraftTurn | null => {
    const side = activeSideRef.current;
    if (!side) return null;

    if (!draftRef.current || draftRef.current.speakerSide !== side) {
      const src = side === "A" ? langARef.current.code : langBRef.current.code;
      const tgt = side === "A" ? langBRef.current.code : langARef.current.code;
      draftRef.current = {
        speakerSide: side,
        sourceLangCode: src,
        targetLangCode: tgt,
        sourceText: "",
        translatedText: "",
        audioChunks: [],
      };
    }
    return draftRef.current;
  }, []);

  const teardownMic = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (muteGainNodeRef.current) {
      try {
        muteGainNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      muteGainNodeRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== "closed") {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    setInputLevel(0);
  }, []);

  const ensureSocket = useCallback((): Promise<WebSocket> => {
    const existing = wsRef.current;
    if (existing && existing.readyState === WebSocket.OPEN) {
      return Promise.resolve(existing);
    }

    if (existing && existing.readyState === WebSocket.CONNECTING) {
      return new Promise((resolve, reject) => {
        const onOpen = () => {
          cleanup();
          resolve(existing);
        };
        const onError = () => {
          cleanup();
          reject(new Error("WebSocket connection failed"));
        };
        const cleanup = () => {
          existing.removeEventListener("open", onOpen);
          existing.removeEventListener("error", onError);
        };
        existing.addEventListener("open", onOpen);
        existing.addEventListener("error", onError);
      });
    }

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/translate`);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as {
          type: string;
          text?: string;
          data?: string;
          mimeType?: string;
          message?: string;
        };

        if (msg.type === "ready") {
          if (activeSideRef.current) {
            setConnectionState("listening");
            setErrorMessage(null);
          }
          return;
        }

        if (msg.type === "inputTranscript" && msg.text) {
          const draft = ensureDraftForActiveSide();
          if (!draft) return;
          draft.sourceText = `${draft.sourceText}${msg.text}`;
          setLiveDraft({ ...draft });
          return;
        }

        if (msg.type === "outputTranscript" && msg.text) {
          const draft = ensureDraftForActiveSide();
          if (!draft) return;
          draft.translatedText = `${draft.translatedText}${msg.text}`;
          setLiveDraft({ ...draft });
          return;
        }

        if (msg.type === "audio" && msg.data) {
          const draft = ensureDraftForActiveSide();
          if (draft) {
            draft.audioChunks = [...draft.audioChunks, msg.data];
            setLiveDraft({ ...draft });
          }
          void schedulePcmChunk(msg.data, msg.mimeType, false);
          return;
        }

        if (msg.type === "interrupted") {
          stopScheduledPlayback();
          return;
        }

        if (msg.type === "turnComplete") {
          commitDraftTurn();
          return;
        }

        if (msg.type === "stopped") {
          if (!activeSideRef.current) {
            setConnectionState("idle");
          }
          return;
        }

        if (msg.type === "error") {
          setErrorMessage(msg.message || "Translation connection encountered an error.");
          setConnectionState("error");
          activeSideRef.current = null;
          setActiveSide(null);
          teardownMic();
        }
      } catch (err) {
        console.error("Malformed server WS message:", err);
      }
    };

    ws.onclose = () => {
      if (wsRef.current === ws) {
        wsRef.current = null;
      }
      if (activeSideRef.current) {
        activeSideRef.current = null;
        setActiveSide(null);
        setConnectionState("idle");
        teardownMic();
      }
    };

    return new Promise((resolve, reject) => {
      const onOpen = () => {
        ws.removeEventListener("open", onOpen);
        ws.removeEventListener("error", onError);
        resolve(ws);
      };
      const onError = () => {
        ws.removeEventListener("open", onOpen);
        ws.removeEventListener("error", onError);
        reject(new Error("Could not connect to live translation server."));
      };
      ws.addEventListener("open", onOpen);
      ws.addEventListener("error", onError);
    });
  }, [commitDraftTurn, ensureDraftForActiveSide, schedulePcmChunk, stopScheduledPlayback, teardownMic]);

  const startMicPipeline = useCallback(async () => {
    if (mediaStreamRef.current && inputAudioCtxRef.current && processorRef.current) {
      if (inputAudioCtxRef.current.state === "suspended") {
        await inputAudioCtxRef.current.resume();
      }
      return;
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    mediaStreamRef.current = stream;

    let inputCtx: AudioContext;
    try {
      inputCtx = new AudioContext({ sampleRate: INPUT_SAMPLE_RATE });
    } catch {
      inputCtx = new AudioContext();
    }
    inputAudioCtxRef.current = inputCtx;
    if (inputCtx.state === "suspended") {
      await inputCtx.resume();
    }

    const source = inputCtx.createMediaStreamSource(stream);
    sourceNodeRef.current = source;

    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    processorRef.current = processor;

    // Connect through a zero-gain node so ScriptProcessor runs without feeding mic buffer into speakers
    const muteGain = inputCtx.createGain();
    muteGain.gain.value = 0;
    muteGainNodeRef.current = muteGain;

    processor.onaudioprocess = (event) => {
      if (!activeSideRef.current) return;
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const rawSamples = event.inputBuffer.getChannelData(0);
      setInputLevel(computeRmsLevel(rawSamples));

      const pcm16k = downsampleTo16k(rawSamples, inputCtx.sampleRate);
      const base64Audio = pcmFloat32ToBase64(pcm16k);
      ws.send(JSON.stringify({ type: "audio", data: base64Audio }));
    };

    source.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(inputCtx.destination);
  }, []);

  const stopSession = useCallback(() => {
    commitDraftTurn();
    activeSideRef.current = null;
    setActiveSide(null);
    setConnectionState("idle");
    teardownMic();
    // Allow any buffered translated speech to finish playing cleanly rather than cutting off mid-word

    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "stop" }));
    }
  }, [commitDraftTurn, teardownMic]);

  const startSide = useCallback(
    async (side: "A" | "B") => {
      if (activeSideRef.current === side) {
        stopSession();
        return;
      }

      setErrorMessage(null);
      commitDraftTurn();
      stopScheduledPlayback();

      activeSideRef.current = side;
      setActiveSide(side);
      setConnectionState("connecting");

      const targetLang = side === "A" ? langBRef.current : langARef.current;

      try {
        // Warm & resume output context immediately during user gesture
        await ensureOutputAudioContext();
        await startMicPipeline();
        const ws = await ensureSocket();

        if (activeSideRef.current !== side) return;

        ws.send(
          JSON.stringify({
            type: "start",
            targetLanguageCode: targetLang.code,
            voiceName,
            glossary,
          })
        );
      } catch (err) {
        const msg =
          err instanceof Error && err.name === "NotAllowedError"
            ? "Microphone access was denied. Allow microphone permissions in your browser to speak."
            : err instanceof Error
              ? err.message
              : "Unable to start live microphone translation.";
        setErrorMessage(msg);
        setConnectionState("error");
        activeSideRef.current = null;
        setActiveSide(null);
        teardownMic();
      }
    },
    [
      commitDraftTurn,
      ensureOutputAudioContext,
      ensureSocket,
      glossary,
      startMicPipeline,
      stopScheduledPlayback,
      stopSession,
      teardownMic,
      voiceName,
    ]
  );

  const replayTurnAudio = useCallback(
    async (turn: TranslationTurn) => {
      stopScheduledPlayback();
      setReplayingTurnId(turn.id);

      if (turn.audioChunks.length > 0) {
        for (const chunk of turn.audioChunks) {
          await schedulePcmChunk(chunk, undefined, true);
        }
        return;
      }

      if (turn.translatedText.trim()) {
        try {
          await playTtsSpeech({
            text: turn.translatedText,
            langCode: turn.targetLangCode,
            voiceName: voiceNameRef.current,
          });
        } finally {
          setReplayingTurnId((current) => (current === turn.id ? null : current));
        }
      } else {
        setReplayingTurnId(null);
      }
    },
    [schedulePcmChunk, stopScheduledPlayback]
  );

  const clearHistory = useCallback(() => {
    setTurns([]);
    draftRef.current = null;
    setLiveDraft(null);
    stopScheduledPlayback();
  }, [stopScheduledPlayback]);

  useEffect(() => {
    return () => {
      teardownMic();
      stopScheduledPlayback();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (outputAudioCtxRef.current && outputAudioCtxRef.current.state !== "closed") {
        void outputAudioCtxRef.current.close();
        outputAudioCtxRef.current = null;
      }
    };
  }, [stopScheduledPlayback, teardownMic]);

  return {
    activeSide,
    connectionState,
    errorMessage,
    turns,
    liveDraft,
    inputLevel,
    outputLevel,
    replayingTurnId,
    startSide,
    stopSession,
    replayTurnAudio,
    clearHistory,
    dismissError: () => setErrorMessage(null),
  };
}
