import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray, like, or } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, rateLimits, segments, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { GET as streamAudio } from "../audio/[...key]/route";
import { POST as endLecture } from "./[lectureId]/end/route";
import { POST as publishLecture } from "./[lectureId]/publish/route";
import { POST as retranscribeLecture } from "./[lectureId]/retranscribe/route";

const adapters = vi.hoisted(() => ({
  speechToText: { isConfigured: () => true, transcribe: vi.fn() },
  embeddings: { isConfigured: vi.fn(), embed: vi.fn() },
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("@/server/adapters", () => ({ getSpeechToText: () => adapters.speechToText, getEmbeddings: () => adapters.embeddings }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("lecture routes refuse anyone but the class's teacher", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-ownership-audio-"));
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    vi.stubEnv("AUDIO_STORAGE_DIR", audioDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    adapters.embeddings.embed.mockReset();
    adapters.speechToText.transcribe.mockReset();
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) {
      await getDb()
        .delete(rateLimits)
        .where(or(...userIds.map((userId) => like(rateLimits.key, `%:${userId}%`))));
      await getDb().delete(users).where(inArray(users.id, userIds));
    }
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

  function actAs(user: SessionUser) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  /** A class whose teacher has a lecture in the given status with one silent recorded part saved to disk. */
  async function lectureOf(teacher: SessionUser, status: "recording" | "draft") {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: classRow!.id, topic: "Equilibrium", status })
      .returning({ id: lectures.id });
    const audioKey = `lectures/${lecture!.id}/0000.webm`;
    await getDb()
      .insert(segments)
      .values({ lectureId: lecture!.id, position: 0, startMs: 0, endMs: 30_000, text: "", transcription: "transcribed", audioPath: audioKey });
    await mkdir(path.join(audioDir, "lectures", lecture!.id), { recursive: true });
    await writeFile(path.join(audioDir, audioKey), new Uint8Array([1, 2, 3, 4]));
    return { classId: classRow!.id, lectureId: lecture!.id, audioKey };
  }

  function end(lectureId: string) {
    return endLecture(new Request("http://echo.test", { method: "POST", body: JSON.stringify({ recordedParts: 1 }) }), { params: Promise.resolve({ lectureId }) });
  }

  function publish(lectureId: string) {
    return publishLecture(new Request("http://echo.test", { method: "POST", body: JSON.stringify({ acceptGaps: false }) }), { params: Promise.resolve({ lectureId }) });
  }

  function retranscribe(lectureId: string) {
    return retranscribeLecture(new Request("http://echo.test", { method: "POST" }), { params: Promise.resolve({ lectureId }) });
  }

  function playAudio(audioKey: string) {
    return streamAudio(new Request("http://echo.test"), { params: Promise.resolve({ key: audioKey.split("/") }) });
  }

  it("lets another teacher neither end, publish, retranscribe nor play a lecture", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { lectureId, audioKey } = await lectureOf(owner, "recording");
    actAs(await createUser("Mr Rao", "teacher"));

    const statuses = [
      (await end(lectureId)).status,
      (await publish(lectureId)).status,
      (await retranscribe(lectureId)).status,
      (await playAudio(audioKey)).status,
    ];
    const [stored] = await getDb().select({ status: lectures.status }).from(lectures).where(eq(lectures.id, lectureId));
    const remaining = await getDb().select().from(segments).where(eq(segments.lectureId, lectureId));

    expect(statuses).toEqual([404, 404, 404, 404]);
    expect(stored).toEqual({ status: "recording" });
    expect(remaining).toHaveLength(1);
  });

  it("refuses a student of the class, even for a draft's audio", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId, audioKey } = await lectureOf(owner, "draft");
    const riya = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId, userId: riya.userId });
    actAs(riya);

    const statuses = [
      (await end(lectureId)).status,
      (await publish(lectureId)).status,
      (await retranscribe(lectureId)).status,
      (await playAudio(audioKey)).status,
    ];

    expect(statuses).toEqual([403, 403, 403, 404]);
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(adapters.speechToText.transcribe).not.toHaveBeenCalled();
  });

  it("refuses a student who hasn't joined the class", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { lectureId, audioKey } = await lectureOf(owner, "draft");
    actAs(await createUser("Outsider", "student"));

    const statuses = [
      (await end(lectureId)).status,
      (await publish(lectureId)).status,
      (await retranscribe(lectureId)).status,
      (await playAudio(audioKey)).status,
    ];

    expect(statuses).toEqual([403, 403, 403, 404]);
  });

  it("lets the class's teacher do all four", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { lectureId, audioKey } = await lectureOf(owner, "recording");
    actAs(owner);

    const ended = await end(lectureId);
    const played = await playAudio(audioKey);
    const retranscribed = await retranscribe(lectureId);
    const published = await publish(lectureId);

    expect([ended.status, played.status, retranscribed.status, published.status]).toEqual([200, 200, 200, 200]);
  });
});
