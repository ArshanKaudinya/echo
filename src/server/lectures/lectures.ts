import "server-only";
import { and, asc, eq, inArray, ne, sql, type Column, type SQL, type Table } from "drizzle-orm";
import type { Lecture } from "@/contracts/lectures";
import type { TranscriptLine } from "@/contracts/lines";
import type { Segment } from "@/contracts/segments";
import type { SessionUser } from "@/contracts/session";
import type { LectureCoverage } from "@/contracts/teacher";
import { getDb } from "@/db/client";
import { classes, lectures, memberships, segments } from "@/db/schema";
import { audioUrl } from "@/server/storage";
import type { UnsavedLine } from "./split-into-lines";
import { insertSegmentLines, replaceSegmentLines } from "./transcript-lines";
import { visibleLectureStatuses } from "./visibility";

const lectureColumns = {
  id: lectures.id,
  classId: lectures.classId,
  topic: lectures.topic,
  status: lectures.status,
  startedAt: lectures.startedAt,
  endedAt: lectures.endedAt,
  publishedAt: lectures.publishedAt,
  glossaryBuiltAt: lectures.glossaryBuiltAt,
  segmentCount: sql<number>`(select count(*)::int from ${segments} where ${qualified(segments, segments.lectureId)} = ${qualified(lectures, lectures.id)})`,
};

/** Drizzle leaves columns unqualified in single-table queries, which would bind them inside the subquery instead. */
function qualified(table: Table, column: Column): SQL {
  return sql`${table}.${sql.identifier(column.name)}`;
}

type LectureRow = Omit<typeof lectures.$inferSelect, "createdAt" | "recordedParts"> & { segmentCount: number };

function toLecture(row: LectureRow): Lecture {
  return {
    id: row.id,
    classId: row.classId,
    topic: row.topic,
    status: row.status,
    startedAt: row.startedAt.toISOString(),
    endedAt: row.endedAt?.toISOString() ?? null,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    glossaryBuiltAt: row.glossaryBuiltAt?.toISOString() ?? null,
    segmentCount: row.segmentCount,
  };
}

const segmentColumns = {
  id: segments.id,
  lectureId: segments.lectureId,
  position: segments.position,
  startMs: segments.startMs,
  endMs: segments.endMs,
  text: segments.text,
  transcription: segments.transcription,
  audioPath: segments.audioPath,
};

type SegmentRow = Pick<typeof segments.$inferSelect, keyof typeof segmentColumns>;

function toSegment(row: SegmentRow): Segment {
  return {
    id: row.id,
    lectureId: row.lectureId,
    position: row.position,
    startMs: row.startMs,
    endMs: row.endMs,
    text: row.text,
    transcription: row.transcription,
    audioUrl: audioUrl(row.audioPath),
  };
}

/** Teachers reach every lecture of a class they teach; students reach published lectures of classes they joined. */
function lectureAccess(user: SessionUser): SQL | undefined {
  return and(
    user.role === "teacher" ? eq(classes.teacherId, user.userId) : eq(memberships.userId, user.userId),
    inArray(lectures.status, visibleLectureStatuses(user.role)),
  );
}

export async function findLecture(lectureId: string, user: SessionUser): Promise<Lecture | null> {
  const [row] = await getDb()
    .select(lectureColumns)
    .from(lectures)
    .innerJoin(classes, eq(classes.id, lectures.classId))
    .leftJoin(memberships, and(eq(memberships.classId, classes.id), eq(memberships.userId, user.userId)))
    .where(and(eq(lectures.id, lectureId), lectureAccess(user)))
    .limit(1);
  return row ? toLecture(row) : null;
}

/** Whether `key` is the stored audio of a segment, in a lecture the user can reach. Orphaned objects are never served. */
export async function canPlaySegmentAudio(lectureId: string, key: string, user: SessionUser): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: segments.id })
    .from(segments)
    .innerJoin(lectures, eq(lectures.id, segments.lectureId))
    .innerJoin(classes, eq(classes.id, lectures.classId))
    .leftJoin(memberships, and(eq(memberships.classId, classes.id), eq(memberships.userId, user.userId)))
    .where(and(eq(segments.lectureId, lectureId), eq(segments.audioPath, key), lectureAccess(user)))
    .limit(1);
  return row !== undefined;
}

