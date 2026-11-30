import "server-only";
import type { AdapterResult, AudioInput, Transcript } from "@/contracts/adapters";
import type { TranscriptionOutcome } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import type { TranscriptLine } from "@/contracts/lines";
import type { Segment, UploadSegmentFields } from "@/contracts/segments";
import { getEmbeddings, getSpeechToText } from "@/server/adapters";
import type { Deadline } from "@/server/deadline";
import { listClassTerms } from "@/server/glossary/glossary-store";
import { selectKeyTerms } from "@/server/glossary/match-glossary";
import { getDb } from "@/db/client";
import { getAudioStorage } from "@/server/storage";
import { enqueueStorageDeletions } from "@/server/storage/deletion-queue";
import { findSegmentAt, insertSegment, saveSegmentTranscript, type SegmentInsert } from "./lectures";
import { segmentAudioKey, type SegmentAudio } from "./segment-audio";
import { splitIntoLines, type UnsavedLine } from "./split-into-lines";
import { listSegmentLines } from "./transcript-lines";

export class AudioSaveError extends Error {
  override readonly name = "AudioSaveError";

  constructor(key: string, cause: unknown) {
    super(`Couldn't save audio ${key}.`, { cause });
  }
}

type SavedSegment = { segment: Segment; lines: TranscriptLine[] };

export type UploadOutcome = ({ ok: true } & SavedSegment) | { ok: false; reason: "lecture_closed" };

export function transcriptionOf(result: AdapterResult<Transcript>): { transcription: TranscriptionOutcome; text: string } {
  if (result.ok) return { transcription: "transcribed", text: result.value.text.trim() };
  return { transcription: result.reason === "key_not_set" ? "key_not_set" : "failed", text: "" };
}

/**
 * Stores, transcribes and embeds one chunk, listening for the class glossary, and saves its transcript lines.
 * Uploading the same position twice returns the segment saved the first time, transcribing it now if it couldn't be
 * then, e.g. because the key was missing. Each attempt stores its audio under its own key, and an attempt that loses
 * the position queues only that key for deletion. A chunk whose transcription runs out of time is saved as failed, keeping its
 * audio to transcribe again; one whose embedding fails is still saved, and publishing embeds whatever is missing.
 */
export async function uploadSegment(
  lecture: Lecture,
  fields: UploadSegmentFields,
  audio: SegmentAudio,
  deadline: Deadline,
): Promise<UploadOutcome> {
  const existing = await findSegmentAt(lecture.id, fields.position);
  if (existing) return { ok: true, ...(await transcribeAgainIfMissed(lecture, existing, audio, deadline)) };

  const audioPath = segmentAudioKey(lecture.id, fields.position, crypto.randomUUID(), audio.extension);
  await getAudioStorage()
    .save(audioPath, audio.bytes, audio.contentType)
    .catch((error: unknown) => {
      throw new AudioSaveError(audioPath, error);
    });

  let insert: SegmentInsert;
  try {
    const { columns, lines } = await transcribeAndEmbed(lecture, audio, fields, audioPath, deadline);
    insert = await insertSegment({ lectureId: lecture.id, ...fields, ...columns, audioPath }, lines);
  } catch (error) {
    await enqueueStorageDeletions(getDb(), [audioPath]).catch((queueError: unknown) =>
      console.error(`[segments] couldn't queue orphaned audio ${audioPath} for deletion`, queueError),
    );
    throw error;
  }
  if (insert.kind === "inserted") return { ok: true, segment: insert.segment, lines: insert.lines };
  if (insert.kind === "lecture_closed") return { ok: false, reason: "lecture_closed" };
  const raced = await findSegmentAt(lecture.id, fields.position);
  if (!raced) throw new Error(`Segment ${fields.position} of lecture ${lecture.id} vanished after a conflict.`);
  return { ok: true, ...(await withLines(raced)) };
}

/** The retried upload carries the same bytes that were stored, so they are transcribed directly. */
async function transcribeAgainIfMissed(
  lecture: Lecture,
  existing: Segment,
  audio: SegmentAudio,
  deadline: Deadline,
): Promise<SavedSegment> {
  if (existing.transcription === "transcribed" || !getSpeechToText().isConfigured()) return withLines(existing);

  const { columns, lines } = await transcribeAndEmbed(lecture, audio, existing, existing.audioUrl, deadline);
  if (columns.transcription !== "transcribed") return withLines(existing);
  await saveSegmentTranscript(existing, columns, lines);
  return withLines((await findSegmentAt(lecture.id, existing.position)) ?? existing);
}

async function withLines(segment: Segment): Promise<SavedSegment> {
  return { segment, lines: await listSegmentLines(segment.id) };
}

type TranscribedChunk = {
  columns: { transcription: TranscriptionOutcome; text: string; embedding: number[] | null };
  lines: UnsavedLine[];
};

export async function transcribeAndEmbed(
  lecture: Lecture,
  audio: AudioInput,
  span: { startMs: number; endMs: number },
  label: string,
  deadline: Deadline,
): Promise<TranscribedChunk> {
  const keyTerms = selectKeyTerms(await listClassTerms(lecture.classId));
  const result = await getSpeechToText(deadline).transcribe(
    { bytes: audio.bytes, contentType: audio.contentType },
    { keyTerms },
  );
  if (!result.ok && result.reason === "provider_error") {
    console.error(`[segments] transcription failed for ${label}: ${result.message}`);
  }
  const transcribed = transcriptionOf(result);
  const embedding = transcribed.text === "" ? null : await embedDocument(transcribed.text, label, deadline);
  const lines = splitIntoLines({
    words: result.ok ? result.value.words : [],
    text: transcribed.text,
    segmentStartMs: span.startMs,
    segmentEndMs: span.endMs,
  });
  return { columns: { ...transcribed, embedding }, lines };
}

async function embedDocument(text: string, label: string, deadline: Deadline): Promise<number[] | null> {
  const result = await getEmbeddings(deadline).embed([text], "document");
  if (result.ok) return result.value[0] ?? null;
  if (result.reason === "provider_error") console.error(`[segments] embedding failed for ${label}: ${result.message}`);
  return null;
}
