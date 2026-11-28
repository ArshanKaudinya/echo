import "server-only";
import { and, eq, ne } from "drizzle-orm";
import type { AdapterResult, Transcript } from "@/contracts/adapters";
import type { TranscriptionOutcome } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import type { Segment, UploadSegmentFields } from "@/contracts/segments";
import { getDb } from "@/db/client";
import { segments } from "@/db/schema";
import { getEmbeddings, getSpeechToText } from "@/server/adapters";
import { listClassTerms } from "@/server/glossary/glossary-store";
import { selectKeyTerms } from "@/server/glossary/match-glossary";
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
 * Stores, transcribes and embeds one chunk, listening for the class glossary. Uploading the same position twice returns
 * the segment saved the first time, transcribing it now if it couldn't be then, e.g. because the key was missing. A
 * chunk whose embedding fails is still saved; publishing embeds whatever is missing.
 */
export async function uploadSegment(
  lecture: Lecture,
  fields: UploadSegmentFields,
  audio: SegmentAudio,
): Promise<UploadOutcome> {
  const existing = await findSegmentAt(lecture.id, fields.position);
  if (existing) return { ok: true, segment: await transcribeAgainIfMissed(lecture, existing, audio) };

  const audioPath = segmentAudioKey(lecture.id, fields.position, audio.extension);
  await getAudioStorage()
    .save(audioPath, audio.bytes, audio.contentType)
    .catch((error: unknown) => {
      throw new AudioSaveError(audioPath, error);
    });

  const transcribed = await transcribeAndEmbed(lecture, audio, audioPath);
  const insert = await insertSegment({ lectureId: lecture.id, ...fields, ...transcribed, audioPath });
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

/** The retried upload carries the same bytes that were stored, so they are transcribed directly. */
async function transcribeAgainIfMissed(lecture: Lecture, existing: Segment, audio: SegmentAudio): Promise<Segment> {
  if (existing.transcription === "transcribed" || !getSpeechToText().isConfigured()) return existing;

  const transcribed = await transcribeAndEmbed(lecture, audio, existing.audioUrl);
  if (transcribed.transcription !== "transcribed") return existing;
  await getDb()
    .update(segments)
    .set(transcribed)
    .where(and(eq(segments.id, existing.id), ne(segments.transcription, "transcribed")));
  return (await findSegmentAt(lecture.id, existing.position)) ?? existing;
}

type TranscribedChunk = { transcription: TranscriptionOutcome; text: string; embedding: number[] | null };

async function transcribeAndEmbed(lecture: Lecture, audio: SegmentAudio, label: string): Promise<TranscribedChunk> {
  const keyTerms = selectKeyTerms(await listClassTerms(lecture.classId));
  const result = await getSpeechToText().transcribe({ bytes: audio.bytes, contentType: audio.contentType }, { keyTerms });
  if (!result.ok && result.reason === "provider_error") {
    console.error(`[segments] transcription failed for ${label}: ${result.message}`);
  }
  const transcribed = transcriptionOf(result);
  const embedding = transcribed.text === "" ? null : await embedDocument(transcribed.text, label);
  return { ...transcribed, embedding };
}

async function embedDocument(text: string, label: string): Promise<number[] | null> {
  const result = await getEmbeddings().embed([text], "document");
  if (result.ok) return result.value[0] ?? null;
  if (result.reason === "provider_error") console.error(`[segments] embedding failed for ${label}: ${result.message}`);
  return null;
}
