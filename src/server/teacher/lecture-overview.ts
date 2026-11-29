import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { STUCK_TOP_MOMENTS } from "@/contracts/enums";
import type { LectureOverview, TeacherLine } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { lectureProgress, lectures, memberships, segments, transcriptLines } from "@/db/schema";
import { countClassMembers } from "@/server/classes/classes";
import { countAsksByLine } from "@/server/lectures/line-ask-counts";
import { asksByMinute, stuckByMinute } from "./stuck-by-minute";
import { listTeacherClassDoubts } from "./teacher-class-doubts";
import { selectTeacherLectureSummaries, toTeacherLectureSummary } from "./teacher-lectures";

const rowCount = sql<number>`count(*)::int`;

/** The caller has checked that the viewer teaches the lecture's class. */
export async function getLectureOverview(lectureId: string): Promise<LectureOverview | null> {
  const lectureRowQuery = selectTeacherLectureSummaries()
    .where(eq(lectures.id, lectureId))
    .then(([row]) => row);
  const [lectureRow, memberCount, listenedCount, lineRows, asksByLine, classDoubts, coverage] = await Promise.all([
    lectureRowQuery,
    lectureRowQuery.then((row) => (row ? countClassMembers(row.classId) : 0)),
    countListeners(lectureId),
    getDb()
      .select({
        id: transcriptLines.id,
        startMs: transcriptLines.startMs,
        endMs: transcriptLines.endMs,
        text: transcriptLines.text,
      })
      .from(transcriptLines)
      .where(eq(transcriptLines.lectureId, lectureId))
      .orderBy(asc(transcriptLines.startMs), asc(transcriptLines.id)),
    countAsksByLine(lectureId),
    listTeacherClassDoubts(lectureId),
    lectureCoverage(lectureId),
  ]);
  if (!lectureRow) return null;

  const lecture = toTeacherLectureSummary(lectureRow);
  const lines: TeacherLine[] = lineRows.map((line) => ({ ...line, askCount: asksByLine[line.id] ?? 0 }));
  return {
    lecture,
    memberCount,
    listenedCount,
    stuckByMinute: stuckByMinute(lines, lecture.durationMs),
    asksByMinute: asksByMinute(lines, lecture.durationMs),
    coverage,
    lines,
    topMoments: mostAskedLines(lines),
    classDoubts,
  };
}

async function lectureCoverage(lectureId: string): Promise<LectureOverview["coverage"]> {
  const [row] = await getDb()
    .select({
      parts: rowCount,
      captionedParts: sql<number>`count(*) filter (where ${segments.transcription} = 'transcribed')::int`,
    })
    .from(segments)
    .where(eq(segments.lectureId, lectureId));
  return { parts: row?.parts ?? 0, captionedParts: row?.captionedParts ?? 0 };
}

function mostAskedLines(lines: TeacherLine[]): TeacherLine[] {
  return lines
    .filter((line) => line.askCount > 0)
    .toSorted((a, b) => b.askCount - a.askCount || a.startMs - b.startMs)
    .slice(0, STUCK_TOP_MOMENTS);
}

/** Members who have played some of the lecture; people who have since left the class don't count. */
async function countListeners(lectureId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: rowCount })
    .from(lectureProgress)
    .innerJoin(lectures, eq(lectures.id, lectureProgress.lectureId))
    .innerJoin(
      memberships,
      and(eq(memberships.classId, lectures.classId), eq(memberships.userId, lectureProgress.userId)),
    )
    .where(and(eq(lectureProgress.lectureId, lectureId), gt(lectureProgress.positionMs, 0)));
  return row?.count ?? 0;
}