export async function readLectureCoverage(lectureId: string): Promise<LectureCoverage> {
  const [[lecture], [counts], storedPositions] = await Promise.all([
    getDb().select({ recordedParts: lectures.recordedParts }).from(lectures).where(eq(lectures.id, lectureId)),
    getDb()
      .select({
        receivedParts: sql<number>`count(*)::int`,
        captionedParts: sql<number>`count(*) filter (where ${segments.transcription} = 'transcribed' and ${segments.text} <> '')::int`,
        silentParts: sql<number>`count(*) filter (where ${segments.transcription} = 'transcribed' and ${segments.text} = '')::int`,
        failedParts: sql<number>`count(*) filter (where ${segments.transcription} <> 'transcribed')::int`,
      })
      .from(segments)
      .where(eq(segments.lectureId, lectureId)),
    getDb().select({ position: segments.position }).from(segments).where(eq(segments.lectureId, lectureId)),
  ]);
  const expectedParts = lecture?.recordedParts ?? null;
  const stored = new Set(storedPositions.map((segment) => segment.position));
  const missingPositions =
    expectedParts === null
      ? []
      : Array.from({ length: expectedParts }, (_, position) => position).filter((position) => !stored.has(position));
  return {
    expectedParts,
    receivedParts: counts?.receivedParts ?? 0,
    captionedParts: counts?.captionedParts ?? 0,
    silentParts: counts?.silentParts ?? 0,
    failedParts: counts?.failedParts ?? 0,
    missingPositions,
  };
}

export async function listSegments(lectureId: string): Promise<Segment[]> {
  const rows = await getDb()
    .select(segmentColumns)
    .from(segments)
    .where(eq(segments.lectureId, lectureId))
    .orderBy(asc(segments.position));
  return rows.map(toSegment);
}

export async function findSegmentAt(lectureId: string, position: number): Promise<Segment | null> {
  const [row] = await getDb()
    .select(segmentColumns)
    .from(segments)
    .where(and(eq(segments.lectureId, lectureId), eq(segments.position, position)))
    .limit(1);
  return row ? toSegment(row) : null;
}

export type SegmentInsert =
  | { kind: "inserted"; segment: Segment; lines: TranscriptLine[] }
  | { kind: "position_taken" }
  | { kind: "lecture_closed" };

/**
 * Locks the lecture row so a segment can't slip in while the lecture is being published; publishing takes the
 * same lock. A published or missing lecture accepts no new segments. The segment's transcript lines are written with it.
 */
export async function insertSegment(
  values: typeof segments.$inferInsert,
  lines: readonly UnsavedLine[],
): Promise<SegmentInsert> {
  return getDb().transaction(async (tx) => {
    const [lecture] = await tx
      .select({ status: lectures.status })
      .from(lectures)
      .where(eq(lectures.id, values.lectureId))
      .for("update");
    if (!lecture || lecture.status === "published") return { kind: "lecture_closed" };

    const [row] = await tx
      .insert(segments)
      .values(values)
      .onConflictDoNothing({ target: [segments.lectureId, segments.position] })
      .returning(segmentColumns);
    if (!row) return { kind: "position_taken" };
    return { kind: "inserted", segment: toSegment(row), lines: await insertSegmentLines(tx, row, lines) };
  });
}

export type TranscriptSave = "saved" | "already_transcribed" | "lecture_closed";

/**
 * Gives a segment that has no transcript yet its transcript and lines. Takes the same lecture lock as insertSegment,
 * so a segment of a published or discarded lecture is left as it is.
 */
export async function saveSegmentTranscript(
  segment: { id: string; lectureId: string },
  transcript: { text: string; embedding: number[] | null },
  lines: readonly UnsavedLine[],
): Promise<TranscriptSave> {
  return getDb().transaction(async (tx) => {
    const [lecture] = await tx
      .select({ status: lectures.status })
      .from(lectures)
      .where(eq(lectures.id, segment.lectureId))
      .for("update");
    if (!lecture || lecture.status === "published") return "lecture_closed";

    const [updated] = await tx
      .update(segments)
      .set({ transcription: "transcribed", text: transcript.text, embedding: transcript.embedding })
      .where(and(eq(segments.id, segment.id), ne(segments.transcription, "transcribed")))
      .returning({ id: segments.id });
    if (!updated) return "already_transcribed";
    await replaceSegmentLines(tx, segment, lines);
    return "saved";
  });
}

export async function startLecture(classId: string, topic: string): Promise<Lecture> {
  const [row] = await getDb().insert(lectures).values({ classId, topic }).returning();
  if (!row) throw new Error("Inserting a lecture returned no row.");
  return toLecture({ ...row, segmentCount: 0 });
}

/** Moves a recording lecture to draft; any other status is left as it is. */
export async function endLecture(lecture: Lecture): Promise<Lecture> {
  if (lecture.status !== "recording") return lecture;
  const [row] = await getDb()
    .update(lectures)
    .set({ status: "draft", endedAt: new Date() })
    .where(and(eq(lectures.id, lecture.id), eq(lectures.status, "recording")))
    .returning(lectureColumns);
  return row ? toLecture(row) : ((await readLecture(lecture.id)) ?? lecture);
}

export async function readLecture(lectureId: string): Promise<Lecture | null> {
  const [row] = await getDb().select(lectureColumns).from(lectures).where(eq(lectures.id, lectureId)).limit(1);
  return row ? toLecture(row) : null;
}
