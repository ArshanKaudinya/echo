import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, type LectureStatus } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { MyQuestionResponse } from "@/contracts/student";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, questions, rateLimits, segments, transcriptLines, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { Deadline, routeDeadline } from "@/server/deadline";
import { POST as askAboutLecture } from "./route";

const adapters = vi.hoisted(() => ({
  embeddings: { isConfigured: vi.fn(() => true), embed: vi.fn() },
  languageModel: { isConfigured: vi.fn(() => true), complete: vi.fn() },
  embeddingsDeadline: null as unknown,
  languageModelDeadline: null as unknown,
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn(), endSession: vi.fn() }));
vi.mock("@/server/adapters", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/adapters")>()),
  getEmbeddings: (deadline: unknown) => {
    adapters.embeddingsDeadline = deadline;
    return adapters.embeddings;
  },
  getLanguageModel: (deadline: unknown) => {
    adapters.languageModelDeadline = deadline;
    return adapters.languageModel;
  },
}));
vi.mock("@/server/deadline", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/deadline")>();
  return { ...actual, routeDeadline: vi.fn(actual.routeDeadline) };
});

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function vectorOf(value: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value);
}

describe.skipIf(!testDatabaseUrl)("POST /api/lectures/[lectureId]/questions against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    adapters.embeddings.embed.mockReset();
    adapters.languageModel.complete.mockReset();
    adapters.embeddingsDeadline = null;
    adapters.languageModelDeadline = null;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (createdUserIds.length === 0) return;
    await getDb()
      .delete(rateLimits)
      .where(inArray(rateLimits.key, createdUserIds.map((userId) => `question:${userId}`)));
    await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    await getPool().end();
  });

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning();
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  async function createLecture(
    teacher: SessionUser,
    members: readonly SessionUser[],
    status: LectureStatus = "published",
  ): Promise<{ classId: string; lectureId: string }> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId: teacher.userId }).returning();
    if (members.length > 0) {
      await getDb().insert(memberships).values(members.map((member) => ({ classId: klass!.id, userId: member.userId })));
    }
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic: "Nutrition in Plants", status })
      .returning();
    return { classId: klass!.id, lectureId: lecture!.id };
  }

  async function createLine(lectureId: string, startMs: number, text: string) {
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId,
        position: startMs,
        startMs,
        endMs: startMs + 5_000,
        text,
        transcription: "transcribed",
        audioPath: `lectures/${lectureId}/${startMs}.webm`,
        embedding: vectorOf(0.5),
      })
      .returning();
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs, endMs: startMs + 5_000, text })
      .returning();
    return line!;
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function ask(lectureId: string, body: unknown) {
    return askAboutLecture(new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) }), {
      params: Promise.resolve({ lectureId }),
    });
  }

  const stomataQuestion = {
    requestId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
    heardText: "what are stomata",
    text: "What are stomata?",
    contextLineId: null,
    followUpOf: null,
  };

  it("refuses a signed-out visitor with 401", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const { lectureId } = await createLecture(teacher, []);
    actAs(null);

    expect((await ask(lectureId, stomataQuestion)).status).toBe(401);
  });

  it("refuses the lecture's own teacher with 403", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const { lectureId } = await createLecture(teacher, []);
    actAs(teacher);

    expect((await ask(lectureId, stomataQuestion)).status).toBe(403);
  });

  it("hides a lecture of a class the student has not joined with 404, without spending quota", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const outsider = await createUser("Kabir", "student");
    const { lectureId } = await createLecture(teacher, []);
    actAs(outsider);

    expect((await ask(lectureId, stomataQuestion)).status).toBe(404);
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
  });

  it("hides an unpublished lecture from a member with 404", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student], "draft");
    actAs(student);

    expect((await ask(lectureId, stomataQuestion)).status).toBe(404);
  });

  it("answers 404 for a lecture ID that is not a UUID", async () => {
    actAs(await createUser("Aarav", "student"));

    expect((await ask("not-a-lecture", stomataQuestion)).status).toBe(404);
  });

  it("refuses an empty question with 400, without counting it against the student's rate limit", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    actAs(student);

    const response = await ask(lectureId, { ...stomataQuestion, text: "  " });
    const counted = await getDb().select().from(rateLimits).where(eq(rateLimits.key, `question:${student.userId}`));

    expect(response.status).toBe(400);
    expect(counted).toEqual([]);
  });

  it("refuses a context line from another lecture with 404, without spending quota or saving", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    const other = await createLecture(teacher, [student]);
    const otherLine = await createLine(other.lectureId, 0, "Animals eat plants.");
    actAs(student);

    const response = await ask(lectureId, { ...stomataQuestion, contextLineId: otherLine.id });

    expect(response.status).toBe(404);
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(await getDb().select().from(questions).where(eq(questions.lectureId, lectureId))).toEqual([]);
  });

  it("answers in the student's answer language, saves the question and reports Server-Timing", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    await getDb().update(users).set({ answerLanguage: "hinglish" }).where(eq(users.id, student.userId));
    const { classId, lectureId } = await createLecture(teacher, [student]);
    const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: JSON.stringify({ answer: "Stomata leaf ke chhote pores hain.", line: "L1" }) },
    });
    actAs(student);

    const response = await ask(lectureId, { ...stomataQuestion, contextLineId: pores.id });

    expect(response.status).toBe(201);
    const { question } = MyQuestionResponse.parse(await response.json());
    expect(question).toMatchObject({
      lectureId,
      text: "What are stomata?",
      contextLine: { id: pores.id, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
      citedLine: { id: pores.id, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
      answer: "Stomata leaf ke chhote pores hain.",
      status: "answered",
    });
    expect(adapters.languageModel.complete.mock.calls[0]![0].instructions).toContain("Hinglish");
    expect(response.headers.get("Server-Timing")).toMatch(/^embed;dur=\d+, retrieve;dur=\d+, llm;dur=\d+, total;dur=\d+$/);
    const [saved] = await getDb().select().from(questions).where(eq(questions.id, question.id));
    expect(saved).toMatchObject({
      classId,
      lectureId,
      studentId: student.userId,
      heardText: "what are stomata",
      finalText: "What are stomata?",
      answer: "Stomata leaf ke chhote pores hain.",
      contextLineId: pores.id,
      citedLineId: pores.id,
      status: "answered",
    });
  });

  it("returns the question a retried request created with 200, without spending quota again", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: JSON.stringify({ answer: "Stomata are tiny pores on a leaf.", line: "L1" }) },
    });
    actAs(student);

    const first = await ask(lectureId, stomataQuestion);
    const retry = await ask(lectureId, stomataQuestion);

    expect(first.status).toBe(201);
    expect(retry.status).toBe(200);
    const created = MyQuestionResponse.parse(await first.json()).question;
    expect(MyQuestionResponse.parse(await retry.json()).question).toEqual(created);
    expect(adapters.embeddings.embed).toHaveBeenCalledTimes(1);
    expect(adapters.languageModel.complete).toHaveBeenCalledTimes(1);
    const [counted] = await getDb().select().from(rateLimits).where(eq(rateLimits.key, `question:${student.userId}`));
    expect(counted?.count).toBe(1);
    expect(await getDb().select().from(questions).where(eq(questions.studentId, student.userId))).toHaveLength(1);
  });

  it("saves one question when the same request arrives twice at once, and returns it to both", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: JSON.stringify({ answer: "Stomata are tiny pores on a leaf.", line: "L1" }) },
    });
    actAs(student);

    const responses = await Promise.all([ask(lectureId, stomataQuestion), ask(lectureId, stomataQuestion)]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 201]);
    const returnedIds = await Promise.all(
      responses.map(async (response) => MyQuestionResponse.parse(await response.json()).question.id),
    );
    const saved = await getDb().select().from(questions).where(eq(questions.studentId, student.userId));
    expect(saved).toHaveLength(1);
    expect(returnedIds).toEqual([saved[0]!.id, saved[0]!.id]);
  });

  it("answers a lecture with no transcript as no match, without calling embeddings or the model", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    actAs(student);

    const response = await ask(lectureId, stomataQuestion);

    expect(response.status).toBe(201);
    expect(MyQuestionResponse.parse(await response.json()).question).toMatchObject({
      citedLine: null,
      answer: "I couldn't find this in the lecture's lines.",
      abstainReason: "no_match",
    });
    expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    expect(adapters.languageModel.complete).not.toHaveBeenCalled();
  });

  it("stores the fixed no-match message and reason, not the model's text, for an uncited answer", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: JSON.stringify({ answer: "A black hole is a collapsed star.", line: "L4" }) },
    });
    actAs(student);

    const response = await ask(lectureId, { ...stomataQuestion, text: "What is a black hole?" });

    const { question } = MyQuestionResponse.parse(await response.json());
    const [saved] = await getDb().select().from(questions).where(eq(questions.id, question.id));
    expect(saved).toMatchObject({
      answer: "I couldn't find this in the lecture's lines.",
      abstainReason: "no_match",
      citedLineId: null,
    });
  });

  it("reports a missing Gemini key with 503 key_not_set", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 0, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: false, reason: "key_not_set", missing: ["GEMINI_API_KEY"] });
    actAs(student);

    const response = await ask(lectureId, stomataQuestion);

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: {
        code: "key_not_set",
        message: "Embeddings key not set (GEMINI_API_KEY). Echo can't answer until it is added.",
      },
    });
  });

  it("reports a provider failure with 502 provider_error", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 0, "Leaves have tiny pores called stomata.");
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({ ok: false, reason: "provider_error", message: "503" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    actAs(student);

    const response = await ask(lectureId, stomataQuestion);

    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "provider_error" } });
  });

  it("gives embeddings and the model one route deadline, and saves nothing when it runs out", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 0, "Leaves have tiny pores called stomata.");
    const deadline = Deadline.after(50);
    vi.mocked(routeDeadline).mockReturnValueOnce(deadline);
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockImplementation(
      () =>
        new Promise((resolve) => {
          (adapters.languageModelDeadline as Deadline).signal(30_000).addEventListener("abort", () =>
            resolve({ ok: false, reason: "provider_error", message: "Gemini request failed: aborted" }),
          );
        }),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    actAs(student);

    const response = await ask(lectureId, stomataQuestion);

    expect(adapters.embeddingsDeadline).toBe(deadline);
    expect(adapters.languageModelDeadline).toBe(deadline);
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({ error: { code: "provider_error" } });
    expect(await getDb().select().from(questions).where(eq(questions.studentId, student.userId))).toEqual([]);
  });

  it("says parts have no captions yet when the lecture has a failed part and no line answers", async () => {
    const teacher = await createUser("Ms Verma", "teacher");
    const student = await createUser("Aarav", "student");
    const { lectureId } = await createLecture(teacher, [student]);
    await createLine(lectureId, 0, "Leaves have tiny pores called stomata.");
    await getDb().insert(segments).values({
      lectureId,
      position: 1,
      startMs: 30_000,
      endMs: 60_000,
      text: "",
      transcription: "failed",
      audioPath: `lectures/${lectureId}/1.webm`,
    });
    adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
    adapters.languageModel.complete.mockResolvedValue({
      ok: true,
      value: { text: JSON.stringify({ answer: "Roots drink water.", line: null }) },
    });
    actAs(student);

    const response = await ask(lectureId, { ...stomataQuestion, text: "How do roots take in water?" });

    const { question } = MyQuestionResponse.parse(await response.json());
    expect(question).toMatchObject({
      citedLine: null,
      abstainReason: "captions_incomplete",
      answer: "Parts of this lecture have no captions yet, so I couldn't check those.",
    });
    const [saved] = await getDb().select().from(questions).where(eq(questions.id, question.id));
    expect(saved).toMatchObject({ abstainReason: "captions_incomplete", citedLineId: null });
  });

  describe("explaining an earlier question more simply", () => {
    const simplerQuestion = {
      requestId: "9b2f4c1e-3a5d-4e6f-8a7b-0c1d2e3f4a5b",
      heardText: "",
      text: "Explain it more simply",
      contextLineId: null,
    };

    async function askFirst(lectureId: string, contextLineId: string) {
      adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
      adapters.languageModel.complete.mockResolvedValueOnce({
        ok: true,
        value: { text: JSON.stringify({ answer: "Stomata regulate gas exchange.", line: "L1" }) },
      });
      const response = await ask(lectureId, { ...stomataQuestion, contextLineId });
      return MyQuestionResponse.parse(await response.json()).question;
    }

    it("answers from the parent's lines with its answer in the prompt, and links the follow-up to it", async () => {
      const teacher = await createUser("Ms Verma", "teacher");
      const student = await createUser("Aarav", "student");
      const { lectureId } = await createLecture(teacher, [student]);
      const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
      actAs(student);
      const parent = await askFirst(lectureId, pores.id);
      adapters.embeddings.embed.mockClear();
      adapters.languageModel.complete.mockResolvedValueOnce({
        ok: true,
        value: { text: JSON.stringify({ answer: "Leaves breathe through tiny holes.", line: "L1" }) },
      });

      const response = await ask(lectureId, { ...simplerQuestion, followUpOf: parent.id });

      expect(response.status).toBe(201);
      const { question } = MyQuestionResponse.parse(await response.json());
      expect(question).toMatchObject({
        followUpOf: parent.id,
        contextLine: { id: pores.id },
        citedLine: { id: pores.id },
        answer: "Leaves breathe through tiny holes.",
      });
      expect(adapters.embeddings.embed).not.toHaveBeenCalled();
      expect(JSON.parse(adapters.languageModel.complete.mock.calls[1]![0].messages[0]!.content)).toMatchObject({
        earlier: { question: "What are stomata?", answer: "Stomata regulate gas exchange." },
      });
      const [saved] = await getDb().select().from(questions).where(eq(questions.id, question.id));
      expect(saved).toMatchObject({ parentQuestionId: parent.id, contextLineId: pores.id });
    });

    it("returns the follow-up a retried request created with 200", async () => {
      const teacher = await createUser("Ms Verma", "teacher");
      const student = await createUser("Aarav", "student");
      const { lectureId } = await createLecture(teacher, [student]);
      const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
      actAs(student);
      const parent = await askFirst(lectureId, pores.id);
      adapters.languageModel.complete.mockResolvedValue({
        ok: true,
        value: { text: JSON.stringify({ answer: "Leaves breathe through tiny holes.", line: "L1" }) },
      });

      const first = await ask(lectureId, { ...simplerQuestion, followUpOf: parent.id });
      const retry = await ask(lectureId, { ...simplerQuestion, followUpOf: parent.id });

      expect(first.status).toBe(201);
      expect(retry.status).toBe(200);
      const created = MyQuestionResponse.parse(await first.json()).question;
      expect(MyQuestionResponse.parse(await retry.json()).question).toEqual(created);
      expect(created.followUpOf).toBe(parent.id);
      expect(adapters.languageModel.complete).toHaveBeenCalledTimes(2);
    });

    it("refuses a classmate's question as the parent with 404, without calling the model or saving", async () => {
      const teacher = await createUser("Ms Verma", "teacher");
      const student = await createUser("Aarav", "student");
      const classmate = await createUser("Diya", "student");
      const { lectureId } = await createLecture(teacher, [student, classmate]);
      const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
      actAs(classmate);
      const classmates = await askFirst(lectureId, pores.id);
      adapters.languageModel.complete.mockClear();
      actAs(student);

      const response = await ask(lectureId, { ...simplerQuestion, followUpOf: classmates.id });

      expect(response.status).toBe(404);
      expect(adapters.languageModel.complete).not.toHaveBeenCalled();
      expect(await getDb().select().from(questions).where(eq(questions.studentId, student.userId))).toEqual([]);
    });

    it("refuses the student's own question about another lecture as the parent with 404", async () => {
      const teacher = await createUser("Ms Verma", "teacher");
      const student = await createUser("Aarav", "student");
      const plants = await createLecture(teacher, [student]);
      const animals = await createLecture(teacher, [student]);
      const pores = await createLine(plants.lectureId, 40_000, "Leaves have tiny pores called stomata.");
      actAs(student);
      const aboutPlants = await askFirst(plants.lectureId, pores.id);

      const response = await ask(animals.lectureId, { ...simplerQuestion, followUpOf: aboutPlants.id });

      expect(response.status).toBe(404);
    });

    it("refuses a follow-up asked from a different line than its parent with 400", async () => {
      const teacher = await createUser("Ms Verma", "teacher");
      const student = await createUser("Aarav", "student");
      const { lectureId } = await createLecture(teacher, [student]);
      const pores = await createLine(lectureId, 40_000, "Leaves have tiny pores called stomata.");
      const gases = await createLine(lectureId, 45_000, "Air goes in and out through them.");
      actAs(student);
      const parent = await askFirst(lectureId, pores.id);
      adapters.languageModel.complete.mockClear();

      const response = await ask(lectureId, { ...simplerQuestion, contextLineId: gases.id, followUpOf: parent.id });

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ error: { code: "invalid_request" } });
      expect(adapters.languageModel.complete).not.toHaveBeenCalled();
    });
  });
});
