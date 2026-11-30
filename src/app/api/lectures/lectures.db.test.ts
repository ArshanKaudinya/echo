import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { asc, eq, inArray, isNotNull, like, or } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { GetLectureResponse, LectureResponse } from "@/contracts/lectures";
import { UploadSegmentResponse } from "@/contracts/segments";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { RetranscribeResponse } from "@/contracts/teacher";
import { classes, lectures, memberships, rateLimits, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { GET as streamAudio } from "../audio/[...key]/route";
import { POST as startLecture } from "../classes/[classId]/lectures/route";
import { POST as endLecture } from "./[lectureId]/end/route";
import { POST as publishLecture } from "./[lectureId]/publish/route";
import { POST as retranscribeLecture } from "./[lectureId]/retranscribe/route";
import { GET as getLecture } from "./[lectureId]/route";
import { POST as uploadSegment } from "./[lectureId]/segments/route";

const adapters = vi.hoisted(() => ({
  speechToText: { isConfigured: vi.fn(), transcribe: vi.fn() },
  embeddings: { isConfigured: vi.fn(), embed: vi.fn() },
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));
vi.mock("@/server/adapters", () => ({
  getSpeechToText: () => adapters.speechToText,
  getEmbeddings: () => adapters.embeddings,
}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function vectorOf(value: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value);
}

describe.skipIf(!testDatabaseUrl)("lecture API against a real database", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-lecture-audio-"));
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    vi.stubEnv("AUDIO_STORAGE_DIR", audioDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    adapters.speechToText.isConfigured.mockReset();
    adapters.speechToText.transcribe.mockReset();
    adapters.embeddings.embed.mockReset();
    adapters.embeddings.embed.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) {
      await getDb()
        .delete(rateLimits)
        .where(or(...userIds.map((userId) => like(rateLimits.key, `%:${userId}%`))));
    }
    await getDb().delete(users).where(inArray(users.id, userIds));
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

  async function createClassFor(teacher: SessionUser): Promise<string> {
    const code = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "X");
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (!row) throw new Error("class insert returned nothing");
    return row.id;
  }

  function lectureParams(lectureId: string) {
    return { params: Promise.resolve({ lectureId }) };
  }

  function uploadRequest(fields: { position: number; startMs: number; endMs: number }, type = "audio/webm;codecs=opus") {
    const form = new FormData();
    form.set("audio", new File([new Uint8Array([1, 2, 3, 4])], "chunk.webm", { type }));
    form.set("position", String(fields.position));
    form.set("startMs", String(fields.startMs));
    form.set("endMs", String(fields.endMs));
    // Browsers always declare the length of a FormData body; the route refuses uploads that don't.
    return new Request("http://echo.test", { method: "POST", body: form, headers: { "content-length": "1024" } });
  }

  async function startRecording(teacher: SessionUser, classId: string): Promise<string> {
    actAs(teacher);
    const response = await startLecture(
      new Request("http://echo.test", { method: "POST", body: JSON.stringify({ topic: "Le Chatelier's Principle" }) }),
      { params: Promise.resolve({ classId }) },
    );
    expect(response.status).toBe(201);
    return LectureResponse.parse(await response.json()).lecture.id;
  }

  function transcribesAs(text: string) {
    adapters.speechToText.transcribe.mockResolvedValue({
      ok: true,
      value: { text, words: [] },
    });
  }

  it("starts a lecture in the recording state", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);

    const lectureId = await startRecording(teacher, classId);
    const { lecture } = GetLectureResponse.parse(await (await getLecture(new Request("http://echo.test"), lectureParams(lectureId))).json());

    expect(lecture).toMatchObject({ status: "recording", topic: "Le Chatelier's Principle", segmentCount: 0 });
  });

  it("stores, transcribes and splits a chunk into lines, and returns the same segment when the upload is retried", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    adapters.speechToText.transcribe.mockResolvedValue({
      ok: true,
      value: {
        text: "Pressure shifts it. Samjhe?",
        words: [
          { text: "Pressure", startMs: 1_000, endMs: 1_500, confidence: 0.9, language: "en" },
          { text: "shifts", startMs: 1_500, endMs: 2_000, confidence: 0.9, language: "en" },
          { text: "it.", startMs: 2_000, endMs: 2_400, confidence: 0.9, language: "en" },
          { text: "Samjhe?", startMs: 3_000, endMs: 3_600, confidence: 0.8, language: "hi" },
        ],
      },
    });

    const first = await uploadSegment(uploadRequest({ position: 3, startMs: 90_000, endMs: 120_000 }), lectureParams(lectureId));
    const retry = await uploadSegment(uploadRequest({ position: 3, startMs: 90_000, endMs: 120_000 }), lectureParams(lectureId));
    const firstBody = UploadSegmentResponse.parse(await first.json());
    const retryBody = UploadSegmentResponse.parse(await retry.json());
    const storedLines = await getDb()
      .select({ id: transcriptLines.id, segmentId: transcriptLines.segmentId, startMs: transcriptLines.startMs, endMs: transcriptLines.endMs, text: transcriptLines.text })
      .from(transcriptLines)
      .where(eq(transcriptLines.lectureId, lectureId))
      .orderBy(asc(transcriptLines.startMs));

    expect(first.status).toBe(200);
    expect(firstBody).toEqual({
      transcription: "transcribed",
      segment: {
        id: expect.any(String),
        lectureId,
        position: 3,
        startMs: 90_000,
        endMs: 120_000,
        text: "Pressure shifts it. Samjhe?",
        transcription: "transcribed",
        audioUrl: expect.stringMatching(new RegExp(`^/api/audio/lectures/${lectureId}/0003-[0-9a-f-]{36}\\.webm$`)),
      },
      lines: [
        { id: expect.any(String), startMs: 91_000, endMs: 92_400, text: "Pressure shifts it." },
        { id: expect.any(String), startMs: 93_000, endMs: 93_600, text: "Samjhe?" },
      ],
    });
    expect(storedLines).toEqual(firstBody.lines.map((line) => ({ ...line, segmentId: firstBody.segment.id })));
    expect(retryBody).toEqual(firstBody);
    expect(adapters.speechToText.transcribe).toHaveBeenCalledTimes(1);
    expect(adapters.speechToText.transcribe).toHaveBeenCalledWith(
      { bytes: new Uint8Array([1, 2, 3, 4]), contentType: "audio/webm" },
      { keyTerms: [] },
    );
    expect(await readdir(path.join(audioDir, "lectures", lectureId))).toEqual([path.basename(firstBody.segment.audioUrl)]);
  });

  it("saves a chunk with empty text when the speech-to-text key is not set", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["DEEPGRAM_API_KEY"] });

    const response = await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));

    expect(UploadSegmentResponse.parse(await response.json())).toMatchObject({
      transcription: "key_not_set",
      segment: { text: "", transcription: "key_not_set" },
      lines: [],
    });
  });

  it("replaces a chunk's lines when a retried upload transcribes it for the first time", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    adapters.speechToText.isConfigured.mockReturnValue(false);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["DEEPGRAM_API_KEY"] });
    const saved = UploadSegmentResponse.parse(
      await (await uploadSegment(uploadRequest({ position: 1, startMs: 30_000, endMs: 60_000 }), lectureParams(lectureId))).json(),
    );
    await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: saved.segment.id, startMs: 30_000, endMs: 60_000, text: "stale line" });
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe.mockResolvedValue({
      ok: true,
      value: {
        text: "दबाव बढ़ता है।",
        words: [
          { text: "दबाव", startMs: 0, endMs: 400, confidence: 0.9, language: "hi" },
          { text: "बढ़ता", startMs: 400, endMs: 800, confidence: 0.9, language: "hi" },
          { text: "है।", startMs: 800, endMs: 1_100, confidence: 0.9, language: "hi" },
        ],
      },
    });

    const retried = UploadSegmentResponse.parse(
      await (await uploadSegment(uploadRequest({ position: 1, startMs: 30_000, endMs: 60_000 }), lectureParams(lectureId))).json(),
    );
    const storedLines = await getDb()
      .select({ id: transcriptLines.id, startMs: transcriptLines.startMs, endMs: transcriptLines.endMs, text: transcriptLines.text })
      .from(transcriptLines)
      .where(eq(transcriptLines.segmentId, saved.segment.id));

    expect(saved.lines).toEqual([]);
    expect(retried).toMatchObject({
      transcription: "transcribed",
      segment: { id: saved.segment.id, text: "दबाव बढ़ता है।" },
      lines: [{ id: expect.any(String), startMs: 30_000, endMs: 31_100, text: "दबाव बढ़ता है।" }],
    });
    expect(storedLines).toEqual(retried.lines);
  });

  it("rejects a file that is not audio", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));

    const response = await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }, "text/plain"), lectureParams(lectureId));

    expect(response.status).toBe(400);
    expect(adapters.speechToText.transcribe).not.toHaveBeenCalled();
  });

  it("refuses uploads from a teacher who does not own the class", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(owner, await createClassFor(owner));
    actAs(await createUser("Mr Rao", "teacher"));

    const response = await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));

    expect(response.status).toBe(404);
  });

  it("keeps the lecture a draft when the embeddings key is not set", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    transcribesAs("Pressure shifts the equilibrium.");
    await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.embeddings.embed.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });

    const response = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const [row] = await getDb().select().from(lectures).where(eq(lectures.id, lectureId));

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: { code: "key_not_set" } });
    expect(row).toMatchObject({ status: "draft", publishedAt: null });
  });

  it("refuses to publish a lecture that is still recording", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));

    const response = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));

    expect(response.status).toBe(409);
  });

  it("embeds each transcribed chunk as it uploads, so publishing makes no embedding call", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    transcribesAs("Pressure shifts the equilibrium.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "provider_error", message: "boom" });
    await uploadSegment(uploadRequest({ position: 1, startMs: 30_000, endMs: 60_000 }), lectureParams(lectureId));
    const ended = await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.embeddings.embed.mockClear();

    const published = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const again = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const stored = await getDb()
      .select({ position: segments.position, transcription: segments.transcription, embedded: isNotNull(segments.embedding) })
      .from(segments)
      .where(eq(segments.lectureId, lectureId))
      .orderBy(segments.position);

    expect(LectureResponse.parse(await ended.json()).lecture).toMatchObject({ status: "draft", endedAt: expect.any(String) });
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    const { lecture } = LectureResponse.parse(await published.json());
    expect(lecture).toMatchObject({ status: "published", publishedAt: expect.any(String), segmentCount: 2 });
    expect(LectureResponse.parse(await again.json()).lecture).toEqual(lecture);
    expect(stored).toEqual([
      { position: 0, transcription: "transcribed", embedded: true },
      { position: 1, transcription: "failed", embedded: false },
    ]);
  });

  it("embeds at publish the chunks whose embedding failed at upload", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    transcribesAs("Pressure shifts the equilibrium.");
    adapters.embeddings.embed.mockResolvedValue({ ok: false, reason: "provider_error", message: "HTTP 429" });
    await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.embeddings.embed.mockReset();
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });

    const response = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const [stored] = await getDb()
      .select({ embedded: isNotNull(segments.embedding) })
      .from(segments)
      .where(eq(segments.lectureId, lectureId));

    expect(response.status).toBe(200);
    expect(adapters.embeddings.embed).toHaveBeenCalledExactlyOnceWith(["Pressure shifts the equilibrium."], "document");
    expect(stored).toEqual({ embedded: true });
  });

  it("refuses a chunk for a lecture that was published while it uploaded, and removes its audio", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.speechToText.transcribe.mockImplementation(async () => {
      await getDb().update(lectures).set({ status: "published" }).where(eq(lectures.id, lectureId));
      return { ok: true, value: { text: "Late chunk.", words: [] } };
    });

    const response = await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    const stored = await getDb().select().from(segments).where(eq(segments.lectureId, lectureId));

    expect(response.status).toBe(409);
    expect(stored).toEqual([]);
    expect(await readdir(path.join(audioDir, "lectures", lectureId))).toEqual([]);
  });

  it("keeps one playable recording when two uploads of the same part race, and deletes the loser's audio", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    let releaseBoth: () => void = () => {};
    const bothTranscribing = new Promise<void>((resolve) => (releaseBoth = resolve));
    adapters.speechToText.transcribe.mockImplementation(async () => {
      if (adapters.speechToText.transcribe.mock.calls.length === 2) releaseBoth();
      await bothTranscribing;
      return { ok: true, value: { text: "Pressure shifts the equilibrium.", words: [] } };
    });
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });

    const [first, second] = await Promise.all([
      uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId)),
      uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId)),
    ]);
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const published = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const stored = await getDb().select({ audioPath: segments.audioPath }).from(segments).where(eq(segments.lectureId, lectureId));
    const firstBody = UploadSegmentResponse.parse(await first.json());
    const secondBody = UploadSegmentResponse.parse(await second.json());
    const played = await streamAudio(new Request("http://echo.test"), {
      params: Promise.resolve({ key: firstBody.segment.audioUrl.replace("/api/audio/", "").split("/") }),
    });

    expect(adapters.speechToText.transcribe).toHaveBeenCalledTimes(2);
    expect(secondBody.segment).toEqual(firstBody.segment);
    expect(published.status).toBe(200);
    expect(stored).toHaveLength(1);
    expect(firstBody.segment.audioUrl).toBe(`/api/audio/${stored[0]!.audioPath}`);
    expect(await readdir(path.join(audioDir, "lectures", lectureId))).toEqual([path.basename(stored[0]!.audioPath)]);
    expect(played.status).toBe(200);
    expect(new Uint8Array(await played.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it("does not serve a stored file that no segment owns, even to the class's teacher", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    transcribesAs("Pressure shifts the equilibrium.");
    await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    const orphanKey = `lectures/${lectureId}/0000-0f1e2d3c-4b5a-4968-8778-695a4b3c2d1e.webm`;
    await mkdir(path.join(audioDir, "lectures", lectureId), { recursive: true });
    await writeFile(path.join(audioDir, orphanKey), new Uint8Array([9, 9, 9]));

    const response = await streamAudio(new Request("http://echo.test"), { params: Promise.resolve({ key: orphanKey.split("/") }) });

    expect(response.status).toBe(404);
  });

  it("refuses to publish a lecture with no recorded audio", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));

    const response = await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const [row] = await getDb().select().from(lectures).where(eq(lectures.id, lectureId));

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      error: { code: "conflict", message: "This lecture has no recorded audio to share." },
    });
    expect(row).toMatchObject({ status: "draft", publishedAt: null });
  });

  it("captions a part whose transcription failed from its stored audio, with lines and an embedding", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    adapters.speechToText.isConfigured.mockReturnValue(true);
    adapters.speechToText.transcribe.mockResolvedValue({ ok: false, reason: "provider_error", message: "HTTP 500" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const failed = UploadSegmentResponse.parse(
      await (await uploadSegment(uploadRequest({ position: 2, startMs: 60_000, endMs: 90_000 }), lectureParams(lectureId))).json(),
    );
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.speechToText.transcribe.mockReset();
    adapters.speechToText.transcribe.mockResolvedValue({
      ok: true,
      value: {
        text: "Pressure shifts it.",
        words: [
          { text: "Pressure", startMs: 1_000, endMs: 1_500, confidence: 0.9, language: "en" },
          { text: "shifts", startMs: 1_500, endMs: 2_000, confidence: 0.9, language: "en" },
          { text: "it.", startMs: 2_000, endMs: 2_400, confidence: 0.9, language: "en" },
        ],
      },
    });
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });

    const response = await retranscribeLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    const [stored] = await getDb()
      .select({ text: segments.text, transcription: segments.transcription, embedded: isNotNull(segments.embedding) })
      .from(segments)
      .where(eq(segments.id, failed.segment.id));
    const storedLines = await getDb()
      .select({ startMs: transcriptLines.startMs, endMs: transcriptLines.endMs, text: transcriptLines.text })
      .from(transcriptLines)
      .where(eq(transcriptLines.segmentId, failed.segment.id));

    expect(failed.transcription).toBe("failed");
    expect(response.status).toBe(200);
    expect(RetranscribeResponse.parse(await response.json())).toEqual({
      coverage: {
        expectedParts: null,
        receivedParts: 1,
        captionedParts: 1,
        silentParts: 0,
        failedParts: 0,
        missingPositions: [],
      },
    });
    expect(adapters.speechToText.transcribe).toHaveBeenCalledExactlyOnceWith(
      { bytes: new Uint8Array([1, 2, 3, 4]), contentType: "audio/webm" },
      { keyTerms: [] },
    );
    expect(stored).toEqual({ text: "Pressure shifts it.", transcription: "transcribed", embedded: true });
    expect(storedLines).toEqual([{ startMs: 61_000, endMs: 62_400, text: "Pressure shifts it." }]);
    vi.mocked(console.error).mockRestore();
  });

  it("refuses to caption parts of a published lecture again", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    adapters.speechToText.isConfigured.mockReturnValue(true);
    transcribesAs("Pressure shifts the equilibrium.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(lectureId));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    adapters.speechToText.transcribe.mockClear();

    const response = await retranscribeLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));

    expect(response.status).toBe(409);
    expect(adapters.speechToText.transcribe).not.toHaveBeenCalled();
  });

  it("shows students a lecture and its audio only once published", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const classId = await createClassFor(teacher);
    const draftId = await startRecording(teacher, classId);
    const publishedId = await startRecording(teacher, classId);
    transcribesAs("Pressure shifts the equilibrium.");
    const { segment: draftSegment } = UploadSegmentResponse.parse(
      await (await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(draftId))).json(),
    );
    const { segment: publishedSegment } = UploadSegmentResponse.parse(
      await (await uploadSegment(uploadRequest({ position: 0, startMs: 0, endMs: 30_000 }), lectureParams(publishedId))).json(),
    );
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(publishedId));
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.25)] });
    await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(publishedId));

    const student = await createUser("Riya", "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    actAs(student);
    const draft = await getLecture(new Request("http://echo.test"), lectureParams(draftId));
    const published = GetLectureResponse.parse(await (await getLecture(new Request("http://echo.test"), lectureParams(publishedId))).json());
    const audioKey = (audioUrl: string) => ({ params: Promise.resolve({ key: audioUrl.replace("/api/audio/", "").split("/") }) });
    const draftAudio = await streamAudio(new Request("http://echo.test"), audioKey(draftSegment.audioUrl));
    const publishedAudio = await streamAudio(new Request("http://echo.test"), audioKey(publishedSegment.audioUrl));

    expect(draft.status).toBe(404);
    expect(published.segments).toEqual([publishedSegment]);
    expect(draftAudio.status).toBe(404);
    expect(publishedAudio.status).toBe(200);
    expect(new Uint8Array(await publishedAudio.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4]));
  });

  it("hides a published lecture from a student who has not joined the class", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const lectureId = await startRecording(teacher, await createClassFor(teacher));
    await endLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    await publishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
    actAs(await createUser("Outsider", "student"));

    const response = await getLecture(new Request("http://echo.test"), lectureParams(lectureId));

    expect(response.status).toBe(404);
  });
});
