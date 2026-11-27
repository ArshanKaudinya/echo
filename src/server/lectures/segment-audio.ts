import "server-only";
import { Id } from "@/contracts/common";
import type { AudioInput } from "@/contracts/adapters";

/** Below Vercel's 4.5 MB request body limit, with room for the multipart envelope. */
export const MAX_SEGMENT_AUDIO_BYTES = 4_000_000;

const EXTENSIONS_BY_CONTENT_TYPE: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
};

const AUDIO_KEY_PATTERN = /^lectures\/([^/]+)\/[^/]+$/;

export type SegmentAudio = AudioInput & { extension: string };

export type SegmentAudioCheck =
  | { ok: true; contentType: string; extension: string }
  | { ok: false; problem: "not_audio" | "empty" | "too_large" };

export function checkSegmentAudio(file: { type: string; size: number }): SegmentAudioCheck {
  const contentType = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  const extension = EXTENSIONS_BY_CONTENT_TYPE[contentType];
  if (!extension) return { ok: false, problem: "not_audio" };
  if (file.size === 0) return { ok: false, problem: "empty" };
  if (file.size > MAX_SEGMENT_AUDIO_BYTES) return { ok: false, problem: "too_large" };
  return { ok: true, contentType, extension };
}

export function segmentAudioKey(lectureId: string, position: number, extension: string): string {
  return `lectures/${lectureId}/${String(position).padStart(4, "0")}.${extension}`;
}

export function lectureIdFromAudioKey(key: string): string | null {
  const lectureId = AUDIO_KEY_PATTERN.exec(key)?.[1];
  return lectureId && Id.safeParse(lectureId).success ? lectureId : null;
}
