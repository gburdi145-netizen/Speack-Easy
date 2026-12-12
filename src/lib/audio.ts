export const INPUT_SAMPLE_RATE = 16000;
export const OUTPUT_SAMPLE_RATE = 24000;

export function downsampleTo16k(
  samples: Float32Array,
  sourceSampleRate: number
): Float32Array {
  if (sourceSampleRate === INPUT_SAMPLE_RATE) {
    return samples;
  }
  const ratio = sourceSampleRate / INPUT_SAMPLE_RATE;
  const targetLength = Math.max(1, Math.floor(samples.length / ratio));
  const result = new Float32Array(targetLength);

  for (let i = 0; i < targetLength; i++) {
    const srcIndex = i * ratio;
    const indexFloor = Math.floor(srcIndex);
    const indexCeil = Math.min(indexFloor + 1, samples.length - 1);
    const frac = srcIndex - indexFloor;
    result[i] = samples[indexFloor] * (1 - frac) + samples[indexCeil] * frac;
  }

  return result;
}

export function pcmFloat32ToBase64(float32Samples: Float32Array): string {
  const buffer = new ArrayBuffer(float32Samples.length * 2);
  const view = new DataView(buffer);

  for (let i = 0; i < float32Samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32Samples[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    sumSquares += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  return Math.min(1, rms * 3.5);
}

function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return OUTPUT_SAMPLE_RATE;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000) {
      return parsed;
    }
  }
  return OUTPUT_SAMPLE_RATE;
}

export function decodeBase64Pcm24k(
  base64: string,
  audioCtx: AudioContext,
  mimeType?: string
): { buffer: AudioBuffer; rms: number } {
  const binary = atob(base64);
  const byteLength = binary.length;
  const bytes = new Uint8Array(byteLength);
  for (let i = 0; i < byteLength; i++) {
    bytes[i] = binary.charCodeAt(i);
  }

  // Detect optional RIFF/WAV header so 44-byte header isn't played as static
  let pcmOffset = 0;
  let sampleRate = parseSampleRateFromMime(mimeType);
  if (
    bytes.byteLength >= 44 &&
    bytes[0] === 0x52 && // R
    bytes[1] === 0x49 && // I
    bytes[2] === 0x46 && // F
    bytes[3] === 0x46 // F
  ) {
    const wavView = new DataView(bytes.buffer, bytes.byteOffset, 44);
    const wavRate = wavView.getUint32(24, true);
    if (wavRate >= 8000 && wavRate <= 96000) {
      sampleRate = wavRate;
    }
    pcmOffset = 44;
  }

  const usableBytes = bytes.byteLength - pcmOffset;
  const sampleCount = Math.floor(usableBytes / 2);
  if (sampleCount <= 0) {
    return {
      buffer: audioCtx.createBuffer(1, 1, sampleRate),
      rms: 0,
    };
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset + pcmOffset, sampleCount * 2);
  const float32 = new Float32Array(sampleCount);

  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(i * 2, true);
    const normalized = int16 / 32768;
    float32[i] = normalized;
    sumSquares += normalized * normalized;
  }

  const audioBuffer = audioCtx.createBuffer(1, sampleCount, sampleRate);
  audioBuffer.copyToChannel(float32, 0);

  const rms = sampleCount > 0 ? Math.min(1, Math.sqrt(sumSquares / sampleCount) * 3.2) : 0;
  return { buffer: audioBuffer, rms };
}
