import "server-only";
import { sql } from "drizzle-orm";
import type { TeacherClassDoubt } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { doubts } from "@/db/schema";
import { findTeacherClassDoubt } from "@/server/teacher/teacher-class-doubts";
import { doubtTaughtBy } from "./taught-by";

/**
 * Replaces the teacher's reply on the doubt, or removes it when `text` is null. Null when the doubt doesn't exist or is
 * on another teacher's class.
 */
export async function setTeacherReply(
  doubtId: string,
  teacherId: string,
  text: string | null,
): Promise<TeacherClassDoubt | null> {
  const updated = await getDb()
    .update(doubts)
    .set({ teacherReply: text, teacherRepliedAt: text === null ? null : sql`now()` })
    .where(doubtTaughtBy(doubtId, teacherId))
    .returning({ id: doubts.id });
  if (updated.length === 0) return null;
  return findTeacherClassDoubt(doubtId);
}
