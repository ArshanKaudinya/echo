import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { classes, doubts, lectures, memberships, questions, segments, transcriptLines, users } from "@/db/schema";
import {
  findMyQuestion,
  findMyQuestionByRequest,
  findParentQuestion,
  listMyQuestions,
  saveLectureQuestion,
} from "./my-questions";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DATABASE_URL)("my questions", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
  });

  afterEach(async () => {
    if (createdUserIds.length > 0) await getDb().delete(users).where(inArray(users.id, createdUserIds.splice(0)));
  });

  afterAll(async () => {
    vi.stubEnv("DATABASE_URL", TEST_DATABASE_URL);
    await getPool().end();
  });

  async function createUser(name: string, role: "teacher" | "student") {
    const [user] = await getDb().insert(users).values({ name, role }).returning();
    createdUserIds.push(user!.id);
    return user!;
  }

  async function createLecture(topic: string, members: readonly { id: string }[]) {
    const teacher = await createUser("Ms Verma", "teacher");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "7-B", code, teacherId: teacher.id }).returning();
    if (members.length > 0) {
      await getDb().insert(memberships).values(members.map((member) => ({ classId: klass!.id, userId: member.id })));
    }
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId: klass!.id, topic, status: "published" })
      .returning();
    return lecture!;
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
      })
      .returning();
    const [line] = await getDb()
      .insert(transcriptLines)
      .values({ lectureId, segmentId: segment!.id, startMs, endMs: startMs + 5_000, text })
      .returning();
    return line!;
  }

  async function createQuestion(values: Partial<typeof questions.$inferInsert> & { classId: string; studentId: string }) {
    const [question] = await getDb()
      .insert(questions)
      .values({ heardText: "", finalText: "What are stomata?", ...values })
      .returning();
    return question!;
  }

  it("lists the student's lecture questions newest first, with their lines and lecture title", async () => {
    const student = await createUser("Aarav", "student");
    const plants = await createLecture("Nutrition in Plants", [student]);
    const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
    const gases = await createLine(plants.id, 45_000, "Air goes in and out through them.");
    const older = await createQuestion({
      classId: plants.classId,
      studentId: student.id,
      lectureId: plants.id,
      finalText: "What are stomata?",
      answer: "Tiny pores on leaves.",
      contextLineId: pores.id,
      citedLineId: gases.id,
      createdAt: new Date("2026-11-27T10:00:00.000Z"),
    });
    const newer = await createQuestion({
      classId: plants.classId,
      studentId: student.id,
      lectureId: plants.id,
      finalText: "What is a black hole?",
      answer: null,
      abstainReason: "no_match",
      createdAt: new Date("2026-11-28T10:00:00.000Z"),
    });

    expect(await listMyQuestions(student.id, { classId: plants.classId })).toEqual([
      {
        id: newer.id,
        lectureId: plants.id,
        lectureTitle: "Nutrition in Plants",
        followUpOf: null,
        text: "What is a black hole?",
        contextLine: null,
        citedLine: null,
        answer: "",
        abstainReason: "no_match",
        status: "answered",
        sharedWithClass: false,
        teacherReply: null,
        createdAt: "2026-11-28T10:00:00.000Z",
      },
      {
        id: older.id,
        lectureId: plants.id,
        followUpOf: null,
        lectureTitle: "Nutrition in Plants",
        text: "What are stomata?",
        contextLine: { id: pores.id, startMs: 40_000, text: "Leaves have tiny pores called stomata." },
        citedLine: { id: gases.id, startMs: 45_000, text: "Air goes in and out through them." },
        answer: "Tiny pores on leaves.",
        abstainReason: null,
        status: "answered",
        sharedWithClass: false,
        teacherReply: null,
        createdAt: "2026-11-27T10:00:00.000Z",
      },
    ]);
  });

  it("reports a question whose doubt the teacher cleared as cleared, and an uncleared one as unclear", async () => {
    const student = await createUser("Aarav", "student");
    const plants = await createLecture("Nutrition in Plants", [student]);
    const cleared = await createQuestion({
      classId: plants.classId,
      studentId: student.id,
      lectureId: plants.id,
      finalText: "Why are leaves green?",
      status: "unclear",
    });
    const waiting = await createQuestion({
      classId: plants.classId,
      studentId: student.id,
      lectureId: plants.id,
      finalText: "What is chlorophyll?",
      status: "unclear",
    });
    await getDb()
      .insert(doubts)
      .values([
        {
          classId: plants.classId,
          lectureId: plants.id,
          questionId: cleared.id,
          authorId: student.id,
          text: "Why are leaves green?",
          clearedAt: new Date(),
        },
        {
          classId: plants.classId,
          lectureId: plants.id,
          questionId: waiting.id,
          authorId: student.id,
          text: "What is chlorophyll?",
        },
      ]);

    const listed = await listMyQuestions(student.id, { classId: plants.classId });
    const statuses = Object.fromEntries(listed.map((question) => [question.id, question.status]));

    expect(statuses).toEqual({ [cleared.id]: "cleared", [waiting.id]: "unclear" });
  });

  it("leaves out questions without a lecture and other students' questions", async () => {
    const student = await createUser("Aarav", "student");
    const classmate = await createUser("Diya", "student");
    const plants = await createLecture("Nutrition in Plants", [student, classmate]);
    const own = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });
    await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: null });
    await createQuestion({ classId: plants.classId, studentId: classmate.id, lectureId: plants.id });

    expect((await listMyQuestions(student.id, { classId: plants.classId })).map((question) => question.id)).toEqual([own.id]);
  });

  it("lists only the questions about the given class's lectures", async () => {
    const student = await createUser("Aarav", "student");
    const plants = await createLecture("Nutrition in Plants", [student]);
    const fractions = await createLecture("Fractions", [student]);
    const aboutPlants = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });
    await createQuestion({ classId: fractions.classId, studentId: student.id, lectureId: fractions.id });

    const listed = await listMyQuestions(student.id, { classId: plants.classId });

    expect(listed.map((question) => question.id)).toEqual([aboutPlants.id]);
  });

  it("narrows the list to one lecture", async () => {
    const student = await createUser("Aarav", "student");
    const plants = await createLecture("Nutrition in Plants", [student]);
    const animals = await createLecture("Nutrition in Animals", [student]);
    const aboutPlants = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });
    await createQuestion({ classId: animals.classId, studentId: student.id, lectureId: animals.id });

    const listed = await listMyQuestions(student.id, { lectureId: plants.id });

    expect(listed.map((question) => question.id)).toEqual([aboutPlants.id]);
  });

  describe("findMyQuestion", () => {
    it("finds the student's own question without the lecture title", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        answer: "Tiny pores on leaves.",
        abstainReason: "no_match",
        status: "resolved",
      });

      const found = await findMyQuestion(question.id, student.id);

      expect(found).toEqual({
        id: question.id,
        lectureId: plants.id,
        followUpOf: null,
        text: "What are stomata?",
        contextLine: null,
        citedLine: null,
        answer: "Tiny pores on leaves.",
        abstainReason: "no_match",
        status: "resolved",
        sharedWithClass: false,
        teacherReply: null,
        createdAt: question.createdAt.toISOString(),
      });
    });

    it("does not find another student's question", async () => {
      const student = await createUser("Aarav", "student");
      const classmate = await createUser("Diya", "student");
      const plants = await createLecture("Nutrition in Plants", [student, classmate]);
      const question = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });

      expect(await findMyQuestion(question.id, classmate.id)).toBeNull();
    });

    it("keeps a question whose cited line was deleted, without the line and as no match", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        citedLineId: pores.id,
        abstainReason: null,
      });
      await getDb().delete(transcriptLines).where(eq(transcriptLines.id, pores.id));

      expect(await findMyQuestion(question.id, student.id)).toMatchObject({ citedLine: null, abstainReason: "no_match" });
    });

    it("keeps the stored reason of a question that abstained", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        abstainReason: "captions_incomplete",
      });

      expect(await findMyQuestion(question.id, student.id)).toMatchObject({
        citedLine: null,
        abstainReason: "captions_incomplete",
      });
    });

    it("names the question a follow-up asked to explain more simply", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const parent = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });
      const followUp = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        finalText: "Explain it more simply",
        parentQuestionId: parent.id,
      });

      expect(await findMyQuestion(followUp.id, student.id)).toMatchObject({ followUpOf: parent.id });
      expect(await findMyQuestion(parent.id, student.id)).toMatchObject({ followUpOf: null });
    });

    it("shows the teacher's reply to the class doubt the question was shared as", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        finalText: "Why are leaves green?",
        status: "unclear",
      });
      await getDb().insert(doubts).values({
        classId: plants.classId,
        lectureId: plants.id,
        questionId: question.id,
        authorId: student.id,
        text: "Why are leaves green?",
        teacherReply: "Chlorophyll reflects green light; we'll see it again on Friday.",
        teacherRepliedAt: new Date("2026-11-29T08:30:00.000Z"),
      });

      expect(await findMyQuestion(question.id, student.id)).toMatchObject({
        sharedWithClass: true,
        teacherReply: {
          text: "Chlorophyll reflects green light; we'll see it again on Friday.",
          repliedAt: "2026-11-29T08:30:00.000Z",
        },
      });
    });

    it("does not find a question in a class the student left, and finds it again once they rejoin", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const question = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });

      await getDb().delete(memberships).where(eq(memberships.userId, student.id));
      const whileAway = await findMyQuestion(question.id, student.id);
      await getDb().insert(memberships).values({ classId: plants.classId, userId: student.id });
      const afterRejoining = await findMyQuestion(question.id, student.id);

      expect(whileAway).toBeNull();
      expect(afterRejoining).toMatchObject({ id: question.id });
    });
  });

  describe("findMyQuestionByRequest", () => {
    it("finds the question the student's request created, and not another student's with the same request id", async () => {
      const student = await createUser("Aarav", "student");
      const classmate = await createUser("Diya", "student");
      const plants = await createLecture("Nutrition in Plants", [student, classmate]);
      const requestId = crypto.randomUUID();
      const question = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id, requestId });

      expect(await findMyQuestionByRequest(student.id, requestId)).toMatchObject({ id: question.id });
      expect(await findMyQuestionByRequest(classmate.id, requestId)).toBeNull();
    });
  });

  describe("findParentQuestion", () => {
    it("finds the student's own question on the lecture with its lines and Echo's answer", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
      const gases = await createLine(plants.id, 45_000, "Air goes in and out through them.");
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        finalText: "What are stomata?",
        answer: "Tiny pores on leaves.",
        contextLineId: pores.id,
        citedLineId: gases.id,
      });

      expect(await findParentQuestion(question.id, student.id, plants.id)).toEqual({
        id: question.id,
        text: "What are stomata?",
        answer: "Tiny pores on leaves.",
        contextLineId: pores.id,
        citedLineId: gases.id,
      });
    });

    it("gives no answer for a question Echo abstained on", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const question = await createQuestion({
        classId: plants.classId,
        studentId: student.id,
        lectureId: plants.id,
        answer: "I couldn't find this in the lecture's lines.",
        abstainReason: "no_match",
      });

      expect(await findParentQuestion(question.id, student.id, plants.id)).toMatchObject({ answer: null });
    });

    it("does not find a classmate's question or the student's question on another lecture", async () => {
      const student = await createUser("Aarav", "student");
      const classmate = await createUser("Diya", "student");
      const plants = await createLecture("Nutrition in Plants", [student, classmate]);
      const animals = await createLecture("Nutrition in Animals", [student]);
      const classmates = await createQuestion({ classId: plants.classId, studentId: classmate.id, lectureId: plants.id });
      const aboutAnimals = await createQuestion({ classId: animals.classId, studentId: student.id, lectureId: animals.id });

      expect(await findParentQuestion(classmates.id, student.id, plants.id)).toBeNull();
      expect(await findParentQuestion(aboutAnimals.id, student.id, plants.id)).toBeNull();
    });
  });

  describe("saveLectureQuestion", () => {
    function entry(fields: { classId: string; lectureId: string; studentId: string; requestId: string }) {
      return {
        ...fields,
        heardText: "what are stomata",
        finalText: "What are stomata?",
        answer: "Stomata are tiny pores on a leaf.",
        abstainReason: "no_match" as const,
        contextLineId: null,
        citedLineId: null,
        parentQuestionId: null,
      };
    }

    it("saves an answered question once per request id", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
      const requestId = crypto.randomUUID();
      const question = {
        ...entry({ classId: plants.classId, lectureId: plants.id, studentId: student.id, requestId }),
        contextLineId: pores.id,
        citedLineId: pores.id,
        abstainReason: null,
      };

      const first = await saveLectureQuestion(question);
      const retry = await saveLectureQuestion(question);

      expect(first).toMatchObject({ kind: "saved" });
      expect(retry).toEqual({ kind: "duplicate_request" });
      const saved = await getDb().select().from(questions).where(eq(questions.studentId, student.id));
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({ requestId, contextLineId: pores.id, citedLineId: pores.id, status: "answered" });
    });

    it("stores the question a follow-up explains more simply", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const parent = await createQuestion({ classId: plants.classId, studentId: student.id, lectureId: plants.id });

      const result = await saveLectureQuestion({
        ...entry({ classId: plants.classId, lectureId: plants.id, studentId: student.id, requestId: crypto.randomUUID() }),
        finalText: "Explain it more simply",
        parentQuestionId: parent.id,
      });

      if (result.kind !== "saved") throw new Error(`Expected a save, got ${result.kind}`);
      const [saved] = await getDb().select().from(questions).where(eq(questions.id, result.id));
      expect(saved).toMatchObject({ parentQuestionId: parent.id, finalText: "Explain it more simply" });
    });

    it("reports a cited line deleted before the save instead of saving a citation to nothing", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
      await getDb().delete(transcriptLines).where(eq(transcriptLines.id, pores.id));

      const result = await saveLectureQuestion({
        ...entry({ classId: plants.classId, lectureId: plants.id, studentId: student.id, requestId: crypto.randomUUID() }),
        citedLineId: pores.id,
      });

      expect(result).toEqual({ kind: "cited_line_missing" });
      expect(await getDb().select().from(questions).where(eq(questions.studentId, student.id))).toEqual([]);
    });

    it("reports a context line deleted before the save", async () => {
      const student = await createUser("Aarav", "student");
      const plants = await createLecture("Nutrition in Plants", [student]);
      const pores = await createLine(plants.id, 40_000, "Leaves have tiny pores called stomata.");
      await getDb().delete(transcriptLines).where(eq(transcriptLines.id, pores.id));

      const result = await saveLectureQuestion({
        ...entry({ classId: plants.classId, lectureId: plants.id, studentId: student.id, requestId: crypto.randomUUID() }),
        contextLineId: pores.id,
      });

      expect(result).toEqual({ kind: "context_line_missing" });
      expect(await getDb().select().from(questions).where(eq(questions.studentId, student.id))).toEqual([]);
    });
  });
});
