import "server-only";
import { and, asc, eq, isNotNull, ne, sql } from "drizzle-orm";
import { MAX_KEY_MOMENTS } from "@/contracts/enums";
import type { CreateKeyMomentRequest, KeyMoment } from "@/contracts/moments";
import { getDb, type Database } from "@/db/client";
import { keyMoments, lectures } from "@/db/schema";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const momentColumns = { id: keyMoments.id, atMs: keyMoments.atMs, title: keyMoments.title };

export type CreateKeyMomentResult = { kind: "saved"; moment: KeyMoment } | { kind: "too_many_titled" };
export type TitleKeyMomentResult = CreateKeyMomentResult | { kind: "not_found" };

/** Every moment the teacher marked in the lecture, titled or not, in lecture order. */
export async function listKeyMoments(lectureId: string): Promise<KeyMoment[]> {
  return getDb()
    .select(momentColumns)
    .from(keyMoments)
    .where(eq(keyMoments.lectureId, lectureId))
    .orderBy(asc(keyMoments.atMs), asc(keyMoments.id));
}

/** The caller has checked that the viewer teaches the lecture. */
export async function createKeyMoment(lectureId: string, { atMs, title }: CreateKeyMomentRequest): Promise<CreateKeyMomentResult> {
  return getDb().transaction(async (tx): Promise<CreateKeyMomentResult> => {
    if (title !== null && (await titledMomentCountLocked(tx, lectureId, null)) >= MAX_KEY_MOMENTS) {
      return { kind: "too_many_titled" };
    }
    const [moment] = await tx.insert(keyMoments).values({ lectureId, atMs, title }).returning(momentColumns);
    return { kind: "saved", moment: moment! };
  });
}

/** Titles an untitled moment, or renames a titled one. The caller has checked that the viewer teaches the lecture. */
export async function titleKeyMoment(lectureId: string, momentId: string, title: string): Promise<TitleKeyMomentResult> {
  return getDb().transaction(async (tx): Promise<TitleKeyMomentResult> => {
    const otherTitledCount = await titledMomentCountLocked(tx, lectureId, momentId);
    const [existing] = await tx.select({ id: keyMoments.id }).from(keyMoments).where(momentOfLecture(lectureId, momentId));
    if (!existing) return { kind: "not_found" };
    if (otherTitledCount >= MAX_KEY_MOMENTS) return { kind: "too_many_titled" };
    const [moment] = await tx
      .update(keyMoments)
      .set({ title })
      .where(momentOfLecture(lectureId, momentId))
      .returning(momentColumns);
    return { kind: "saved", moment: moment! };
  });
}

/** False when the moment isn't in that lecture. */
export async function deleteKeyMoment(lectureId: string, momentId: string): Promise<boolean> {
  const deleted = await getDb()
    .delete(keyMoments)
    .where(momentOfLecture(lectureId, momentId))
    .returning({ id: keyMoments.id });
  return deleted.length > 0;
}

function momentOfLecture(lectureId: string, momentId: string) {
  return and(eq(keyMoments.id, momentId), eq(keyMoments.lectureId, lectureId));
}

/** Locks the lecture so two teachers' tabs can't title a fourth moment at once; `exceptMomentId` is the one being titled. */
async function titledMomentCountLocked(tx: Transaction, lectureId: string, exceptMomentId: string | null): Promise<number> {
  await tx.select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lectureId)).for("update");
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(keyMoments)
    .where(
      and(
        eq(keyMoments.lectureId, lectureId),
        isNotNull(keyMoments.title),
        exceptMomentId === null ? undefined : ne(keyMoments.id, exceptMomentId),
      ),
    );
  return row?.count ?? 0;
}
