import "server-only";
import { desc, eq, sql } from "drizzle-orm";
import type { TeacherLectureSummary } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { qualifiedColumn } from "@/db/qualified-column";
import { lectures, questions } from "@/db/schema";
import { lectureDurationMsSql } from "@/server/lectures/lecture-duration";

const rootQuestionCount = sql<number>`(select count(*) from ${questions} where ${questions.lectureId} = ${qualifiedColumn(lectures.id)} and ${questions.parentQuestionId} is null)::int`;

export function selectTeacherLectureSummaries() {
  return getDb()
    .select({
      id: lectures.id,
      classId: lectures.classId,
      title: lectures.topic,
      status: lectures.status,
      startedAt: lectures.startedAt,
      publishedAt: lectures.publishedAt,
      durationMs: lectureDurationMsSql(lectures.id),
      askCount: rootQuestionCount,
    })
    .from(lectures)
    .$dynamic();
}

type TeacherLectureSummaryRow = Awaited<ReturnType<typeof selectTeacherLectureSummaries>>[number];

export function toTeacherLectureSummary(row: TeacherLectureSummaryRow): TeacherLectureSummary {
  return { ...row, startedAt: row.startedAt.toISOString(), publishedAt: row.publishedAt?.toISOString() ?? null };
}

/** The caller has checked that the viewer teaches the class. */
export async function listTeacherLectures(classId: string): Promise<TeacherLectureSummary[]> {
  const rows = await selectTeacherLectureSummaries()
    .where(eq(lectures.classId, classId))
    .orderBy(desc(lectures.startedAt), desc(lectures.id));
  return rows.map(toTeacherLectureSummary);
}
