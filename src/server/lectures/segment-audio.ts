import "server-only";
import { Id } from "@/contracts/common";
import type { AudioInput } from "@/contracts/adapters";

const AUDIO_KEY_PATTERN = /^lectures\/([^/]+)\/[^/]+$/;

export type SegmentAudio = AudioInput & { extension: string };

export function segmentAudioKey(lectureId: string, position: number, extension: string): string {
  return `lectures/${lectureId}/${String(position).padStart(4, "0")}.${extension}`;
}

export function lectureIdFromAudioKey(key: string): string | null {
  const lectureId = AUDIO_KEY_PATTERN.exec(key)?.[1];
  return lectureId && Id.safeParse(lectureId).success ? lectureId : null;
}
