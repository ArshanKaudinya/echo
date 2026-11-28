import "server-only";
import { and, eq } from "drizzle-orm";
import type { ClassSummary } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { classes, memberships, users } from "@/db/schema";

/** The class if the user teaches it or has joined it; null otherwise, including for unknown ids. */
export async function findAccessibleClass(classId: string, user: SessionUser): Promise<ClassSummary | null> {
  const access =
    user.role === "teacher"
      ? eq(classes.teacherId, user.userId)
      : eq(memberships.userId, user.userId);

  const [row] = await getDb()
    .select({ id: classes.id, name: classes.name, subject: classes.subject, code: classes.code, teacherName: users.name })
    .from(classes)
    .innerJoin(users, eq(users.id, classes.teacherId))
    .leftJoin(memberships, and(eq(memberships.classId, classes.id), eq(memberships.userId, user.userId)))
    .where(and(eq(classes.id, classId), access))
    .limit(1);
  return row ?? null;
}
