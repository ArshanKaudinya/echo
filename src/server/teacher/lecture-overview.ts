import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { STUCK_TOP_MOMENTS } from "@/contracts/enums";
import type { LectureOverview, TeacherLine } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { lectureProgress, lectures, memberships, transcriptLines } from "@/db/schema";
import { countAsksByLine } from "@/server/lectures/line-ask-counts";
import { stuckByMinute } from "./stuck-by-minute";
import { listTeacherClassDoubts } from "./teacher-class-doubts";
import { selectTeacherLectureSummaries, toTeacherLectureSummary } from "./teacher-lectures";

const rowCount = sql<number>`count(*)::int`;

/** The caller has checked that the viewer teaches the lecture's class. */
export async function getLectureOverview(lectureId: string): Promise<LectureOverview | null> {
  const [[lectureRow], memberCount, listenedCount, lineRows, asksByLine, classDoubts] = await Promise.all([
    selectTeacherLectureSummaries().where(eq(lectures.id, lectureId)),
    countMembers(lectureId),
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
  ]);
  if (!lectureRow) return null;

  const lecture = toTeacherLectureSummary(lectureRow);
  const lines: TeacherLine[] = lineRows.map((line) => ({ ...line, askCount: asksByLine[line.id] ?? 0 }));
  return {
    lecture,
    memberCount,
    listenedCount,
    stuckByMinute: stuckByMinute(lines, lecture.durationMs),
    lines,
    topMoments: mostAskedLines(lines),
    classDoubts,
  };
}

function mostAskedLines(lines: TeacherLine[]): TeacherLine[] {
  return lines
    .filter((line) => line.askCount > 0)
    .toSorted((a, b) => b.askCount - a.askCount || a.startMs - b.startMs)
    .slice(0, STUCK_TOP_MOMENTS);
}

async function countMembers(lectureId: string): Promise<number> {
  const [row] = await getDb()
    .select({ count: rowCount })
    .from(memberships)
    .innerJoin(lectures, eq(lectures.classId, memberships.classId))
    .where(eq(lectures.id, lectureId));
  return row?.count ?? 0;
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
