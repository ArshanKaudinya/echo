import "server-only";
import { and, eq } from "drizzle-orm";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { classes, lectures, segments } from "@/db/schema";
import { getAudioStorage } from "@/server/storage";

/** Deletes the segment and its audio when the teacher owns its class. Resolves false when there is no such segment. */
export async function deleteOwnedSegment(segmentId: string, teacher: SessionUser): Promise<boolean> {
  const [owned] = await getDb()
    .select({ id: segments.id, audioPath: segments.audioPath })
    .from(segments)
    .innerJoin(lectures, eq(lectures.id, segments.lectureId))
    .innerJoin(classes, eq(classes.id, lectures.classId))
    .where(and(eq(segments.id, segmentId), eq(classes.teacherId, teacher.userId)))
    .limit(1);
  if (!owned) return false;

  await getDb().delete(segments).where(eq(segments.id, owned.id));
  try {
    await getAudioStorage().delete(owned.audioPath);
  } catch (error) {
    console.error(`[segments] deleted segment ${owned.id} but not its audio ${owned.audioPath}`, error);
  }
  return true;
}
