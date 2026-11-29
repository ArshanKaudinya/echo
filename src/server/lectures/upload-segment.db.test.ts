import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray, isNotNull } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import type { Lecture } from "@/contracts/lectures";
import { getDb, getPool } from "@/db/client";
import { classes, glossaryTerms, lectures, segments, users } from "@/db/schema";
import { Deadline } from "@/server/deadline";
import { readLecture } from "./lectures";
import { listLectureLines } from "./transcript-lines";
import { uploadSegment } from "./upload-segment";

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

const chunkAudio = { bytes: new Uint8Array([1, 2, 3, 4]), contentType: "audio/webm", extension: "webm" };
const firstChunk = { position: 0, startMs: 0, endMs: 30_000 };

describe.skipIf(!testDatabaseUrl)("uploadSegment against a real database", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-upload-audio-"));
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

  async function createClass(): Promise<string> {
    const [teacher] = await getDb().insert(users).values({ name: "Mrs Iyer", role: "teacher" }).returning();
    if (!teacher) throw new Error("user insert returned nothing");
    createdUserIds.push(teacher.id);
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.id }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  async function startRecording(classId: string): Promise<Lecture> {
    const [row] = await getDb().insert(lectures).values({ classId, topic: "Equilibrium" }).returning();
    const lecture = row && (await readLecture(row.id));
    if (!lecture) throw new Error("lecture insert returned nothing");
    return lecture;
  }

  function transcribesAs(text: string) {
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: true, value: { text, words: [] } });
  }

  it("listens for the terms of the class's published lectures, newest first", async () => {
    const classId = await createClass();
    const [older, newer] = await getDb()
      .insert(lectures)
      .values([
        { classId, topic: "Rates", status: "published", publishedAt: new Date("2026-10-01T10:00:00Z") },
        { classId, topic: "Equilibrium", status: "published", publishedAt: new Date("2026-10-08T10:00:00Z") },
      ])
      .returning();
    await getDb()
      .insert(glossaryTerms)
      .values([
        { classId, lectureId: older!.id, term: "Arrhenius equation" },
        { classId, lectureId: newer!.id, term: "Le Chatelier's principle" },
      ]);
    const lecture = await startRecording(classId);
    transcribesAs("Pressure shifts the equilibrium.");

    await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    expect(adapters.speechToText.transcribe).toHaveBeenCalledExactlyOnceWith(
      { bytes: chunkAudio.bytes, contentType: "audio/webm" },
      { keyTerms: ["Le Chatelier's principle", "Arrhenius equation"] },
    );
  });

  it("transcribes and embeds a retried chunk that was saved while the key was missing", async () => {
    const lecture = await startRecording(await createClass());
    adapters.speechToText.isConfigured.mockReturnValue(false);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["DEEPGRAM_API_KEY"] });
    const saved = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));
    transcribesAs("Pressure shifts the equilibrium.");

    const retried = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));
    const [stored] = await getDb()
      .select({ text: segments.text, embedded: isNotNull(segments.embedding) })
      .from(segments)
      .where(eq(segments.lectureId, lecture.id));

    expect(saved.ok && saved.segment.transcription).toBe("key_not_set");
    expect(retried).toEqual({
      ok: true,
      segment: expect.objectContaining({
        id: saved.ok ? saved.segment.id : "",
        text: "Pressure shifts the equilibrium.",
        transcription: "transcribed",
      }),
      lines: [{ id: expect.any(String), startMs: 0, endMs: 30_000, text: "Pressure shifts the equilibrium." }],
    });
    expect(stored).toEqual({ text: "Pressure shifts the equilibrium.", embedded: true });
  });

  it("keeps a retried chunk as it was when the key is still missing", async () => {
    const lecture = await startRecording(await createClass());
    adapters.speechToText.isConfigured.mockReturnValue(false);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["DEEPGRAM_API_KEY"] });
    const saved = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    const retried = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    expect(retried).toEqual(saved);
    expect(adapters.speechToText.transcribe).toHaveBeenCalledOnce();
  });

  it("keeps a retried failed chunk as it was when transcription fails again", async () => {
    const lecture = await startRecording(await createClass());
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "provider_error", message: "HTTP 500" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const saved = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    const retried = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    expect(retried).toEqual(saved);
    expect(adapters.speechToText.transcribe).toHaveBeenCalledTimes(2);
    vi.mocked(console.error).mockRestore();
  });

  it("lists a lecture's lines in time order, whatever order its chunks were uploaded in", async () => {
    const lecture = await startRecording(await createClass());
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe.mockResolvedValueOnce({
      ok: true,
      value: {
        text: "Second chunk.",
        words: [
          { text: "Second", startMs: 0, endMs: 500, confidence: 0.9, language: "en" },
          { text: "chunk.", startMs: 500, endMs: 900, confidence: 0.9, language: "en" },
        ],
      },
    });
    adapters.speechToText.transcribe.mockResolvedValueOnce({
      ok: true,
      value: {
        text: "First line. Toh samjhe?",
        words: [
          { text: "First", startMs: 0, endMs: 400, confidence: 0.9, language: "en" },
          { text: "line.", startMs: 400, endMs: 800, confidence: 0.9, language: "en" },
          { text: "Toh", startMs: 1_000, endMs: 1_200, confidence: 0.9, language: "hi" },
          { text: "samjhe?", startMs: 1_200, endMs: 1_700, confidence: 0.9, language: "hi" },
        ],
      },
    });

    await uploadSegment(lecture, { position: 1, startMs: 30_000, endMs: 60_000 }, chunkAudio, Deadline.after(55_000));
    await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    expect(await listLectureLines(lecture.id)).toEqual([
      { id: expect.any(String), startMs: 0, endMs: 800, text: "First line." },
      { id: expect.any(String), startMs: 1_000, endMs: 1_700, text: "Toh samjhe?" },
      { id: expect.any(String), startMs: 30_000, endMs: 30_900, text: "Second chunk." },
    ]);
  });

  it("does not transcribe a retried chunk that already has its transcript", async () => {
    const lecture = await startRecording(await createClass());
    transcribesAs("Pressure shifts the equilibrium.");
    const saved = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    const retried = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(55_000));

    expect(retried).toEqual(saved);
    expect(adapters.speechToText.transcribe).toHaveBeenCalledOnce();
  });

  it("saves a chunk whose transcription outlasts the deadline as failed, keeping its audio", async () => {
    const lecture = await startRecording(await createClass());
    adapters.getSpeechToText.mockImplementation((deadline: Deadline) => ({
      isConfigured: () => true,
      transcribe: () =>
        new Promise((resolve) => {
          deadline.signal(60_000).addEventListener("abort", () => {
            resolve({ ok: false, reason: "provider_error", message: "Deepgram request failed: timed out" });
          });
        }),
    }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const startedAt = Date.now();

    const saved = await uploadSegment(lecture, firstChunk, chunkAudio, Deadline.after(300));
    const elapsedMs = Date.now() - startedAt;

    expect(saved).toMatchObject({ ok: true, segment: { transcription: "failed", text: "" }, lines: [] });
    expect(elapsedMs).toBeGreaterThanOrEqual(290);
    expect(elapsedMs).toBeLessThan(2_000);
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(await readdir(path.join(audioDir, "lectures", lecture.id))).toHaveLength(1);
    vi.mocked(console.error).mockRestore();
  });
});
