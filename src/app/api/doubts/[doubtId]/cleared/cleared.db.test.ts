import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherClassDoubtResponse } from "@/contracts/teacher";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, doubtVotes, doubts, lectures, memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { listTeacherClassDoubts } from "@/server/teacher/teacher-class-doubts";
import { DELETE as undoTakenUp, PUT as takeUp } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("taking up a doubt in class against a real database", () => {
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

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function lectureOf(teacher: SessionUser) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb()
      .insert(classes)
      .values({ name: "Maths", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Fractions", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    return { classId: classRow!.id, lectureId: lecture!.id };
  }

  async function postDoubt(classId: string, lectureId: string, text: string, createdAt = new Date()) {
    const author = await createUser("Author", "student");
    await getDb().insert(memberships).values({ classId, userId: author.userId });
    const [doubt] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, authorId: author.userId, text, createdAt })
      .returning({ id: doubts.id });
    return doubt!.id;
  }

  async function vote(doubtId: string, times: number) {
    for (let index = 0; index < times; index += 1) {
      const voter = await createUser(`Voter ${index}`, "student");
      await getDb().insert(doubtVotes).values({ doubtId, userId: voter.userId });
    }
  }

  async function clearedAtOf(doubtId: string): Promise<Date | null> {
    const [row] = await getDb().select({ clearedAt: doubts.clearedAt }).from(doubts).where(eq(doubts.id, doubtId));
    return row!.clearedAt;
  }

  function clearedParams(doubtId: string) {
    return { params: Promise.resolve({ doubtId }) };
  }

  async function put(doubtId: string) {
    return takeUp(new Request("http://echo.test", { method: "PUT" }), clearedParams(doubtId));
  }

  async function del(doubtId: string) {
    return undoTakenUp(new Request("http://echo.test", { method: "DELETE" }), clearedParams(doubtId));
  }

  it("takes a doubt up and undoes it, both idempotently, keeping the first time it was taken up", async () => {
    const teacher = await createUser("Mr Das", "teacher");
    const { classId, lectureId } = await lectureOf(teacher);
    const doubtId = await postDoubt(classId, lectureId, "Why flip the second fraction?", new Date("2026-11-20T05:00:00Z"));
    await vote(doubtId, 2);
    actAs(teacher);

    const takenUp = await put(doubtId);
    const firstClearedAt = await clearedAtOf(doubtId);
    const takenUpAgain = await put(doubtId);
    const secondClearedAt = await clearedAtOf(doubtId);

    expect(takenUp.status).toBe(200);
    expect(TeacherClassDoubtResponse.parse(await takenUp.json())).toEqual({
      doubt: {
        id: doubtId,
        text: "Why flip the second fraction?",
        line: null,
        voteCount: 2,
        cleared: true,
        teacherReply: null,
        createdAt: "2026-11-20T05:00:00.000Z",
      },
    });
    expect(TeacherClassDoubtResponse.parse(await takenUpAgain.json()).doubt.cleared).toBe(true);
    expect(firstClearedAt).not.toBeNull();
    expect(secondClearedAt).toEqual(firstClearedAt);

    const undone = await del(doubtId);
    const undoneAgain = await del(doubtId);

    expect(undone.status).toBe(200);
    expect(TeacherClassDoubtResponse.parse(await undone.json()).doubt).toMatchObject({ cleared: false, voteCount: 2 });
    expect(TeacherClassDoubtResponse.parse(await undoneAgain.json()).doubt.cleared).toBe(false);
  });

  it("refuses another teacher with 404 and leaves the doubt alone", async () => {
    const owner = await createUser("Mr Das", "teacher");
    const stranger = await createUser("Ms Pillai", "teacher");
    const { classId, lectureId } = await lectureOf(owner);
    const doubtId = await postDoubt(classId, lectureId, "Why flip the second fraction?");
    actAs(stranger);

    const response = await put(doubtId);

    expect(response.status).toBe(404);
    expect(await clearedAtOf(doubtId)).toBeNull();
  });

  it("refuses a student with 403", async () => {
    const teacher = await createUser("Mr Das", "teacher");
    const { classId, lectureId } = await lectureOf(teacher);
    const doubtId = await postDoubt(classId, lectureId, "Why flip the second fraction?");
    const student = await createUser("Asha", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    expect((await put(doubtId)).status).toBe(403);
    expect((await del(doubtId)).status).toBe(403);
  });

  it("answers 401 when signed out and 404 for an id that isn't one", async () => {
    vi.mocked(getSession).mockResolvedValue(null);
    expect((await put(crypto.randomUUID())).status).toBe(401);

    actAs(await createUser("Mr Das", "teacher"));
    expect((await put("not-an-id")).status).toBe(404);
    expect((await put(crypto.randomUUID())).status).toBe(404);
  });

  it("lists not-taken-up doubts first, then by votes, then newest", async () => {
    const teacher = await createUser("Mr Das", "teacher");
    const { classId, lectureId } = await lectureOf(teacher);
    const otherLecture = await lectureOf(teacher);
    const takenUpPopular = await postDoubt(classId, lectureId, "Taken up, 3 votes", new Date("2026-11-20T05:00:00Z"));
    const olderOneVote = await postDoubt(classId, lectureId, "Older, 1 vote", new Date("2026-11-20T05:01:00Z"));
    const newerOneVote = await postDoubt(classId, lectureId, "Newer, 1 vote", new Date("2026-11-20T05:02:00Z"));
    const twoVotes = await postDoubt(classId, lectureId, "2 votes", new Date("2026-11-20T05:00:00Z"));
    await postDoubt(otherLecture.classId, otherLecture.lectureId, "Another lecture");
    await vote(takenUpPopular, 3);
    await vote(olderOneVote, 1);
    await vote(newerOneVote, 1);
    await vote(twoVotes, 2);
    actAs(teacher);
    await put(takenUpPopular);

    const listed = await listTeacherClassDoubts(lectureId);

    expect(listed.map((doubt) => [doubt.text, doubt.voteCount, doubt.cleared])).toEqual([
      ["2 votes", 2, false],
      ["Newer, 1 vote", 1, false],
      ["Older, 1 vote", 1, false],
      ["Taken up, 3 votes", 3, true],
    ]);
  });
});
