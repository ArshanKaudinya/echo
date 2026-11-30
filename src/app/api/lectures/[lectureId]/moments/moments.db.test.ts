import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { KeyMomentResponse } from "@/contracts/moments";
import type { SessionUser } from "@/contracts/session";
import type { LectureStatus } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, keyMoments, lectures, memberships, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { listKeyMoments } from "@/server/moments/key-moments";
import { DELETE as deleteMoment, PATCH as titleMoment } from "./[momentId]/route";
import { POST as createMoment } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("key moments against a real database", () => {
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

  async function lectureOf(teacher: SessionUser, status: LectureStatus = "published") {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb()
      .insert(classes)
      .values({ name: "Science", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Photosynthesis", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return { classId: classRow!.id, lectureId: lecture!.id };
  }

  async function insertMoment(lectureId: string, atMs: number, title: string | null) {
    const [row] = await getDb().insert(keyMoments).values({ lectureId, atMs, title }).returning({ id: keyMoments.id });
    return row!.id;
  }

  function post(lectureId: string, body: unknown) {
    return createMoment(
      new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) }),
      { params: Promise.resolve({ lectureId }) },
    );
  }

  function patch(lectureId: string, momentId: string, body: unknown) {
    return titleMoment(
      new Request("http://echo.test", { method: "PATCH", body: JSON.stringify(body) }),
      { params: Promise.resolve({ lectureId, momentId }) },
    );
  }

  function del(lectureId: string, momentId: string) {
    return deleteMoment(new Request("http://echo.test", { method: "DELETE" }), {
      params: Promise.resolve({ lectureId, momentId }),
    });
  }

  it("lets the recorder mark an untitled moment while the lecture is still recording", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher, "recording");
    actAs(teacher);

    const response = await post(lectureId, { atMs: 84_000, title: null });

    expect(response.status).toBe(201);
    const { moment } = KeyMomentResponse.parse(await response.json());
    expect(moment).toMatchObject({ atMs: 84_000, title: null });
    expect(await listKeyMoments(lectureId)).toEqual([moment]);
  });

  it("creates a titled moment, then renames it", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    actAs(teacher);

    const created = KeyMomentResponse.parse(await (await post(lectureId, { atMs: 12_000, title: "  Why leaves are green " })).json());
    const renamed = await patch(lectureId, created.moment.id, { title: "Chlorophyll" });

    expect(created.moment.title).toBe("Why leaves are green");
    expect(renamed.status).toBe(200);
    expect(KeyMomentResponse.parse(await renamed.json()).moment).toEqual({ ...created.moment, title: "Chlorophyll" });
  });

  it("refuses a fourth titled moment but still takes an untitled mark", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    await insertMoment(lectureId, 1_000, "Light");
    await insertMoment(lectureId, 2_000, "Water");
    await insertMoment(lectureId, 3_000, "Carbon dioxide");
    actAs(teacher);

    const fourthTitled = await post(lectureId, { atMs: 4_000, title: "Glucose" });
    const untitled = await post(lectureId, { atMs: 5_000, title: null });

    expect(fourthTitled.status).toBe(409);
    expect(await fourthTitled.json()).toMatchObject({ error: { code: "conflict" } });
    expect(untitled.status).toBe(201);
    expect((await listKeyMoments(lectureId)).map((moment) => moment.title)).toEqual([
      "Light",
      "Water",
      "Carbon dioxide",
      null,
    ]);
  });

  it("refuses to title a marked moment when three are titled, but renaming one of the three still works", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    const lightId = await insertMoment(lectureId, 1_000, "Light");
    await insertMoment(lectureId, 2_000, "Water");
    await insertMoment(lectureId, 3_000, "Carbon dioxide");
    const markedId = await insertMoment(lectureId, 4_000, null);
    actAs(teacher);

    const titling = await patch(lectureId, markedId, { title: "Glucose" });
    const renaming = await patch(lectureId, lightId, { title: "Sunlight" });

    expect(titling.status).toBe(409);
    expect(renaming.status).toBe(200);
    const [marked] = await getDb().select({ title: keyMoments.title }).from(keyMoments).where(eq(keyMoments.id, markedId));
    expect(marked!.title).toBeNull();
  });

  it("deletes a moment, and a second delete is a 404", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    const momentId = await insertMoment(lectureId, 1_000, "Light");
    actAs(teacher);

    const first = await del(lectureId, momentId);
    const second = await del(lectureId, momentId);

    expect(first.status).toBe(204);
    expect(second.status).toBe(404);
    expect(await listKeyMoments(lectureId)).toEqual([]);
  });

  it("forbids students, even members of the class", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { classId, lectureId } = await lectureOf(teacher);
    const momentId = await insertMoment(lectureId, 1_000, null);
    const student = await createUser("Aarav", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);

    const responses = [
      await post(lectureId, { atMs: 2_000, title: "Mine" }),
      await patch(lectureId, momentId, { title: "Mine" }),
      await del(lectureId, momentId),
    ];

    expect(responses.map((response) => response.status)).toEqual([403, 403, 403]);
    expect(await listKeyMoments(lectureId)).toEqual([{ id: momentId, atMs: 1_000, title: null }]);
  });

  it("hides another teacher's lecture and moments behind a 404", async () => {
    const owner = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(owner);
    const momentId = await insertMoment(lectureId, 1_000, null);
    const otherTeacher = await createUser("Mr Iyer", "teacher");
    actAs(otherTeacher);

    const responses = [
      await post(lectureId, { atMs: 2_000, title: null }),
      await patch(lectureId, momentId, { title: "Mine" }),
      await del(lectureId, momentId),
    ];

    expect(responses.map((response) => response.status)).toEqual([404, 404, 404]);
    expect(await listKeyMoments(lectureId)).toEqual([{ id: momentId, atMs: 1_000, title: null }]);
  });

  it("treats a moment from another of the teacher's lectures as not found", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    const { lectureId: otherLectureId } = await lectureOf(teacher);
    const momentId = await insertMoment(otherLectureId, 1_000, null);
    actAs(teacher);

    const titled = await patch(lectureId, momentId, { title: "Wrong lecture" });
    const deleted = await del(lectureId, momentId);

    expect([titled.status, deleted.status]).toEqual([404, 404]);
  });

  it("rejects an empty title and a negative time", async () => {
    const teacher = await createUser("Ms Rao", "teacher");
    const { lectureId } = await lectureOf(teacher);
    const momentId = await insertMoment(lectureId, 1_000, null);
    actAs(teacher);

    const negative = await post(lectureId, { atMs: -1, title: null });
    const blank = await patch(lectureId, momentId, { title: "   " });

    expect([negative.status, blank.status]).toEqual([400, 400]);
  });
});
