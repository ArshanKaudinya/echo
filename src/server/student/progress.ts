import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lectureProgress } from "@/db/schema";

export async function saveProgress(studentId: string, lectureId: string, positionMs: number): Promise<void> {
  await getDb()
    .insert(lectureProgress)
    .values({ userId: studentId, lectureId, positionMs })
    .onConflictDoUpdate({
      target: [lectureProgress.userId, lectureProgress.lectureId],
      set: { positionMs, updatedAt: sql`now()` },
    });
}

/** Opening a lecture is what clears "New"; a position already saved is kept. */
export async function markOpened(studentId: string, lectureId: string): Promise<void> {
  await getDb().insert(lectureProgress).values({ userId: studentId, lectureId, positionMs: 0 }).onConflictDoNothing();
}
