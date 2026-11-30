import "server-only";
import { eq } from "drizzle-orm";
import type { ClassSummary } from "@/contracts/classes";
import { getDb } from "@/db/client";
import { classes, users } from "@/db/schema";

export type InvitedClass = Pick<ClassSummary, "id" | "name" | "subject" | "teacherName">;

/** What a join link shows before the student confirms, and the id that tells a member they are already in. Null when no class has that code. */
export async function findClassPreviewByCode(code: string): Promise<InvitedClass | null> {
  const [row] = await getDb()
    .select({ id: classes.id, name: classes.name, subject: classes.subject, teacherName: users.name })
    .from(classes)
    .innerJoin(users, eq(users.id, classes.teacherId))
    .where(eq(classes.code, code))
    .limit(1);
  return row ?? null;
}
