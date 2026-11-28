import "server-only";
import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import type { GlossaryTerm } from "@/contracts/glossary";
import type { Lecture } from "@/contracts/lectures";
import { getDb } from "@/db/client";
import { glossaryTerms, lectures, segments } from "@/db/schema";

export type GlossaryLecture = Pick<Lecture, "id" | "classId">;

const termColumns = { id: glossaryTerms.id, term: glossaryTerms.term };
const byTerm = asc(sql`lower(${glossaryTerms.term})`);

/**
 * Replaces the lecture's terms and marks its glossary built. A term the class already has from another lecture stays
 * with that lecture, so each term is stored once per class and is listed under the lecture that first taught it.
 */
export async function replaceLectureTerms(lecture: GlossaryLecture, terms: readonly string[]): Promise<GlossaryTerm[]> {
  return getDb().transaction(async (tx) => {
    const [locked] = await tx.select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lecture.id)).for("update");
    if (!locked) return [];

    await tx.delete(glossaryTerms).where(eq(glossaryTerms.lectureId, lecture.id));
    if (terms.length > 0) {
      await tx
        .insert(glossaryTerms)
        .values(terms.map((term) => ({ classId: lecture.classId, lectureId: lecture.id, term })))
        .onConflictDoNothing();
    }
    await tx.update(lectures).set({ glossaryBuiltAt: new Date() }).where(eq(lectures.id, lecture.id));
    return tx.select(termColumns).from(glossaryTerms).where(eq(glossaryTerms.lectureId, lecture.id)).orderBy(byTerm);
  });
}

export function listLectureTerms(lectureId: string): Promise<GlossaryTerm[]> {
  return getDb().select(termColumns).from(glossaryTerms).where(eq(glossaryTerms.lectureId, lectureId)).orderBy(byTerm);
}

/** Terms from the class's published lectures, newest lecture first. */
export async function listClassTerms(classId: string): Promise<string[]> {
  const rows = await getDb()
    .select({ term: glossaryTerms.term })
    .from(glossaryTerms)
    .innerJoin(lectures, eq(lectures.id, glossaryTerms.lectureId))
    .where(and(eq(glossaryTerms.classId, classId), eq(lectures.status, "published")))
    .orderBy(desc(lectures.publishedAt), byTerm);
  return rows.map((row) => row.term);
}

/** The lecture's transcribed text in recording order. */
export async function readLectureTranscript(lectureId: string): Promise<string> {
  const rows = await getDb()
    .select({ text: segments.text })
    .from(segments)
    .where(and(eq(segments.lectureId, lectureId), ne(segments.text, "")))
    .orderBy(asc(segments.position));
  return rows.map((row) => row.text).join("\n");
}
