import "server-only";
import { and, asc, eq, ne } from "drizzle-orm";
import type { AudioInput } from "@/contracts/adapters";
import type { Lecture } from "@/contracts/lectures";
import type { LectureCoverage } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { segments } from "@/db/schema";
import { getSpeechToText } from "@/server/adapters";
import type { Deadline } from "@/server/deadline";
import { getAudioStorage } from "@/server/storage";
import { readLectureCoverage, saveSegmentTranscript } from "./lectures";
import { transcribeAndEmbed } from "./upload-segment";

export type RetranscribeOutcome =
  | { ok: true; coverage: LectureCoverage }
  | { ok: false; reason: "lecture_published" | "key_not_set" };

/**
 * Transcribes the parts of an unpublished lecture that have no transcript again from their stored audio, one at a
 * time, until the deadline. A part that fails again is left as it was; the next call picks up whatever remains.
 */
export async function retranscribeLecture(lecture: Lecture, deadline: Deadline): Promise<RetranscribeOutcome> {
  if (lecture.status === "published") return { ok: false, reason: "lecture_published" };
  if (!getSpeechToText().isConfigured()) return { ok: false, reason: "key_not_set" };

  for (const segment of await listUncaptionedSegments(lecture.id)) {
    if (deadline.remainingMs() === 0) break;
    const audio = await readStoredAudio(segment.audioPath);
    if (!audio) {
      console.error(`[segments] segment ${segment.id} has no stored audio at ${segment.audioPath}`);
      continue;
    }
    const { columns, lines } = await transcribeAndEmbed(lecture, audio, segment, segment.audioPath, deadline);
    if (columns.transcription !== "transcribed") continue;
    const saved = await saveSegmentTranscript(segment, columns, lines);
    if (saved === "lecture_closed") return { ok: false, reason: "lecture_published" };
  }
  return { ok: true, coverage: await readLectureCoverage(lecture.id) };
}

function listUncaptionedSegments(lectureId: string) {
  return getDb()
    .select({
      id: segments.id,
      lectureId: segments.lectureId,
      startMs: segments.startMs,
      endMs: segments.endMs,
      audioPath: segments.audioPath,
    })
    .from(segments)
    .where(and(eq(segments.lectureId, lectureId), ne(segments.transcription, "transcribed")))
    .orderBy(asc(segments.position));
}

async function readStoredAudio(key: string): Promise<AudioInput | null> {
  const stored = await getAudioStorage().read(key);
  if (!stored) return null;
  return { bytes: new Uint8Array(await new Response(stored.body).arrayBuffer()), contentType: stored.contentType };
}
