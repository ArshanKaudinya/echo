import "server-only";
import type { AdapterResult, Transcript } from "@/contracts/adapters";
import type { TranscriptionOutcome } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import type { Segment, UploadSegmentFields } from "@/contracts/segments";
import { getEmbeddings, getSpeechToText } from "@/server/adapters";
import { getAudioStorage } from "@/server/storage";
import { findSegmentAt, insertSegment } from "./lectures";
import { segmentAudioKey, type SegmentAudio } from "./segment-audio";

export class AudioSaveError extends Error {
  override readonly name = "AudioSaveError";

  constructor(key: string, cause: unknown) {
    super(`Couldn't save audio ${key}.`, { cause });
  }
}

export type UploadOutcome = { ok: true; segment: Segment } | { ok: false; reason: "lecture_closed" };

export function transcriptionOf(result: AdapterResult<Transcript>): { transcription: TranscriptionOutcome; text: string } {
  if (result.ok) return { transcription: "transcribed", text: result.value.text.trim() };
  return { transcription: result.reason === "key_not_set" ? "key_not_set" : "failed", text: "" };
}

/**
 * Stores, transcribes and embeds one chunk. Uploading the same position twice returns the segment saved the first
 * time. A chunk whose embedding fails is still saved; publishing embeds whatever is missing.
 */
export async function uploadSegment(
  lecture: Lecture,
  fields: UploadSegmentFields,
  audio: SegmentAudio,
): Promise<UploadOutcome> {
  const existing = await findSegmentAt(lecture.id, fields.position);
  if (existing) return { ok: true, segment: existing };

  const audioPath = segmentAudioKey(lecture.id, fields.position, audio.extension);
  await getAudioStorage()
    .save(audioPath, audio.bytes, audio.contentType)
    .catch((error: unknown) => {
      throw new AudioSaveError(audioPath, error);
    });

  const result = await getSpeechToText().transcribe({ bytes: audio.bytes, contentType: audio.contentType });
  if (!result.ok && result.reason === "provider_error") {
    console.error(`[segments] transcription failed for ${audioPath}: ${result.message}`);
  }
  const transcribed = transcriptionOf(result);
  const embedding = transcribed.text === "" ? null : await embedDocument(transcribed.text, audioPath);

  const insert = await insertSegment({ lectureId: lecture.id, ...fields, ...transcribed, audioPath, embedding });
  switch (insert.kind) {
    case "inserted":
      return { ok: true, segment: insert.segment };
    case "lecture_closed":
      await getAudioStorage()
        .delete(audioPath)
        .catch((error: unknown) => console.error(`[segments] couldn't delete orphaned audio ${audioPath}`, error));
      return { ok: false, reason: "lecture_closed" };
    case "position_taken": {
      const raced = await findSegmentAt(lecture.id, fields.position);
      if (!raced) throw new Error(`Segment ${fields.position} of lecture ${lecture.id} vanished after a conflict.`);
      return { ok: true, segment: raced };
    }
  }
}

async function embedDocument(text: string, audioPath: string): Promise<number[] | null> {
  const result = await getEmbeddings().embed([text], "document");
  if (result.ok) return result.value[0] ?? null;
  if (result.reason === "provider_error") console.error(`[segments] embedding failed for ${audioPath}: ${result.message}`);
  return null;
}
