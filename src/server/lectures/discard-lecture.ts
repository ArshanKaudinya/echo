import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { getAudioStorage } from "@/server/storage";

export type DiscardOutcome = "discarded" | "published" | "not_found";

/**
 * Holds the lecture's row lock, which publishing and segment uploads also take, so the lecture can't be published
 * and no segment can slip in while its audio is deleted. Audio goes first: if storage fails, the lecture remains to
 * discard again.
 */
export async function discardLecture(lectureId: string): Promise<DiscardOutcome> {
  return getDb().transaction(async (tx) => {
    const [lecture] = await tx
      .select({ status: lectures.status })
      .from(lectures)
      .where(eq(lectures.id, lectureId))
      .for("update");
    if (!lecture) return "not_found";
    if (lecture.status === "published") return "published";

    const audio = await tx.select({ audioPath: segments.audioPath }).from(segments).where(eq(segments.lectureId, lectureId));
    const storage = getAudioStorage();
    await Promise.all(audio.map(({ audioPath }) => storage.delete(audioPath)));

    await tx.delete(lectures).where(eq(lectures.id, lectureId));
    return "discarded";
  });
}
