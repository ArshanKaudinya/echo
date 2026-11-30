import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { asc, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, segments, users } from "@/db/schema";
import { Deadline } from "@/server/deadline";
import { readLecture } from "./lectures";
import { retranscribeLecture } from "./retranscribe-lecture";

const adapters = vi.hoisted(() => ({
  speechToText: { isConfigured: vi.fn(), transcribe: vi.fn() },
  embeddings: { isConfigured: vi.fn(), embed: vi.fn() },
  getSpeechToText: vi.fn(),
}));

vi.mock("@/server/adapters", () => ({
  getSpeechToText: adapters.getSpeechToText,
  getEmbeddings: () => adapters.embeddings,
}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("retranscribeLecture against a real database", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-retranscribe-audio-"));
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    vi.stubEnv("AUDIO_STORAGE_DIR", audioDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    adapters.getSpeechToText.mockReset();
    adapters.getSpeechToText.mockReturnValue(adapters.speechToText);
    adapters.speechToText.isConfigured.mockReset();
    adapters.speechToText.transcribe.mockReset();
    adapters.embeddings.embed.mockReset();
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [Array.from({ length: EMBEDDING_DIMENSIONS }, () => 0.5)] });
  });

  afterEach(async () => {
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
    await rm(audioDir, { recursive: true, force: true });
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function draftLecture(): Promise<Lecture> {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning();
    if (!teacher) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.id }).returning();
    const [row] = await getDb().insert(lectures).values({ classId: classRow!.id, topic: "Equilibrium", status: "draft" }).returning();
    const lecture = row && (await readLecture(row.id));
    if (!lecture) throw new Error("lecture insert returned nothing");
    return lecture;
  }

  async function failedPart(lectureId: string, position: number): Promise<void> {
    const audioPath = `lectures/${lectureId}/${String(position).padStart(4, "0")}.webm`;
    await mkdir(path.join(audioDir, "lectures", lectureId), { recursive: true });
    await writeFile(path.join(audioDir, audioPath), new Uint8Array([position, 1, 2]));
    await getDb()
      .insert(segments)
      .values({
        lectureId,
        position,
        startMs: position * 30_000,
        endMs: (position + 1) * 30_000,
        text: "",
        transcription: "failed",
        audioPath,
      });
  }

  async function transcriptionsOf(lectureId: string) {
    const rows = await getDb()
      .select({ transcription: segments.transcription })
      .from(segments)
      .where(eq(segments.lectureId, lectureId))
      .orderBy(asc(segments.position));
    return rows.map((row) => row.transcription);
  }

  it("stops at the deadline and reports what it captioned, leaving the rest for the next call", async () => {
    const lecture = await draftLecture();
    await failedPart(lecture.id, 0);
    await failedPart(lecture.id, 1);
    await failedPart(lecture.id, 2);
    const transcribeUntil = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, value: { text: "Pressure shifts it.", words: [] } })
      .mockImplementation(
        (deadline: Deadline) =>
          new Promise((resolve) => {
            deadline.signal(60_000).addEventListener("abort", () => {
              resolve({ ok: false, reason: "provider_error", message: "Deepgram request failed: timed out" });
            });
          }),
      );
    adapters.getSpeechToText.mockImplementation((deadline: Deadline) => ({
      isConfigured: () => true,
      transcribe: () => transcribeUntil(deadline),
    }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const startedAt = Date.now();

    const outcome = await retranscribeLecture(lecture, Deadline.after(1_000));
    const elapsedMs = Date.now() - startedAt;

    expect(outcome).toEqual({
      ok: true,
      coverage: {
        expectedParts: null,
        receivedParts: 3,
        captionedParts: 1,
        silentParts: 0,
        failedParts: 2,
        missingPositions: [],
      },
    });
    expect(transcribeUntil).toHaveBeenCalledTimes(2);
    expect(await transcriptionsOf(lecture.id)).toEqual(["transcribed", "failed", "failed"]);
    expect(elapsedMs).toBeLessThan(2_500);
    vi.mocked(console.error).mockRestore();
  });

  it("leaves a part that fails again as it was and goes on to the next", async () => {
    const lecture = await draftLecture();
    await failedPart(lecture.id, 0);
    await failedPart(lecture.id, 1);
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe
      .mockResolvedValueOnce({ ok: false, reason: "provider_error", message: "HTTP 500" })
      .mockResolvedValueOnce({ ok: true, value: { text: "Pressure shifts it.", words: [] } });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const outcome = await retranscribeLecture(lecture, Deadline.after(55_000));

    expect(outcome).toEqual({
      ok: true,
      coverage: {
        expectedParts: null,
        receivedParts: 2,
        captionedParts: 1,
        silentParts: 0,
        failedParts: 1,
        missingPositions: [],
      },
    });
    expect(await transcriptionsOf(lecture.id)).toEqual(["failed", "transcribed"]);
    expect(adapters.speechToText.transcribe.mock.calls.map(([audio]) => audio)).toEqual([
      { bytes: new Uint8Array([0, 1, 2]), contentType: "audio/webm" },
      { bytes: new Uint8Array([1, 1, 2]), contentType: "audio/webm" },
    ]);
    vi.mocked(console.error).mockRestore();
  });

  it("reports a missing speech-to-text key without touching any part", async () => {
    const lecture = await draftLecture();
    await failedPart(lecture.id, 0);
    adapters.speechToText.isConfigured.mockReturnValue(false);

    const outcome = await retranscribeLecture(lecture, Deadline.after(55_000));

    expect(outcome).toEqual({ ok: false, reason: "key_not_set" });
    expect(adapters.speechToText.transcribe).not.toHaveBeenCalled();
    expect(await transcriptionsOf(lecture.id)).toEqual(["failed"]);
  });
});
