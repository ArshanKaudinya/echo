import "server-only";
import type { AdapterResult, Transcript } from "@/contracts/adapters";
import type { TranscriptionOutcome } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import type { Segment, UploadSegmentFields } from "@/contracts/segments";
import { getSpeechToText } from "@/server/adapters";
import { getAudioStorage } from "@/server/storage";
import { findSegmentAt, insertSegment } from "./lectures";
import { segmentAudioKey, type SegmentAudio } from "./segment-audio";

export class AudioSaveError extends Error {
  override readonly name = "AudioSaveError";

  constructor(key: string, cause: unknown) {
    super(`Couldn't save audio ${key}.`, { cause });
  }
}

export function transcriptionOf(result: AdapterResult<Transcript>): { transcription: TranscriptionOutcome; text: string } {
  if (result.ok) return { transcription: "transcribed", text: result.value.text.trim() };
  return { transcription: result.reason === "key_not_set" ? "key_not_set" : "failed", text: "" };
}

/** Uploading the same position twice returns the segment saved the first time. */
export async function uploadSegment(lecture: Lecture, fields: UploadSegmentFields, audio: SegmentAudio): Promise<Segment> {
  const existing = await findSegmentAt(lecture.id, fields.position);
  if (existing) return existing;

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

  const inserted = await insertSegment({ lectureId: lecture.id, ...fields, ...transcriptionOf(result), audioPath });
  if (inserted) return inserted;

  const raced = await findSegmentAt(lecture.id, fields.position);
  if (!raced) throw new Error(`Segment ${fields.position} of lecture ${lecture.id} vanished after a conflict.`);
  return raced;
}
