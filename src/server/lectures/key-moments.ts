import "server-only";
import { asc, eq } from "drizzle-orm";
import type { KeyMoment } from "@/contracts/moments";
import { getDb } from "@/db/client";
import { keyMoments } from "@/db/schema";

/** Every moment the teacher marked in the lecture, titled or not, in lecture order. */
export async function listKeyMoments(lectureId: string): Promise<KeyMoment[]> {
  return getDb()
    .select({ id: keyMoments.id, atMs: keyMoments.atMs, title: keyMoments.title })
    .from(keyMoments)
    .where(eq(keyMoments.lectureId, lectureId))
    .orderBy(asc(keyMoments.atMs), asc(keyMoments.id));
}
