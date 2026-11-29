import "server-only";
import { Id } from "@/contracts/common";
import type { AudioInput } from "@/contracts/adapters";

const AUDIO_KEY_PATTERN = /^lectures\/([^/]+)\/[^/]+$/;

export type SegmentAudio = AudioInput & { extension: string };

/** Each upload attempt writes its own object, so a losing attempt can delete its audio without touching the winner's. */
export function segmentAudioKey(lectureId: string, position: number, attemptId: string, extension: string): string {
  return `lectures/${lectureId}/${String(position).padStart(4, "0")}-${attemptId}.${extension}`;
}

/** Reads keys written before attempts had ids (`lectures/<id>/0007.webm`) as well as current ones. */
export function lectureIdFromAudioKey(key: string): string | null {
  const lectureId = AUDIO_KEY_PATTERN.exec(key)?.[1];
  return lectureId && Id.safeParse(lectureId).success ? lectureId : null;
}
