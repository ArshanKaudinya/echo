import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import type { ClassSummary } from "@/contracts/classes";
import type { SessionUser } from "@/contracts/session";
import { getDb } from "@/db/client";
import { classes, users } from "@/db/schema";
import { listClasses } from "@/server/classes/classes";

/** Newest joined first. Cached per request, keyed by the session user, which `getSession` also caches. */
export const listJoinedClasses = cache((student: SessionUser): Promise<ClassSummary[]> => listClasses(student));

export type ClassPreview = Pick<ClassSummary, "name" | "subject" | "teacherName">;

/** What a student who hasn't joined may see of a class: never its code. Null for an unknown class. */
export async function findClassPreview(classId: string): Promise<ClassPreview | null> {
  const [row] = await getDb()
    .select({ name: classes.name, subject: classes.subject, teacherName: users.name })
    .from(classes)
    .innerJoin(users, eq(users.id, classes.teacherId))
    .where(eq(classes.id, classId))
    .limit(1);
  return row ?? null;
}
