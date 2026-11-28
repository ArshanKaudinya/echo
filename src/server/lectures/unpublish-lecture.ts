import "server-only";
import { eq } from "drizzle-orm";
import type { Lecture } from "@/contracts/lectures";
import { getDb } from "@/db/client";
import { glossaryTerms, lectures } from "@/db/schema";
import { readLecture } from "./lectures";

export type UnpublishOutcome = { ok: true; lecture: Lecture } | { ok: false; reason: "not_published" | "not_found" };

/**
 * Moves a published lecture back to draft under the lecture row lock that publishing takes. Questions, doubts and
 * progress stay for when it is shared again. Its glossary terms go, so a hidden lecture can't hold a term another
 * lecture teaches; publishing again rebuilds them.
 */
export async function unpublishLecture(lectureId: string): Promise<UnpublishOutcome> {
  const outcome = await getDb().transaction(async (tx) => {
    const [lecture] = await tx
      .select({ status: lectures.status })
      .from(lectures)
      .where(eq(lectures.id, lectureId))
      .for("update");
    if (!lecture) return "not_found";
    if (lecture.status !== "published") return "not_published";

    await tx.delete(glossaryTerms).where(eq(glossaryTerms.lectureId, lectureId));
    await tx
      .update(lectures)
      .set({ status: "draft", publishedAt: null, glossaryBuiltAt: null })
      .where(eq(lectures.id, lectureId));
    return "unpublished";
  });
  if (outcome !== "unpublished") return { ok: false, reason: outcome };

  const unpublished = await readLecture(lectureId);
  if (!unpublished) return { ok: false, reason: "not_found" };
  return { ok: true, lecture: unpublished };
}
