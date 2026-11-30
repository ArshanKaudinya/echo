import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray, like, or } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, type LectureStatus } from "@/contracts/enums";
import { LectureResponse } from "@/contracts/lectures";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import {
  classes,
  doubtVotes,
  doubts,
  glossaryTerms,
  lectureProgress,
  lectures,
  memberships,
  questions,
  rateLimits,
  segments,
  transcriptLines,
  users,
} from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { listClassTerms, replaceLectureTerms } from "@/server/glossary/glossary-store";
import { listMyQuestions } from "@/server/questions/my-questions";
import { getStudentLectureView } from "@/server/student/student-lecture-view";
import { GET as streamAudio } from "../../../audio/[...key]/route";
import { PUT as vote } from "../../../doubts/[doubtId]/vote/route";
import { PATCH as rateAnswer } from "../../../questions/[questionId]/route";
import { POST as saveProgress } from "../progress/route";
import { POST as publishLecture } from "../publish/route";
import { POST as askAboutLecture } from "../questions/route";
import { GET as getLecture } from "../route";
import { POST as unpublishLecture } from "./route";

const adapters = vi.hoisted(() => ({
  embeddings: { isConfigured: vi.fn(() => true), embed: vi.fn() },
  languageModel: { isConfigured: vi.fn(() => true), complete: vi.fn() },
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn(), endSession: vi.fn() }));
vi.mock("next/server", async (importOriginal) => ({ ...(await importOriginal<typeof import("next/server")>()), after: vi.fn() }));
vi.mock("@/server/adapters", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/adapters")>()),
  getEmbeddings: () => adapters.embeddings,
  getLanguageModel: () => adapters.languageModel,
}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function vectorOf(value: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value);
}

