const PREFERRED_MIME_TYPES = ["audio/webm;codecs=opus", "audio/mp4"] as const;

/** Undefined means: let the browser choose its default. */
export function pickRecorderMimeType(isTypeSupported: (mimeType: string) => boolean): string | undefined {
  return PREFERRED_MIME_TYPES.find((mimeType) => isTypeSupported(mimeType));
}

/** Loudness from 0 to 1 of 8-bit time-domain samples centred on 128. */
export function levelOf(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sumOfSquares = 0;
  for (const sample of samples) {
    const amplitude = (sample - 128) / 128;
    sumOfSquares += amplitude * amplitude;
  }
  const rms = Math.sqrt(sumOfSquares / samples.length);
  return Math.min(1, rms * 4);
}

/** Starting thresholds for `levelOf` on phone microphones with auto gain; tune on real devices. */
export const SPEECH_DETECTION = { speechLevel: 0.08, minSpeechMs: 150 } as const;

export type SpeechDetector = {
  /** Feed every level reading, with the time it was taken. */
  observe(level: number, atMs: number): void;
  heardSpeech(): boolean;
  /** How long it has been quiet: since the last speech, or since the first reading if there was none. */
  quietForMs(atMs: number): number;
};

/** Speech is a level at or above `speechLevel` held for `minSpeechMs`, so a single tap or click doesn't count. */
export function createSpeechDetector({
  speechLevel,
  minSpeechMs,
}: {
  speechLevel: number;
  minSpeechMs: number;
}): SpeechDetector {
  let firstReadingAt: number | null = null;
  let loudSince: number | null = null;
  let lastSpeechAt: number | null = null;

  return {
    observe(level, atMs) {
      firstReadingAt ??= atMs;
      if (level < speechLevel) {
        loudSince = null;
        return;
      }
      loudSince ??= atMs;
      if (atMs - loudSince >= minSpeechMs) lastSpeechAt = atMs;
    },
    heardSpeech: () => lastSpeechAt !== null,
    quietForMs: (atMs) => atMs - (lastSpeechAt ?? firstReadingAt ?? atMs),
  };
}
