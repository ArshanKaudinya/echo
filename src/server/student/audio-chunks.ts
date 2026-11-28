import "server-only";
import { asc, eq } from "drizzle-orm";
import type { AudioChunk } from "@/contracts/student";
import { getDb } from "@/db/client";
import { segments } from "@/db/schema";
import { audioUrl } from "@/server/storage";

export async function listAudioChunks(lectureId: string): Promise<AudioChunk[]> {
  const rows = await getDb()
    .select({ segmentId: segments.id, startMs: segments.startMs, endMs: segments.endMs, audioPath: segments.audioPath })
    .from(segments)
    .where(eq(segments.lectureId, lectureId))
    .orderBy(asc(segments.position));
  return rows.map(({ audioPath, ...chunk }) => ({ ...chunk, audioUrl: audioUrl(audioPath) }));
}
