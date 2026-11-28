import "server-only";
import { eq } from "drizzle-orm";
import type { Lecture } from "@/contracts/lectures";
import { getDb } from "@/db/client";
import { lectures } from "@/db/schema";
import { readLecture } from "./lectures";

/** Any status may be renamed. Resolves null when the lecture no longer exists. */
export async function renameLecture(lectureId: string, topic: string): Promise<Lecture | null> {
  await getDb().update(lectures).set({ topic }).where(eq(lectures.id, lectureId));
  return readLecture(lectureId);
}
