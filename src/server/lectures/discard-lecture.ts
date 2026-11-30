import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lectures, segments } from "@/db/schema";
import { enqueueStorageDeletions } from "@/server/storage/deletion-queue";

export type DiscardOutcome = "discarded" | "published" | "not_found";

/**
 * Holds the lecture's row lock, which publishing and segment uploads also take, so the lecture can't be published
 * and no segment can slip in while it goes. Its audio is queued for deletion in the same transaction; the caller
 * drains the queue once the rows are gone, so a storage failure never keeps a discarded lecture alive.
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
    await enqueueStorageDeletions(
      tx,
      audio.map(({ audioPath }) => audioPath),
    );
    await tx.delete(lectures).where(eq(lectures.id, lectureId));
    return "discarded";
  });
}
