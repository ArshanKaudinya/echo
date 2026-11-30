import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { ClassDoubt, ClassDoubtResponse } from "@/contracts/student";
import { getDb, getPool } from "@/db/client";
import {
  classes,
  doubtVotes,
  doubts,
  lectures,
  memberships,
  questions,
  segments,
  transcriptLines,
  users,
} from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { listClassDoubts } from "@/server/doubts/class-doubts";
import { DELETE as removeVote, PUT as addVote } from "./[doubtId]/vote/route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("Class doubts and votes against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function createClassFor(teacher: SessionUser): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function join(classId: string, student: SessionUser) {
    await getDb().insert(memberships).values({ classId, userId: student.userId });
  }

  async function createLecture(classId: string, topic: string): Promise<string> {
    const [row] = await getDb()
      .insert(lectures)
      .values({ classId, topic, status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    if (!row) throw new Error("lecture insert returned nothing");
    return row.id;
  }

  async function createLine(lectureId: string, startMs: number, text: string): Promise<string> {
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: 0,
        startMs: 0,
        endMs: 60_000,
        text,
        transcription: "transcribed",
        audioPath: "test/chunk.m4a",
      })
      .returning({ id: segments.id });
    if (!segment) throw new Error("segment insert returned nothing");
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment.id, startMs, endMs: startMs + 4_000, text })
      .returning({ id: transcriptLines.id });
    if (!line) throw new Error("line insert returned nothing");
    return line.id;
  }

  async function askQuestion(classId: string, lectureId: string, student: SessionUser, finalText: string, answer: string) {
    const [row] = await getDb()
      .insert(questions)
      .values({ classId, lectureId, studentId: student.userId, heardText: finalText, finalText, answer })
      .returning({ id: questions.id });
    if (!row) throw new Error("question insert returned nothing");
    return row.id;
  }

  async function postDoubt(
    classId: string,
    lectureId: string,
    author: SessionUser,
    text: string,
    links: { questionId?: string; citedLineId?: string; createdAt?: Date; clearedAt?: Date } = {},
  ): Promise<string> {
    const [row] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, authorId: author.userId, text, ...links })
      .returning({ id: doubts.id });
    if (!row) throw new Error("doubt insert returned nothing");
    return row.id;
  }

  function voteRequest(method: "PUT" | "DELETE"): Request {
    return new Request("http://echo.test", { method });
  }

  function doubtParams(doubtId: string) {
    return { params: Promise.resolve({ doubtId }) };
  }

  it("lists a doubt with its cited line, never its author's private answer", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const lineId = await createLine(lectureId, 42_000, "Raising the pressure favours fewer gas moles.");
    const questionId = await askQuestion(
      classId,
      lectureId,
      riya,
      "Why does pressure shift equilibrium?",
      "Pressure shifts it to fewer gas moles.",
    );
    await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?", { questionId, citedLineId: lineId });

    const listed = await listClassDoubts(lectureId, riya.userId);

    expect(listed).toEqual([
      {
        id: expect.any(String),
        text: "Why does pressure shift equilibrium?",
        citedLine: { id: lineId, startMs: 42_000, text: "Raising the pressure favours fewer gas moles." },
        voteCount: 0,
        votedByMe: false,
        postedByMe: true,
        cleared: false,
        teacherReply: null,
        createdAt: expect.any(String),
      },
    ]);
    expect(JSON.stringify(listed)).not.toContain("Pressure shifts it to fewer gas moles.");
  });

  it("lists a doubt with no question and no cited line with a null line", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    await postDoubt(classId, lectureId, riya, "What is Kc?", { clearedAt: new Date() });

    const listed = await listClassDoubts(lectureId, arjun.userId);

    expect(listed).toEqual([
      {
        id: expect.any(String),
        text: "What is Kc?",
        citedLine: null,
        voteCount: 0,
        votedByMe: false,
        postedByMe: false,
        cleared: true,
        teacherReply: null,
        createdAt: expect.any(String),
      },
    ]);
  });

  it("lists only the given lecture's doubts", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const equilibrium = await createLecture(classId, "Le Chatelier's Principle");
    const catalysis = await createLecture(classId, "Catalysts");
    await postDoubt(classId, equilibrium, riya, "Why does pressure shift equilibrium?");
    await postDoubt(classId, catalysis, riya, "What is a catalyst?");

    const listed = await listClassDoubts(equilibrium, riya.userId);

    expect(listed.map((doubt) => doubt.text)).toEqual(["Why does pressure shift equilibrium?"]);
  });

  it("ranks doubts by votes, then newest first", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    const meera = await createUser("Meera", "student");
    for (const student of [riya, arjun, meera]) await join(classId, student);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const oldest = await postDoubt(classId, lectureId, riya, "What is a catalyst?", {
      createdAt: new Date("2026-11-01T09:00:00Z"),
    });
    const popular = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?", {
      createdAt: new Date("2026-11-02T09:00:00Z"),
    });
    const newest = await postDoubt(classId, lectureId, riya, "What is Kc?", {
      createdAt: new Date("2026-11-03T09:00:00Z"),
    });
    for (const classmate of [arjun, meera]) {
      actAs(classmate);
      await addVote(voteRequest("PUT"), doubtParams(popular));
    }

    const listed = await listClassDoubts(lectureId, arjun.userId);

    expect(listed.map((doubt) => [doubt.id, doubt.voteCount, doubt.votedByMe])).toEqual([
      [popular, 2, true],
      [newest, 0, false],
      [oldest, 0, false],
    ]);
  });

  it("counts a classmate's double vote once and shows it as theirs", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(arjun);

    await addVote(voteRequest("PUT"), doubtParams(doubtId));
    const second = await addVote(voteRequest("PUT"), doubtParams(doubtId));

    expect(second.status).toBe(200);
    expect(ClassDoubtResponse.parse(await second.json()).doubt).toMatchObject({
      voteCount: 1,
      votedByMe: true,
      postedByMe: false,
    });
    expect(await listClassDoubts(lectureId, riya.userId)).toMatchObject([
      { voteCount: 1, votedByMe: false, postedByMe: true },
    ]);
  });

  it("takes back a vote, and taking it back again changes nothing", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(arjun);
    await addVote(voteRequest("PUT"), doubtParams(doubtId));

    await removeVote(voteRequest("DELETE"), doubtParams(doubtId));
    const again = await removeVote(voteRequest("DELETE"), doubtParams(doubtId));

    expect(again.status).toBe(200);
    expect(ClassDoubtResponse.parse(await again.json()).doubt).toMatchObject({ voteCount: 0, votedByMe: false });
  });

  it("allows a vote on a doubt the teacher has cleared", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "What is Kc?", { clearedAt: new Date() });
    actAs(arjun);

    const response = await addVote(voteRequest("PUT"), doubtParams(doubtId));

    expect(response.status).toBe(200);
    expect(ClassDoubtResponse.parse(await response.json()).doubt).toMatchObject({ voteCount: 1, cleared: true });
  });

  it("refuses a vote on your own doubt", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(riya);

    const response = await addVote(voteRequest("PUT"), doubtParams(doubtId));
    const votes = await getDb().select().from(doubtVotes).where(eq(doubtVotes.doubtId, doubtId));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "conflict", message: "This is your doubt." } });
    expect(votes).toEqual([]);
  });

  it("hides a doubt from a student who hasn't joined its class", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(await createUser("Outsider", "student"));

    const response = await addVote(voteRequest("PUT"), doubtParams(doubtId));
    const votes = await getDb().select().from(doubtVotes).where(eq(doubtVotes.doubtId, doubtId));

    expect(response.status).toBe(404);
    expect(votes).toEqual([]);
  });

  it("lets only students vote", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    await join(classId, riya);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(teacher);

    const response = await addVote(voteRequest("PUT"), doubtParams(doubtId));

    expect(response.status).toBe(403);
  });

  it("never sends or returns a doubt's author", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const riya = await createUser("Riya", "student");
    const arjun = await createUser("Arjun", "student");
    await join(classId, riya);
    await join(classId, arjun);
    const lectureId = await createLecture(classId, "Le Chatelier's Principle");
    const doubtId = await postDoubt(classId, lectureId, riya, "Why does pressure shift equilibrium?");
    actAs(arjun);

    const voted = await (await addVote(voteRequest("PUT"), doubtParams(doubtId))).text();
    const unvoted = await (await removeVote(voteRequest("DELETE"), doubtParams(doubtId))).text();
    const listedForClassmate = await listClassDoubts(lectureId, arjun.userId);
    const listedForAuthor = await listClassDoubts(lectureId, riya.userId);

    expect(voted).toContain("Why does pressure shift equilibrium?");
    expect([listedForClassmate.length, listedForAuthor.length]).toEqual([1, 1]);
    for (const body of [voted, unvoted]) {
      expect(body).not.toContain(riya.userId);
      expect(body).not.toContain("Riya");
    }
    for (const doubt of [...listedForClassmate, ...listedForAuthor]) {
      expect(Object.keys(doubt).sort()).toEqual(Object.keys(ClassDoubt.shape).sort());
      expect(JSON.stringify(doubt)).not.toContain(riya.userId);
    }
  });
});
