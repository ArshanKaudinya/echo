import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import { LectureResponse } from "@/contracts/lectures";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { PATCH as renameLecture } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("PATCH /api/lectures/[lectureId] against a real database", () => {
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

  async function lectureOf(teacher: SessionUser, status: LectureStatus) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Biology", code, teacherId: teacher.userId }).returning();
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Photosynthesis", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return { classId: classRow!.id, lectureId: lecture!.id };
  }

  function rename(lectureId: string, body: unknown) {
    return renameLecture(new Request("http://echo.test", { method: "PATCH", body: JSON.stringify(body) }), {
      params: Promise.resolve({ lectureId }),
    });
  }

  async function storedTopic(lectureId: string) {
    const [row] = await getDb().select({ topic: lectures.topic }).from(lectures).where(eq(lectures.id, lectureId));
    return row?.topic;
  }

  it.each<LectureStatus>(["recording", "draft", "published"])("renames a %s lecture, trimming the topic", async (status) => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(teacher, status);
    actAs(teacher);

    const response = await rename(lectureId, { topic: "  Light reactions  " });

    expect(response.status).toBe(200);
    expect(LectureResponse.parse(await response.json()).lecture).toMatchObject({ id: lectureId, topic: "Light reactions", status });
    expect(await storedTopic(lectureId)).toBe("Light reactions");
  });

  it("refuses a blank topic with 400", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(teacher, "draft");
    actAs(teacher);

    const response = await rename(lectureId, { topic: "  " });

    expect(response.status).toBe(400);
    expect(await storedTopic(lectureId)).toBe("Photosynthesis");
  });

  it("answers 404 to another teacher", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(owner, "published");
    actAs(await createUser("Mr Rao", "teacher"));

    const response = await rename(lectureId, { topic: "Taken over" });

    expect(response.status).toBe(404);
    expect(await storedTopic(lectureId)).toBe("Photosynthesis");
  });

  it("refuses a student of the class with 403", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId } = await lectureOf(owner, "published");
    const student = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    const response = await rename(lectureId, { topic: "Renamed by a student" });

    expect(response.status).toBe(403);
    expect(await storedTopic(lectureId)).toBe("Photosynthesis");
  });

  it("answers 404 to a malformed or unknown lecture id", async () => {
    actAs(await createUser("Mrs Iyer", "teacher"));

    expect((await rename("not-a-uuid", { topic: "Light reactions" })).status).toBe(404);
    expect((await rename(crypto.randomUUID(), { topic: "Light reactions" })).status).toBe(404);
  });
});
