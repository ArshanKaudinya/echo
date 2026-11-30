import { and, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectureProgress, lectures, memberships, segments, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as saveProgress } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("POST /api/lectures/[lectureId]/progress against a real database", () => {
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
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    if (!row) throw new Error("user insert returned nothing");
    createdUserIds.push(row.id);
    return { userId: row.id, name, role };
  }

  async function createLecture(teacher: SessionUser, status: LectureStatus): Promise<{ classId: string; lectureId: string }> {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [klass] = await getDb()
      .insert(classes)
      .values({ name: "Class 10 B", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    if (!klass) throw new Error("class insert returned nothing");
    const [lecture] = await getDb()
      .insert(lectures)
      .values({
        classId: klass.id,
        topic: "Le Chatelier's Principle",
        status,
        publishedAt: status === "published" ? new Date() : null,
      })
      .returning({ id: lectures.id });
    if (!lecture) throw new Error("lecture insert returned nothing");
    return { classId: klass.id, lectureId: lecture.id };
  }

  async function join(student: SessionUser, classId: string) {
    await getDb().insert(memberships).values({ classId, userId: student.userId });
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function post(lectureId: string, body: string, contentType: string) {
    return saveProgress(
      new Request("http://echo.test", { method: "POST", body, headers: { "content-type": contentType } }),
      { params: Promise.resolve({ lectureId }) },
    );
  }

  async function storedPosition(student: SessionUser, lectureId: string): Promise<number | undefined> {
    const [row] = await getDb()
      .select({ positionMs: lectureProgress.positionMs })
      .from(lectureProgress)
      .where(and(eq(lectureProgress.userId, student.userId), eq(lectureProgress.lectureId, lectureId)));
    return row?.positionMs;
  }

  it("refuses a visitor who isn't signed in", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await createLecture(teacher, "published");
    actAs(null);

    const response = await post(lectureId, JSON.stringify({ positionMs: 1_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(401);
  });

  it("refuses a teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await createLecture(teacher, "published");
    actAs(teacher);

    const response = await post(lectureId, JSON.stringify({ positionMs: 1_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(403);
  });

  it("hides a lecture from a student who hasn't joined its class", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const outsider = await createUser("Ravi", "student");
    const { lectureId } = await createLecture(teacher, "published");
    actAs(outsider);

    const response = await post(lectureId, JSON.stringify({ positionMs: 1_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(404);
    expect(await storedPosition(outsider, lectureId)).toBeUndefined();
  });

  it("hides a draft lecture from a member", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const student = await createUser("Asha", "student");
    const { classId, lectureId } = await createLecture(teacher, "draft");
    await join(student, classId);
    actAs(student);

    const response = await post(lectureId, JSON.stringify({ positionMs: 1_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(404);
  });

  it("treats a malformed lecture id as not found", async () => {
    const student = await createUser("Asha", "student");
    actAs(student);

    const response = await post("not-a-uuid", JSON.stringify({ positionMs: 1_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(404);
  });

  it("rejects a position that isn't whole milliseconds", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const student = await createUser("Asha", "student");
    const { classId, lectureId } = await createLecture(teacher, "published");
    await join(student, classId);
    actAs(student);

    const response = await post(lectureId, JSON.stringify({ positionMs: 12.5, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(400);
  });

  it("saves the position from a JSON request", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const student = await createUser("Asha", "student");
    const { classId, lectureId } = await createLecture(teacher, "published");
    await join(student, classId);
    actAs(student);

    const response = await post(lectureId, JSON.stringify({ positionMs: 42_000, listenedDeltaMs: 0 }), "application/json");

    expect(response.status).toBe(204);
    expect(await storedPosition(student, lectureId)).toBe(42_000);
  });

  it("saves the position from a sendBeacon text/plain body", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const student = await createUser("Asha", "student");
    const { classId, lectureId } = await createLecture(teacher, "published");
    await join(student, classId);
    actAs(student);

    const response = await post(lectureId, JSON.stringify({ positionMs: 75_250, listenedDeltaMs: 0 }), "text/plain;charset=UTF-8");

    expect(response.status).toBe(204);
    expect(await storedPosition(student, lectureId)).toBe(75_250);
  });

  it("adds each save's listened time, up to the lecture's length", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const student = await createUser("Asha", "student");
    const { classId, lectureId } = await createLecture(teacher, "published");
    await getDb().insert(segments).values({
      lectureId,
      position: 0,
      startMs: 0,
      endMs: 60_000,
      text: "Pressure shifts the equilibrium.",
      transcription: "transcribed",
      audioPath: `lectures/${lectureId}/0000.webm`,
    });
    await join(student, classId);
    actAs(student);

    await post(lectureId, JSON.stringify({ positionMs: 30_000, listenedDeltaMs: 30_000 }), "application/json");
    await post(lectureId, JSON.stringify({ positionMs: 10_000, listenedDeltaMs: 0 }), "application/json");
    const response = await post(lectureId, JSON.stringify({ positionMs: 60_000, listenedDeltaMs: 50_000 }), "application/json");
    const [row] = await getDb()
      .select({ positionMs: lectureProgress.positionMs, listenedMs: lectureProgress.listenedMs })
      .from(lectureProgress)
      .where(and(eq(lectureProgress.userId, student.userId), eq(lectureProgress.lectureId, lectureId)));

    expect(response.status).toBe(204);
    expect(row).toEqual({ positionMs: 60_000, listenedMs: 60_000 });
  });
});
