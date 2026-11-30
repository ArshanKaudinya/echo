import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LectureOverview } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import {
  classes,
  doubtVotes,
  doubts,
  keyMoments,
  lectureProgress,
  lectures,
  memberships,
  questions,
  segments,
  transcriptLines,
  users,
} from "@/db/schema";
import { getLectureOverview } from "./lecture-overview";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function allKeys(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(allKeys);
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, nested]) => [key, ...allKeys(nested)]);
  }
  return [];
}

describe.skipIf(!testDatabaseUrl)("getLectureOverview against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) await getDb().delete(users).where(inArray(users.id, userIds));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: "teacher" | "student"): Promise<string> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return row!.id;
  }

  /** A published lecture with one 150-second segment split into the given lines. */
  async function lectureWithLines(lines: { startMs: number; endMs: number; text: string }[]) {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Biology", code, teacherId }).returning({ id: classes.id });
    const classId = classRow!.id;
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Photosynthesis", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    const lectureId = lecture!.id;
    const [segment] = await getDb()
      .insert(segments)
      .values({ lectureId, position: 0, startMs: 0, endMs: 150_000, text: "…", transcription: "transcribed", audioPath: "a/0" })
      .returning({ id: segments.id });
    const lineRows = await getDb()
      .insert(transcriptLines)
      .values(lines.map((line) => ({ ...line, lectureId, segmentId: segment!.id })))
      .returning({ id: transcriptLines.id });
    return { classId, lectureId, lineIds: lineRows.map((row) => row.id) };
  }

  async function joinedStudent(classId: string, name: string): Promise<string> {
    const studentId = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: studentId });
    return studentId;
  }

  async function ask(classId: string, lectureId: string, studentId: string, contextLineId: string, times: number) {
    await getDb()
      .insert(questions)
      .values(
        Array.from({ length: times }, () => ({
          classId,
          studentId,
          lectureId,
          contextLineId,
          heardText: "Why is it green?",
          finalText: "Why is it green?",
        })),
      );
  }

  it("is null for a lecture that doesn't exist", async () => {
    expect(await getLectureOverview(crypto.randomUUID())).toBeNull();
  });

  it("counts members, and as started replays only members who have actually played some of it", async () => {
    const { classId, lectureId } = await lectureWithLines([{ startMs: 0, endMs: 5_000, text: "Plants make food." }]);
    const played = await joinedStudent(classId, "Asha");
    const openedOnly = await joinedStudent(classId, "Ravi");
    const seekedOnly = await joinedStudent(classId, "Dev");
    await joinedStudent(classId, "Meera");
    const leftTheClass = await createUser("Kabir", "student");
    await getDb()
      .insert(lectureProgress)
      .values([
        { lectureId, userId: played, positionMs: 42_000, listenedMs: 42_000 },
        { lectureId, userId: openedOnly, positionMs: 0, listenedMs: 0 },
        { lectureId, userId: seekedOnly, positionMs: 60_000, listenedMs: 0 },
        { lectureId, userId: leftTheClass, positionMs: 90_000, listenedMs: 90_000 },
      ]);

    const overview = await getLectureOverview(lectureId);

    expect(overview).toMatchObject({ memberCount: 4, startedReplayCount: 1 });
  });

  it("gives every line its ask count and picks the most asked lines, earlier first on a tie", async () => {
    const { classId, lectureId, lineIds } = await lectureWithLines([
      { startMs: 0, endMs: 20_000, text: "Plants make food." },
      { startMs: 20_000, endMs: 70_000, text: "Chlorophyll is green." },
      { startMs: 70_000, endMs: 100_000, text: "Light splits water." },
      { startMs: 100_000, endMs: 130_000, text: "Oxygen is released." },
      { startMs: 130_000, endMs: 150_000, text: "Sugar is stored." },
    ]);
    const [plants, chlorophyll, light, oxygen, sugar] = lineIds;
    const studentId = await joinedStudent(classId, "Asha");
    await ask(classId, lectureId, studentId, chlorophyll!, 1);
    await ask(classId, lectureId, studentId, light!, 3);
    await ask(classId, lectureId, studentId, oxygen!, 1);
    await ask(classId, lectureId, studentId, sugar!, 2);

    const overview = await getLectureOverview(lectureId);

    expect(overview!.lecture).toMatchObject({ id: lectureId, durationMs: 150_000, askCount: 7 });
    expect(overview!.lines.map((line) => [line.id, line.askCount])).toEqual([
      [plants, 0],
      [chlorophyll, 1],
      [light, 3],
      [oxygen, 1],
      [sugar, 2],
    ]);
    expect(overview!.topMoments.map((line) => line.text)).toEqual([
      "Light splits water.",
      "Sugar is stored.",
      "Chlorophyll is green.",
    ]);
    expect(overview!.asksByMinute).toEqual([1, 4, 2]);
  });

  it("counts a request for a simpler explanation as part of the question it follows, not as another ask", async () => {
    const { classId, lectureId, lineIds } = await lectureWithLines([
      { startMs: 0, endMs: 20_000, text: "Plants make food." },
    ]);
    const [plants] = lineIds;
    const studentId = await joinedStudent(classId, "Asha");
    const [first] = await getDb()
      .insert(questions)
      .values({ classId, studentId, lectureId, contextLineId: plants!, heardText: "", finalText: "Why green?" })
      .returning({ id: questions.id });
    await getDb()
      .insert(questions)
      .values(
        Array.from({ length: 2 }, () => ({
          classId,
          studentId,
          lectureId,
          contextLineId: plants!,
          parentQuestionId: first!.id,
          heardText: "",
          finalText: "Explain it more simply",
        })),
      );

    const overview = await getLectureOverview(lectureId);

    expect(overview!.lecture.askCount).toBe(1);
    expect(overview!.lines.map((line) => line.askCount)).toEqual([1]);
    expect(overview!.asksByMinute).toEqual([1, 0, 0]);
  });

  it("leaves out top moments nobody asked about", async () => {
    const { lectureId } = await lectureWithLines([{ startMs: 0, endMs: 5_000, text: "Plants make food." }]);

    const overview = await getLectureOverview(lectureId);

    expect(overview!.topMoments).toEqual([]);
    expect(overview!.asksByMinute).toEqual([0, 0, 0]);
  });

  it("gives the teacher every key moment, titled or marked while recording, in lecture order", async () => {
    const { lectureId } = await lectureWithLines([{ startMs: 0, endMs: 5_000, text: "Plants make food." }]);
    await getDb()
      .insert(keyMoments)
      .values([
        { lectureId, atMs: 90_000, title: null },
        { lectureId, atMs: 12_000, title: "Why leaves are green" },
      ]);

    const overview = await getLectureOverview(lectureId);

    expect(overview!.keyMoments.map(({ atMs, title }) => ({ atMs, title }))).toEqual([
      { atMs: 12_000, title: "Why leaves are green" },
      { atMs: 90_000, title: null },
    ]);
  });

  it("carries no student field or student value anywhere", async () => {
    const { classId, lectureId, lineIds } = await lectureWithLines([{ startMs: 0, endMs: 5_000, text: "Plants make food." }]);
    const authorId = await joinedStudent(classId, "Zoravar Singh");
    const voterId = await joinedStudent(classId, "Ishita Rao");
    await ask(classId, lectureId, authorId, lineIds[0]!, 1);
    await getDb().insert(lectureProgress).values({ lectureId, userId: voterId, positionMs: 1_000 });
    const [doubt] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, authorId, text: "Why are leaves green?" })
      .returning({ id: doubts.id });
    await getDb().insert(doubtVotes).values({ doubtId: doubt!.id, userId: voterId });

    const overview = await getLectureOverview(lectureId);
    const serialized = JSON.stringify(overview);

    expect(LectureOverview.parse(overview)).toEqual(overview);
    expect(overview!.classDoubts).toHaveLength(1);
    expect(allKeys(overview).filter((key) => /student|author|user|name|voter/i.test(key))).toEqual([]);
    for (const leaked of [authorId, voterId, "Zoravar Singh", "Ishita Rao"]) expect(serialized).not.toContain(leaked);
  });
});
