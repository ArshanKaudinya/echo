import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { AskQuestionResponse } from "@/contracts/questions";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, memberships, questions, segments, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as answerFromTextbook } from "../../../questions/[questionId]/textbook/route";
import { POST as askQuestion } from "./route";
import { POST as transcribeQuestion } from "./transcribe/route";

const adapters = vi.hoisted(() => ({
  speechToText: { isConfigured: vi.fn(() => true), transcribe: vi.fn() },
  embeddings: { isConfigured: vi.fn(() => true), embed: vi.fn() },
  languageModel: { isConfigured: vi.fn(() => true), complete: vi.fn() },
}));

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn(), endSession: vi.fn() }));
vi.mock("@/server/adapters", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/adapters")>()),
  getSpeechToText: () => adapters.speechToText,
  getEmbeddings: () => adapters.embeddings,
  getLanguageModel: () => adapters.languageModel,
}));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

function vectorOf(value: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value);
}

describe.skipIf(!testDatabaseUrl)("question routes against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    adapters.speechToText.transcribe.mockReset();
    adapters.embeddings.embed.mockReset();
    adapters.languageModel.complete.mockReset();
  });

  afterEach(async () => {
    if (createdUserIds.length > 0) await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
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

  async function createClass(teacher: SessionUser, members: readonly SessionUser[] = []): Promise<string> {
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [row] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher.userId }).returning();
    if (members.length > 0) {
      await getDb().insert(memberships).values(members.map((member) => ({ classId: row!.id, userId: member.userId })));
    }
    return row!.id;
  }

  function actAs(user: SessionUser | null) {
    vi.mocked(getSession).mockResolvedValue(user);
  }

  function ask(classId: string, body: unknown) {
    return askQuestion(new Request("http://echo.test", { method: "POST", body: JSON.stringify(body) }), {
      params: Promise.resolve({ classId }),
    });
  }

  function transcribe(classId: string) {
    const form = new FormData();
    form.set("audio", new File([new Uint8Array([1, 2, 3, 4])], "question.webm", { type: "audio/webm" }));
    return transcribeQuestion(
      new Request("http://echo.test", { method: "POST", body: form, headers: { "content-length": "1024" } }),
      { params: Promise.resolve({ classId }) },
    );
  }

  function textbook(questionId: string) {
    return answerFromTextbook(new Request("http://echo.test", { method: "POST" }), {
      params: Promise.resolve({ questionId }),
    });
  }

  const newQuestion = { heardText: "", finalText: "What happens when pressure increases?", parentQuestionId: null, followUp: null };

  describe("POST /api/classes/[classId]/questions", () => {
    it("refuses a signed-out visitor with 401", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const classId = await createClass(teacher);
      actAs(null);

      expect((await ask(classId, newQuestion)).status).toBe(401);
    });

    it("refuses the class's own teacher with 403", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const classId = await createClass(teacher);
      actAs(teacher);

      expect((await ask(classId, newQuestion)).status).toBe(403);
    });

    it("hides a class the student has not joined with 404", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const outsider = await createUser("Kabir", "student");
      const classId = await createClass(teacher);
      actAs(outsider);

      expect((await ask(classId, newQuestion)).status).toBe(404);
      expect(adapters.embeddings.embed).not.toHaveBeenCalled();
    });

    it("answers 404 for a class ID that is not a UUID", async () => {
      actAs(await createUser("Riya", "student"));

      expect((await ask("not-a-class", newQuestion)).status).toBe(404);
    });

    it("refuses a follow-up that names only one of the earlier question and the kind", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const student = await createUser("Riya", "student");
      const classId = await createClass(teacher, [student]);
      actAs(student);

      const missingKind = await ask(classId, { ...newQuestion, parentQuestionId: crypto.randomUUID() });
      const missingParent = await ask(classId, { ...newQuestion, followUp: "simpler" });

      expect(missingKind.status).toBe(400);
      expect(missingParent.status).toBe(400);
    });

    it("answers a member from class, logs the question's embedding and reports Server-Timing", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const student = await createUser("Riya", "student");
      const classId = await createClass(teacher, [student]);
      const [lecture] = await getDb()
        .insert(lectures)
        .values({ classId, topic: "Le Chatelier's Principle", status: "published" })
        .returning();
      const [segment] = await getDb()
        .insert(segments)
        .values({
          lectureId: lecture!.id,
          position: 0,
          startMs: 0,
          endMs: 30_000,
          text: "Pressure shifts equilibrium towards fewer gas moles.",
          transcription: "transcribed",
          audioPath: `lectures/${lecture!.id}/0000.webm`,
          embedding: vectorOf(0.5),
        })
        .returning();
      adapters.embeddings.embed.mockResolvedValue({ ok: true, value: [vectorOf(0.5)] });
      adapters.languageModel.complete.mockResolvedValue({
        ok: true,
        value: { text: JSON.stringify({ answer: "It shifts to fewer gas moles.", segments: ["S1"], teacherAnswers: [] }) },
      });
      actAs(student);

      const response = await ask(classId, newQuestion);

      expect(response.status).toBe(200);
      const body = AskQuestionResponse.parse(await response.json());
      expect(body.answer).toMatchObject({
        kind: "from_class",
        checkedByTeacher: false,
        references: [{ segmentId: segment!.id }],
      });
      expect(response.headers.get("Server-Timing")).toMatch(
        /^embed;dur=\d+, retrieve;dur=\d+, llm;dur=\d+, total;dur=\d+$/,
      );
      const [logged] = await getDb()
        .select({ embedding: questions.embedding })
        .from(questions)
        .where(eq(questions.id, body.questionId));
      expect(logged?.embedding).toEqual(vectorOf(0.5));
    });
  });

  describe("POST /api/classes/[classId]/questions/transcribe", () => {
    it("refuses a signed-out visitor with 401", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const classId = await createClass(teacher);
      actAs(null);

      expect((await transcribe(classId)).status).toBe(401);
    });

    it("refuses the class's own teacher with 403", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const classId = await createClass(teacher);
      actAs(teacher);

      expect((await transcribe(classId)).status).toBe(403);
    });

    it("hides a class the student has not joined with 404, without transcribing", async () => {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const outsider = await createUser("Kabir", "student");
      const classId = await createClass(teacher);
      actAs(outsider);

      expect((await transcribe(classId)).status).toBe(404);
      expect(adapters.speechToText.transcribe).not.toHaveBeenCalled();
    });
  });

  describe("POST /api/questions/[questionId]/textbook", () => {
    async function notCoveredQuestion(asker: SessionUser) {
      const teacher = await createUser("Mrs Iyer", "teacher");
      const classId = await createClass(teacher, [asker]);
      const [question] = await getDb()
        .insert(questions)
        .values({ classId, studentId: asker.userId, heardText: "", finalText: "What is a black hole?", notCovered: true })
        .returning();
      return { teacher, questionId: question!.id };
    }

    it("refuses a signed-out visitor with 401", async () => {
      const { questionId } = await notCoveredQuestion(await createUser("Riya", "student"));
      actAs(null);

      expect((await textbook(questionId)).status).toBe(401);
    });

    it("refuses a teacher with 403", async () => {
      const { teacher, questionId } = await notCoveredQuestion(await createUser("Riya", "student"));
      actAs(teacher);

      expect((await textbook(questionId)).status).toBe(403);
    });

    it("hides another student's question with 404, without asking the model", async () => {
      const { questionId } = await notCoveredQuestion(await createUser("Riya", "student"));
      actAs(await createUser("Kabir", "student"));

      expect((await textbook(questionId)).status).toBe(404);
      expect(adapters.languageModel.complete).not.toHaveBeenCalled();
    });

    it("answers 404 for a question ID that is not a UUID", async () => {
      actAs(await createUser("Riya", "student"));

      expect((await textbook("not-a-question")).status).toBe(404);
    });
  });
});
