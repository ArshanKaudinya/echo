import "server-only";
import { asc, eq } from "drizzle-orm";
import type { TranscriptLine } from "@/contracts/lines";
import { getDb, type Database } from "@/db/client";
import { transcriptLines } from "@/db/schema";
import type { UnsavedLine } from "./split-into-lines";

type Transaction =Parameters<Parameters<Database["transaction"]>[0]>[0];

const lineColumns = {
  id: transcriptLines.id,
  startMs: transcriptLines.startMs,
  endMs: transcriptLines.endMs,
  text: transcriptLines.text,
};

export async function listLectureLines(lectureId: string): Promise<TranscriptLine[]> {
  return getDb()
    .select(lineColumns)
    .from(transcriptLines)
    .where(eq(transcriptLines.lectureId, lectureId))
    .orderBy(asc(transcriptLines.startMs), asc(transcriptLines.id));
}

export async function listSegmentLines(segmentId: string): Promise<TranscriptLine[]> {
  return getDb()
    .select(lineColumns)
    .from(transcriptLines)
    .where(eq(transcriptLines.segmentId, segmentId))
    .orderBy(asc(transcriptLines.startMs), asc(transcriptLines.id));
}

export async function insertSegmentLines(
  tx: Transaction,
  segment: { id: string; lectureId: string },
  lines: readonly UnsavedLine[],
): Promise<TranscriptLine[]> {
  if (lines.length === 0) return [];
  return tx
    .insert(transcriptLines)
    .values(lines.map((line) => ({ ...line, lectureId: segment.lectureId, segmentId: segment.id })))
    .returning(lineColumns);
}

export async function replaceSegmentLines(
  tx: Transaction,
  segment: { id: string; lectureId: string },
  lines: readonly UnsavedLine[],
): Promise<TranscriptLine[]> {
  await tx.delete(transcriptLines).where(eq(transcriptLines.segmentId, segment.id));
  return insertSegmentLines(tx, segment, lines);
}
