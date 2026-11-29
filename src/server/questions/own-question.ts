import "server-only";
import { and, eq, exists, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { lectures, memberships, questions } from "@/db/schema";

/** The student's own question about a shared lecture, in a class they still belong to. */
export function ownQuestionInJoinedClass(questionId: string, studentId: string): SQL {
  const sharedLecture = getDb()
    .select({ id: lectures.id })
    .from(lectures)
    .where(and(eq(lectures.id, questions.lectureId), eq(lectures.status, "published")));
  const currentMembership = getDb()
    .select({ classId: memberships.classId })
    .from(memberships)
    .where(and(eq(memberships.classId, questions.classId), eq(memberships.userId, studentId)));
  return and(
    eq(questions.id, questionId),
    eq(questions.studentId, studentId),
    exists(sharedLecture),
    exists(currentMembership),
  )!;
}
