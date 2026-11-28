import "server-only";

/** Below Vercel's 4.5 MB request body limit, with room for the multipart envelope. */
export const MAX_AUDIO_UPLOAD_BYTES = 4_000_000;
const MULTIPART_OVERHEAD_BYTES = 64_000;

const EXTENSIONS_BY_CONTENT_TYPE: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

export type AudioUploadCheck =
  | { ok: true; contentType: string; extension: string }
  | { ok: false; problem: "not_audio" | "empty" | "too_large" };

/**
 * Checked before the multipart body is read, because reading buffers all of it. Browsers always send a length for
 * FormData; a request without one is refused rather than read unbounded.
 */
export function isUploadWithinLimit(request: Request): boolean {
  const length = Number(request.headers.get("content-length") ?? Number.NaN);
  return Number.isFinite(length) && length <= MAX_AUDIO_UPLOAD_BYTES + MULTIPART_OVERHEAD_BYTES;
}

export function checkAudioUpload(file: { type: string; size: number }): AudioUploadCheck {
  const contentType = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSIONS_BY_CONTENT_TYPE[contentType];
  if (!extension) return { ok: false, problem: "not_audio" };
  if (file.size === 0) return { ok: false, problem: "empty" };
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) return { ok: false, problem: "too_large" };
  return { ok: true, contentType, extension };
}
