import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectureProgress, lectures, memberships, questions, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { GET as listClasses } from "../../route";
import { DELETE as leaveClass } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("DELETE /api/classes/[classId]/membership against a real database", () => {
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
    const [row] = await getDb().insert(classes).values({ name: "Biology", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function join(classId: string, student: SessionUser) {
    await getDb().insert(memberships).values({ classId, userId: student.userId });
  }

  function leave(classId: string) {
    return leaveClass(new Request("http://echo.test", { method: "DELETE" }), { params: Promise.resolve({ classId }) });
  }

  it("removes the student's membership so the class leaves their list", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const student = await createUser("Riya", "student");
    await join(classId, student);
    actAs(student);

    const response = await leave(classId);
    const listed = await (await listClasses()).json();

    expect(response.status).toBe(204);
    expect(listed).toEqual({ classes: [] });
  });

  it("keeps the student's questions, doubts and progress, and other members", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const student = await createUser("Riya", "student");
    const classmate = await createUser("Kabir", "student");
    await join(classId, student);
    await join(classId, classmate);
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Photosynthesis", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    const [question] = await getDb()
      .insert(questions)
      .values({ classId, lectureId: lecture!.id, studentId: student.userId, heardText: "Why?", finalText: "Why?" })
      .returning({ id: questions.id });
    await getDb()
      .insert(doubts)
      .values({ classId, lectureId: lecture!.id, questionId: question!.id, authorId: student.userId, text: "Why?" });
    await getDb().insert(lectureProgress).values({ userId: student.userId, lectureId: lecture!.id, positionMs: 30_000 });
    actAs(student);

    await leave(classId);

    expect(await getDb().select().from(questions).where(eq(questions.studentId, student.userId))).toHaveLength(1);
    expect(await getDb().select().from(doubts).where(eq(doubts.authorId, student.userId))).toHaveLength(1);
    expect(await getDb().select().from(lectureProgress).where(eq(lectureProgress.userId, student.userId))).toHaveLength(1);
    expect(await getDb().select().from(memberships).where(eq(memberships.classId, classId))).toEqual([
      expect.objectContaining({ userId: classmate.userId }),
    ]);
  });

  it("answers 404 when the student isn't a member, including after leaving", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const student = await createUser("Riya", "student");
    await join(classId, student);
    actAs(student);

    const first = await leave(classId);
    const second = await leave(classId);

    expect(first.status).toBe(204);
    expect(second.status).toBe(404);
  });

  it("answers 404 to a malformed or unknown class id", async () => {
    actAs(await createUser("Riya", "student"));

    expect((await leave("not-a-uuid")).status).toBe(404);
    expect((await leave(crypto.randomUUID())).status).toBe(404);
  });

  it("refuses a teacher with 403", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    actAs(teacher);

    expect((await leave(classId)).status).toBe(403);
  });
});
