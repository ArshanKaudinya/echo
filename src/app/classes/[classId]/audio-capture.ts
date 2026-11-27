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
