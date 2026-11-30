import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { OpenClassDoubt } from "@/contracts/teacher";
import { getDb, getPool } from "@/db/client";
import { classes, doubtVotes, doubts, lectures, memberships, segments, transcriptLines, users } from "@/db/schema";
import { listOpenClassDoubts } from "./open-class-doubts";
import { listTeacherClassCards } from "./teacher-class-cards";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("listOpenClassDoubts against a real database", () => {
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

  async function createClass(teacherId: string, name: string): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name, code, teacherId }).returning({ id: classes.id });
    return row!.id;
  }

  async function createLecture(classId: string, topic: string, status: LectureStatus): Promise<string> {
    const [row] = await getDb()
      .insert(lectures)
      .values({ classId, topic, status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return row!.id;
  }

  async function joinedStudent(classId: string, name: string): Promise<string> {
    const studentId = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: studentId });
    return studentId;
  }

  async function postDoubt(
    classId: string,
    lectureId: string,
    authorId: string,
    text: string,
    { clearedAt = null, createdAt = new Date() }: { clearedAt?: Date | null; createdAt?: Date } = {},
  ): Promise<string> {
    const [row] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, authorId, text, clearedAt, createdAt })
      .returning({ id: doubts.id });
    return row!.id;
  }

  async function vote(doubtId: string, userId: string) {
    await getDb().insert(doubtVotes).values({ doubtId, userId });
  }

  async function createLine(lectureId: string, startMs: number, text: string): Promise<string> {
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: startMs,
        startMs,
        endMs: startMs + 5_000,
        text,
        transcription: "transcribed",
        audioPath: `lectures/${lectureId}/${startMs}.webm`,
      })
      .returning({ id: segments.id });
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs, endMs: startMs + 5_000, text })
      .returning({ id: transcriptLines.id });
    return line!.id;
  }

  it("shows the line a doubt was asked from, else the line Echo answered from", async () => {
    const teacherId = await createUser("Ms Verma", "teacher");
    const classId = await createClass(teacherId, "7-B");
    const plants = await createLecture(classId, "Nutrition in Plants", "published");
    const authorId = await joinedStudent(classId, "Aarav");
    const pores = await createLine(plants, 40_000, "Leaves have tiny pores called stomata.");
    const gases = await createLine(plants, 45_000, "Air goes in and out through them.");
    const [askedFrom] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId: plants, authorId, text: "Explain this simply", contextLineId: gases, citedLineId: pores })
      .returning({ id: doubts.id });
    const [answeredFrom] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId: plants, authorId, text: "Explain this simply", citedLineId: pores })
      .returning({ id: doubts.id });

    const listed = await listOpenClassDoubts(classId);
    const lineOf = Object.fromEntries(listed.map((doubt) => [doubt.id, doubt.line]));

    expect(lineOf).toEqual({
      [askedFrom!.id]: { id: gases, startMs: 45_000, text: "Air goes in and out through them." },
      [answeredFrom!.id]: { id: pores, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
    });
  });

  it("lists open doubts on shared lectures with their lecture, most votes first, then newest", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology");
    const riya = await joinedStudent(biology, "Riya");
    const kabir = await joinedStudent(biology, "Kabir");
    const plants = await createLecture(biology, "Nutrition in Plants", "published");
    const cells = await createLecture(biology, "Cells", "published");
    const older = await postDoubt(biology, plants, riya, "Why is it green?", { createdAt: new Date("2026-11-01T00:00:00Z") });
    const newer = await postDoubt(biology, cells, riya, "What is a nucleus?", { createdAt: new Date("2026-11-02T00:00:00Z") });
    const popular = await postDoubt(biology, plants, kabir, "Where does the oxygen go?");
    await vote(popular, riya);
    await vote(popular, kabir);
    await vote(older, kabir);

    const open = await listOpenClassDoubts(biology);

    expect(open.map((doubt) => OpenClassDoubt.parse(doubt))).toEqual([
      {
        id: popular,
        text: "Where does the oxygen go?",
        line: null,
        voteCount: 2,
        lectureId: plants,
        lectureTitle: "Nutrition in Plants",
        teacherReply: null,
      },
      {
        id: older,
        text: "Why is it green?",
        line: null,
        voteCount: 1,
        lectureId: plants,
        lectureTitle: "Nutrition in Plants",
        teacherReply: null,
      },
      { id: newer, text: "What is a nucleus?", line: null, voteCount: 0, lectureId: cells, lectureTitle: "Cells", teacherReply: null },
    ]);
  });

  it("leaves out doubts taken up in class, doubts on unshared lectures, and other classes' doubts", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology");
    const physics = await createClass(teacherId, "Physics");
    const riya = await joinedStudent(biology, "Riya");
    const shared = await createLecture(biology, "Nutrition in Plants", "published");
    const draft = await createLecture(biology, "Draft", "draft");
    const otherClass = await createLecture(physics, "Motion", "published");
    const open = await postDoubt(biology, shared, riya, "Why is it green?");
    await postDoubt(biology, shared, riya, "Taken up already", { clearedAt: new Date() });
    await postDoubt(biology, draft, riya, "On an unshared lecture");
    await postDoubt(physics, otherClass, riya, "In another class");

    expect((await listOpenClassDoubts(biology)).map((doubt) => doubt.id)).toEqual([open]);
  });

  it("lists exactly as many doubts as the class card counts", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology");
    const riya = await joinedStudent(biology, "Riya");
    const shared = await createLecture(biology, "Nutrition in Plants", "published");
    await postDoubt(biology, shared, riya, "One");
    await postDoubt(biology, shared, riya, "Two");
    await postDoubt(biology, shared, riya, "Cleared", { clearedAt: new Date() });

    const [card] = await listTeacherClassCards(teacherId);

    expect(await listOpenClassDoubts(biology)).toHaveLength(card!.openDoubtCount);
  });

  it("never carries a student's name or id", async () => {
    const teacherId = await createUser("Mrs Iyer", "teacher");
    const biology = await createClass(teacherId, "Biology");
    const riya = await joinedStudent(biology, "Riya Sharma");
    const doubtId = await postDoubt(biology, await createLecture(biology, "Plants", "published"), riya, "Why?");
    await vote(doubtId, riya);

    const serialized = JSON.stringify(await listOpenClassDoubts(biology));

    expect(serialized).not.toContain(riya);
    expect(serialized).not.toContain("Riya Sharma");
  });
});
