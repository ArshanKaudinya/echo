import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { TeacherClassCard } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { qualifiedColumn } from "@/db/qualified-column";
import { classes, doubts, lectures, memberships } from "@/db/schema";

const rowCount = sql<number>`count(*)::int`;
const outerClassId = qualifiedColumn(classes.id);

/** Newest class first. Counts only: no student column is ever selected. */
export async function listTeacherClassCards(teacherId: string): Promise<TeacherClassCard[]> {
  const studentCount = getDb().select({ count: rowCount }).from(memberships).where(eq(memberships.classId, outerClassId));
  const lectureCount = getDb().select({ count: rowCount }).from(lectures).where(eq(lectures.classId, outerClassId));
  const openDoubtCount = getDb()
    .select({ count: rowCount })
    .from(doubts)
    .innerJoin(lectures, eq(lectures.id, doubts.lectureId))
    .where(and(eq(lectures.classId, outerClassId), eq(lectures.status, "published"), isNull(doubts.clearedAt)));

  return getDb()
    .select({
      id: classes.id,
      name: classes.name,
      subject: classes.subject,
      code: classes.code,
      studentCount: sql<number>`(${studentCount})`,
      lectureCount: sql<number>`(${lectureCount})`,
      openDoubtCount: sql<number>`(${openDoubtCount})`,
    })
    .from(classes)
    .where(eq(classes.teacherId, teacherId))
    .orderBy(desc(classes.createdAt), desc(classes.id));
}
