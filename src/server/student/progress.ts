import "server-only";
import { sql } from "drizzle-orm";
import type { SaveProgressRequest } from "@/contracts/student";
import { getDb } from "@/db/client";
import { lectureProgress } from "@/db/schema";

/** Listened time only ever grows, and never past the lecture's length. */
export async function saveProgress(
  studentId: string,
  lectureId: string,
  { positionMs, listenedDeltaMs }: SaveProgressRequest,
  lectureDurationMs: number,
): Promise<void> {
  await getDb()
    .insert(lectureProgress)
    .values({ userId: studentId, lectureId, positionMs, listenedMs: Math.min(listenedDeltaMs, lectureDurationMs) })
    .onConflictDoUpdate({
      target: [lectureProgress.userId, lectureProgress.lectureId],
      set: {
        positionMs,
        listenedMs: sql`greatest(
          ${lectureProgress.listenedMs},
          least(${lectureProgress.listenedMs} + ${listenedDeltaMs}, ${lectureDurationMs})
        )`,
        updatedAt: sql`now()`,
      },
    });
}

/** Opening a lecture is what clears "New"; a position already saved is kept. */
export async function markOpened(studentId: string, lectureId: string): Promise<void> {
  await getDb().insert(lectureProgress).values({ userId: studentId, lectureId, positionMs: 0 }).onConflictDoNothing();
}
