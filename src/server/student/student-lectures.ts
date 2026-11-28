import "server-only";
import { cache } from "react";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import type { StudentLectureSummary } from "@/contracts/student";
import { getDb } from "@/db/client";
import { classes, lectureProgress, lectures, memberships, users } from "@/db/schema";
import { lectureDurationMsSql } from "@/server/lectures/lecture-duration";
import { visibleLectureStatuses } from "@/server/lectures/visibility";

function selectStudentLectures(studentId: string, filter?: SQL) {
  return getDb()
    .select({
      id: lectures.id,
      classId: lectures.classId,
      title: lectures.topic,
      className: classes.name,
      subject: classes.subject,
      teacherName: users.name,
      publishedAt: lectures.publishedAt,
      durationMs: lectureDurationMsSql(lectures.id),
      positionMs: lectureProgress.positionMs,
    })
    .from(lectures)
    .innerJoin(classes, eq(classes.id, lectures.classId))
    .innerJoin(memberships, and(eq(memberships.classId, classes.id), eq(memberships.userId, studentId)))
    .innerJoin(users, eq(users.id, classes.teacherId))
    .leftJoin(lectureProgress, and(eq(lectureProgress.lectureId, lectures.id), eq(lectureProgress.userId, studentId)))
    .where(and(inArray(lectures.status, visibleLectureStatuses("student")), filter));
}

type StudentLectureRow = Awaited<ReturnType<typeof selectStudentLectures>>[number];

function toStudentLectureSummary({ publishedAt, ...row }: StudentLectureRow): StudentLectureSummary {
  if (!publishedAt) throw new Error(`Published lecture ${row.id} has no publishedAt.`);
  return { ...row, publishedAt: publishedAt.toISOString() };
}

/** Cached per request: the student layout and the page both read it. */
export const listStudentLectures = cache(async (studentId: string): Promise<StudentLectureSummary[]> => {
  const rows = await selectStudentLectures(studentId).orderBy(desc(lectures.publishedAt));
  return rows.map(toStudentLectureSummary);
});

export async function findStudentLecture(lectureId: string, studentId: string): Promise<StudentLectureSummary | null> {
  const [row] = await selectStudentLectures(studentId, eq(lectures.id, lectureId)).limit(1);
  return row ? toStudentLectureSummary(row) : null;
}