describe.skipIf(!testDatabaseUrl)("POST /api/lectures/[lectureId]/unpublish against a real database", () => {
  const createdUserIds: string[] = [];
  let audioDir: string;

  beforeEach(async () => {
    audioDir = await mkdtemp(path.join(tmpdir(), "echo-unpublish-audio-"));
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    vi.stubEnv("AUDIO_STORAGE_DIR", audioDir);
    vi.stubEnv("S3_ENDPOINT", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("VERCEL_OIDC_TOKEN", "");
    adapters.embeddings.embed.mockReset();
    adapters.languageModel.complete.mockReset();
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    if (userIds.length > 0) {
      await getDb()
        .delete(rateLimits)
        .where(or(...userIds.map((userId) => like(rateLimits.key, `%${userId}%`))));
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

  /** One embedded segment with one line and its audio on disk. */
  async function lectureOf(teacher: SessionUser, status: LectureStatus) {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [classRow] = await getDb().insert(classes).values({ name: "Biology", code, teacherId: teacher.userId }).returning();
    const classId = classRow!.id;
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Photosynthesis", status, endedAt: new Date(), publishedAt: status === "published" ? new Date() : null })
      .returning({ id: lectures.id });
    const lectureId = lecture!.id;
    const audioKey = `lectures/${lectureId}/0000.webm`;
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: 0,
        startMs: 0,
        endMs: 30_000,
        text: "Leaves are green because of chlorophyll.",
        transcription: "transcribed",
        audioPath: audioKey,
        embedding: vectorOf(0.1),
      })
      .returning({ id: segments.id });
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs: 0, endMs: 4_000, text: "Leaves are green because of chlorophyll." })
      .returning({ id: transcriptLines.id });
    await mkdir(path.join(audioDir, "lectures", lectureId), { recursive: true });
    await writeFile(path.join(audioDir, audioKey), new Uint8Array([1, 2, 3, 4]));
    return { classId, lectureId, lineId: line!.id, audioKey };
  }

  async function joinedStudent(classId: string, name: string): Promise<SessionUser> {
    const student = await createUser(name, "student");
    await getDb().insert(memberships).values({ classId, userId: student.userId });
    return student;
  }

  async function unclearQuestion(classId: string, lectureId: string, student: SessionUser, lineId: string) {
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId,
        lectureId,
        studentId: student.userId,
        contextLineId: lineId,
        heardText: "Why are leaves green?",
        finalText: "Why are leaves green?",
        answer: "Because of chlorophyll.",
        status: "unclear",
      })
      .returning({ id: questions.id });
    const [doubt] = await getDb()
      .insert(doubts)
      .values({ classId, lectureId, questionId: question!.id, authorId: student.userId, text: "Why are leaves green?" })
      .returning({ id: doubts.id });
    return { questionId: question!.id, doubtId: doubt!.id };
  }

  function lectureParams(lectureId: string) {
    return { params: Promise.resolve({ lectureId }) };
  }

  function unpublish(lectureId: string) {
    return unpublishLecture(new Request("http://echo.test", { method: "POST" }), lectureParams(lectureId));
  }

  function publish(lectureId: string) {
    return publishLecture(new Request("http://echo.test", { method: "POST", body: JSON.stringify({ acceptGaps: false }) }), lectureParams(lectureId));
  }

  async function storedLecture(lectureId: string) {
    const [row] = await getDb()
      .select({ status: lectures.status, publishedAt: lectures.publishedAt, glossaryBuiltAt: lectures.glossaryBuiltAt })
      .from(lectures)
      .where(eq(lectures.id, lectureId));
    return row;
  }

  it("moves a published lecture back to draft and clears publishedAt", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(teacher, "published");
    actAs(teacher);

    const response = await unpublish(lectureId);

    expect(response.status).toBe(200);
    expect(LectureResponse.parse(await response.json()).lecture).toMatchObject({
      id: lectureId,
      status: "draft",
      publishedAt: null,
      segmentCount: 1,
    });
    expect(await storedLecture(lectureId)).toMatchObject({ status: "draft", publishedAt: null });
  });

  it.each<LectureStatus>(["recording", "draft"])("refuses a %s lecture with 409 conflict", async (status) => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(teacher, status);
    actAs(teacher);

    const response = await unpublish(lectureId);

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "conflict" } });
    expect((await storedLecture(lectureId))?.status).toBe(status);
  });

  it("answers 404 to another teacher and 403 to a student, leaving the lecture shared", async () => {
    const owner = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId } = await lectureOf(owner, "published");
    const student = await joinedStudent(classId, "Riya");

    actAs(await createUser("Mr Rao", "teacher"));
    const byOtherTeacher = await unpublish(lectureId);
    actAs(student);
    const byStudent = await unpublish(lectureId);

    expect(byOtherTeacher.status).toBe(404);
    expect(byStudent.status).toBe(403);
    expect((await storedLecture(lectureId))?.status).toBe("published");
  });

  it("answers 404 to a malformed or unknown lecture id", async () => {
    actAs(await createUser("Mrs Iyer", "teacher"));

    expect((await unpublish("not-a-uuid")).status).toBe(404);
    expect((await unpublish(crypto.randomUUID())).status).toBe(404);
  });

  it("hides the lecture from every student route while it is unshared", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId, lineId, audioKey } = await lectureOf(teacher, "published");
    const asker = await joinedStudent(classId, "Riya");
    const classmate = await joinedStudent(classId, "Kabir");
    const { doubtId } = await unclearQuestion(classId, lectureId, asker, lineId);
    const [answered] = await getDb()
      .insert(questions)
      .values({ classId, lectureId, studentId: asker.userId, heardText: "What is a stoma?", finalText: "What is a stoma?", answer: "A pore." })
      .returning({ id: questions.id });
    actAs(teacher);
    await unpublish(lectureId);

    actAs(asker);
    const lectureRead = await getLecture(new Request("http://echo.test"), lectureParams(lectureId));
    const asked = await askAboutLecture(
      new Request("http://echo.test", {
        method: "POST",
        body: JSON.stringify({
          requestId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
          heardText: "",
          text: "Why are leaves green?",
          contextLineId: null,
          followUpOf: null,
        }),
      }),
      lectureParams(lectureId),
    );
    const progress = await saveProgress(
      new Request("http://echo.test", { method: "POST", body: JSON.stringify({ positionMs: 10_000, listenedDeltaMs: 0 }) }),
      lectureParams(lectureId),
    );
    const rated = await rateAnswer(
      new Request("http://echo.test", { method: "PATCH", body: JSON.stringify({ outcome: "still_unclear" }) }),
      { params: Promise.resolve({ questionId: answered!.id }) },
    );
    const audio = await streamAudio(new Request("http://echo.test"), { params: Promise.resolve({ key: audioKey.split("/") }) });
    const view = await getStudentLectureView(lectureId, asker.userId);
    const myQuestions = await listMyQuestions(asker.userId, { classId });
    actAs(classmate);
    const voted = await vote(new Request("http://echo.test", { method: "PUT" }), { params: Promise.resolve({ doubtId }) });

    expect({
      lectureRead: lectureRead.status,
      asked: asked.status,
      progress: progress.status,
      rated: rated.status,
      audio: audio.status,
      voted: voted.status,
    }).toEqual({ lectureRead: 404, asked: 404, progress: 404, rated: 404, audio: 404, voted: 404 });
    expect(view).toBeNull();
    expect(myQuestions).toEqual([]);
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(await getDb().select().from(doubts).where(eq(doubts.questionId, answered!.id))).toEqual([]);
    expect(await getDb().select().from(doubtVotes).where(eq(doubtVotes.doubtId, doubtId))).toEqual([]);
  });

  it("restores questions, doubts and progress when shared again, without embedding twice", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId, lineId } = await lectureOf(teacher, "published");
    const asker = await joinedStudent(classId, "Riya");
    const classmate = await joinedStudent(classId, "Kabir");
    const { questionId, doubtId } = await unclearQuestion(classId, lectureId, asker, lineId);
    await getDb().insert(doubtVotes).values({ doubtId, userId: classmate.userId });
    await getDb().insert(lectureProgress).values({ userId: asker.userId, lectureId, positionMs: 20_000 });
    actAs(teacher);

    const unpublished = await unpublish(lectureId);
    const republished = await publish(lectureId);
    const askerView = await getStudentLectureView(lectureId, asker.userId);
    const classmateView = await getStudentLectureView(lectureId, classmate.userId);

    expect(unpublished.status).toBe(200);
    expect(republished.status).toBe(200);
    expect(LectureResponse.parse(await republished.json()).lecture).toMatchObject({ status: "published", publishedAt: expect.any(String) });
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(askerView?.lecture.positionMs).toBe(20_000);
    expect(askerView?.myQuestions).toEqual([expect.objectContaining({ id: questionId, status: "unclear" })]);
    expect(classmateView?.classDoubts).toEqual([expect.objectContaining({ id: doubtId, voteCount: 1, votedByMe: true })]);
  });

  it("embeds only a segment added while unshared when publishing again", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { lectureId } = await lectureOf(teacher, "published");
    actAs(teacher);
    await unpublish(lectureId);
    await getDb().insert(segments).values({
      lectureId,
      position: 1,
      startMs: 30_000,
      endMs: 60_000,
      text: "Stomata let gases in.",
      transcription: "transcribed",
      audioPath: `lectures/${lectureId}/0001.webm`,
    });
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.2)] });

    const republished = await publish(lectureId);
    const embedded = await getDb().select({ position: segments.position, embedding: segments.embedding }).from(segments).where(eq(segments.lectureId, lectureId));

    expect(republished.status).toBe(200);
    expect(adapters.embeddings.embed).toHaveBeenCalledExactlyOnceWith(["Stomata let gases in."], "document");
    expect(embedded.every((segment) => segment.embedding !== null)).toBe(true);
  });

  it("drops the lecture's glossary so the term is free for the class's other lectures", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const { classId, lectureId } = await lectureOf(teacher, "published");
    const [other] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Respiration", status: "published", publishedAt: new Date() })
      .returning({ id: lectures.id });
    await replaceLectureTerms({ id: lectureId, classId }, ["chlorophyll"]);
    actAs(teacher);

    await unpublish(lectureId);
    const termsWhileUnshared = await getDb().select().from(glossaryTerms).where(eq(glossaryTerms.lectureId, lectureId));
    await replaceLectureTerms({ id: other!.id, classId }, ["Chlorophyll"]);

    expect(termsWhileUnshared).toEqual([]);
    expect((await storedLecture(lectureId))?.glossaryBuiltAt).toBeNull();
    expect(await listClassTerms(classId)).toEqual(["Chlorophyll"]);
  });
});
