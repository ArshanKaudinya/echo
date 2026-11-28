import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LectureStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { DELETE as discardLecture } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("DELETE /api/lectures/[lectureId] against a real database", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-discard-audio-"));
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    vi.stubEnv("AUDIO_STORAGE_DIR", audioDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
    await rm(audioDir, { recursive: true, force: true });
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

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  async function createClass(teacher: SessionUser): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    return row!.id;
  }

  async function createLecture(classId: string, status: LectureStatus): Promise<string> {
    const [row] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Equilibrium", status, publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    return row!.id;
  }

  async function addSegment(lectureId: string, position: number, { audioSaved }: { audioSaved: boolean }) {
    const audioKey = `lectures/${lectureId}/${String(position).padStart(4, "0")}.webm`;
    const [segment] = await getDb()
      .insert(segments)
      .values({ lectureId, position, startMs: position * 30_000, endMs: (position + 1) * 30_000, text: "Le Chatelier.", transcription: "transcribed", audioPath: audioKey })
      .returning({ id: segments.id });
    await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs: position * 30_000, endMs: position * 30_000 + 5_000, text: "Le Chatelier." });
    if (audioSaved) {
      await mkdir(path.join(audioDir, "lectures", lectureId), { recursive: true });
      await writeFile(path.join(audioDir, audioKey), new Uint8Array([1, 2, 3, 4]));
    }
  }

  function storedAudioOf(lectureId: string): Promise<string[]> {
    return readdir(path.join(audioDir, "lectures", lectureId)).catch(() => []);
  }

  function discard(lectureId: string) {
    return discardLecture(new Request("http://echo.test", { method: "DELETE" }), { params: Promise.resolve({ lectureId }) });
  }

  it.each(["recording", "draft"] as const)("discards a %s lecture with its segments, lines and audio", async (status) => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await createLecture(await createClass(teacher), status);
    await addSegment(lectureId, 0, { audioSaved: true });
    await addSegment(lectureId, 1, { audioSaved: true });
    actAs(teacher);

    const response = await discard(lectureId);

    expect(response.status).toBe(204);
    expect(await getDb().select().from(lectures).where(eq(lectures.id, lectureId))).toEqual([]);
    expect(await getDb().select().from(segments).where(eq(segments.lectureId, lectureId))).toEqual([]);
    expect(await getDb().select().from(transcriptLines).where(eq(transcriptLines.lectureId, lectureId))).toEqual([]);
    expect(await storedAudioOf(lectureId)).toEqual([]);
  });

  it("still discards when a segment's audio is already gone", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await createLecture(await createClass(teacher), "draft");
    await addSegment(lectureId, 0, { audioSaved: false });
    await addSegment(lectureId, 1, { audioSaved: true });
    actAs(teacher);

    const response = await discard(lectureId);

    expect(response.status).toBe(204);
    expect(await getDb().select().from(lectures).where(eq(lectures.id, lectureId))).toEqual([]);
    expect(await storedAudioOf(lectureId)).toEqual([]);
  });

  it("refuses a published lecture with 409 and keeps its audio", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await createLecture(await createClass(teacher), "published");
    await addSegment(lectureId, 0, { audioSaved: true });
    actAs(teacher);

    const response = await discard(lectureId);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: { code: "conflict", message: "Shared lectures can't be discarded." } });
    expect(await getDb().select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lectureId))).toEqual([{ id: lectureId }]);
    expect(await storedAudioOf(lectureId)).toEqual(["0000.webm"]);
  });

  it("hides the lecture from another teacher with 404", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const lectureId = await createLecture(await createClass(owner), "draft");
    await addSegment(lectureId, 0, { audioSaved: true });
    actAs(await createUser("Mr Rao", "teacher"));

    const response = await discard(lectureId);

    expect(response.status).toBe(404);
    expect(await getDb().select().from(segments).where(eq(segments.lectureId, lectureId))).toHaveLength(1);
    expect(await storedAudioOf(lectureId)).toEqual(["0000.webm"]);
  });

  it("hides the lecture from a student of the class with 404", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const classId = await createClass(owner);
    const lectureId = await createLecture(classId, "draft");
    const riya = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId, userId: riya.userId });
    actAs(riya);

    const response = await discard(lectureId);

    expect(response.status).toBe(404);
    expect(await getDb().select({ id: lectures.id }).from(lectures).where(eq(lectures.id, lectureId))).toEqual([{ id: lectureId }]);
  });

  it("asks a signed-out visitor to sign in", async () => {
    actAs(null);

    expect((await discard(crypto.randomUUID())).status).toBe(401);
  });

  it("answers 404 for a lecture ID that is not a UUID", async () => {
    actAs(await createUser("Mrs Iyer", "teacher"));

    expect((await discard("not-a-lecture")).status).toBe(404);
  });
});
