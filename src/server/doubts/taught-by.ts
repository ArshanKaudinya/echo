import "server-only";
import { and, eq, inArray, type SQL } from "drizzle-orm";
import { getDb } from "@/db/client";
import { classes, doubts } from "@/db/schema";

/** The doubt, when it is on a class the teacher teaches. */
export function doubtTaughtBy(doubtId: string, teacherId: string): SQL {
  return and(
    eq(doubts.id, doubtId),
    inArray(doubts.classId, getDb().select({ id: classes.id }).from(classes).where(eq(classes.teacherId, teacherId))),
  )!;
}
