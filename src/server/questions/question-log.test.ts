import { asc, eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { EMBEDDING_DIMENSIONS } from "@/contracts/enums";
import { classes, lectures, questionSegments, questions, segments, users } from "@/db/schema";
import { findQuestionThread, logQuestion, saveTextbookAnswer } from "./question-log";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

function vectorOf(value: number): number[] {
  return Array.from({ length: EMBEDDING_DIMENSIONS }, () => value);
}

describe.skipIf(!TEST_DATABASE_URL)("question log", () => {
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

  async function createClassWithStudent() {
    const [teacher] = await getDb().insert(users).values({ name: "Teacher", role: "teacher" }).returning();
    const [student] = await getDb().insert(users).values({ name: "Riya", role: "student" }).returning();
    createdUserIds.push(teacher!.id, student!.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name: "Chemistry", code, teacherId: teacher!.id }).returning();
    return { classId: klass!.id, studentId: student!.id };
  }

  async function createSegments(classId: string, count: number) {
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: "Equilibrium", status: "published" })
      .returning();
    const rows = await getDb()
      .insert(segments)
      .values(
        Array.from({ length: count }, (_, position) => ({
          lectureId: lecture!.id,
          position,
          startMs: position * 30_000,
          endMs: (position + 1) * 30_000,
          text: `segment ${position}`,
          transcription: "transcribed" as const,
          audioPath: `lectures/${lecture!.id}/${position}.webm`,
        })),
      )
      .returning({ id: segments.id });
    return rows.map((row) => row.id);
  }

  it("stores the question with the segments its answer used, ranked from 1", async () => {
    const { classId, studentId } = await createClassWithStudent();
    const [first, second] = await createSegments(classId, 2);

    const questionId = await logQuestion({
      classId,
      studentId,
      parentQuestionId: null,
      followUpKind: null,
      embedding: null,
      heardText: "pressure badhane se kya hota hai",
      finalText: "Pressure badhane se kya hota hai?",
      answer: "Equilibrium shifts to fewer gas moles.",
      notCovered: false,
      segmentIds: [second!, first!],
    });

    const [stored] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(stored).toMatchObject({
      classId,
      studentId,
      parentQuestionId: null,
      followUpKind: null,
      embedding: null,
      heardText: "pressure badhane se kya hota hai",
      finalText: "Pressure badhane se kya hota hai?",
      answer: "Equilibrium shifts to fewer gas moles.",
      notCovered: false,
    });
    const used = await getDb()
      .select({ segmentId: questionSegments.segmentId, rank: questionSegments.rank })
      .from(questionSegments)
      .where(eq(questionSegments.questionId, questionId))
      .orderBy(asc(questionSegments.rank));
    expect(used).toEqual([
      { segmentId: second, rank: 1 },
      { segmentId: first, rank: 2 },
    ]);
  });

  it("stores a root question's embedding and a follow-up's kind", async () => {
    const { classId, studentId } = await createClassWithStudent();
    const rootId = await logQuestion({
      classId,
      studentId,
      parentQuestionId: null,
      followUpKind: null,
      embedding: vectorOf(0.5),
      heardText: "",
      finalText: "Why does pressure shift equilibrium?",
      answer: "It moves to fewer gas moles.",
      notCovered: false,
      segmentIds: [],
    });
    const followUpId = await logQuestion({
      classId,
      studentId,
      parentQuestionId: rootId,
      followUpKind: "example",
      embedding: null,
      heardText: "",
      finalText: "Give me an example",
      answer: "Squeezing a syringe of NO2.",
      notCovered: false,
      segmentIds: [],
    });

    const stored = await getDb()
      .select({ id: questions.id, embedding: questions.embedding, followUpKind: questions.followUpKind })
      .from(questions)
      .where(inArray(questions.id, [rootId, followUpId]));
    expect(stored).toEqual(
      expect.arrayContaining([
        { id: rootId, embedding: vectorOf(0.5), followUpKind: null },
        { id: followUpId, embedding: null, followUpKind: "example" },
      ]),
    );
  });

  it("stores a not-covered question with no answer and no segments", async () => {
    const { classId, studentId } = await createClassWithStudent();

    const questionId = await logQuestion({
      classId,
      studentId,
      parentQuestionId: null,
      followUpKind: null,
      embedding: null,
      heardText: "",
      finalText: "What is a black hole?",
      answer: null,
      notCovered: true,
      segmentIds: [],
    });

    const [stored] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(stored).toMatchObject({ answer: null, notCovered: true });
    const used = await getDb().select().from(questionSegments).where(eq(questionSegments.questionId, questionId));
    expect(used).toEqual([]);
  });

  it("finds a follow-up's thread from the root question down", async () => {
    const { classId, studentId } = await createClassWithStudent();
    const base = { classId, studentId, heardText: "", notCovered: false, segmentIds: [] };
    const rootId = await logQuestion({
      ...base,
      parentQuestionId: null,
      followUpKind: null,
      embedding: vectorOf(0.25),
      finalText: "Why?",
      answer: "Because.",
    });
    const simplerId = await logQuestion({
      ...base,
      parentQuestionId: rootId,
      followUpKind: "simpler",
      embedding: null,
      finalText: "Explain it more simply",
      answer: "Simply, because.",
    });
    const deeperId = await logQuestion({
      ...base,
      parentQuestionId: simplerId,
      followUpKind: "deeper",
      embedding: null,
      finalText: "Go deeper",
      answer: null,
    });

    const thread = await findQuestionThread(deeperId);

    expect(thread).toEqual([
      {
        id: rootId,
        classId,
        studentId,
        parentQuestionId: null,
        followUpKind: null,
        finalText: "Why?",
        embedding: vectorOf(0.25),
        answer: "Because.",
        notCovered: false,
      },
      {
        id: simplerId,
        classId,
        studentId,
        parentQuestionId: rootId,
        followUpKind: "simpler",
        finalText: "Explain it more simply",
        embedding: null,
        answer: "Simply, because.",
        notCovered: false,
      },
      {
        id: deeperId,
        classId,
        studentId,
        parentQuestionId: simplerId,
        followUpKind: "deeper",
        finalText: "Go deeper",
        embedding: null,
        answer: null,
        notCovered: false,
      },
    ]);
  });

  it("finds no thread for an unknown question", async () => {
    expect(await findQuestionThread("00000000-0000-4000-8000-000000000000")).toEqual([]);
  });

  it("stores a textbook answer once and keeps the first one", async () => {
    const { classId, studentId } = await createClassWithStudent();
    const questionId = await logQuestion({
      classId,
      studentId,
      parentQuestionId: null,
      followUpKind: null,
      embedding: null,
      heardText: "",
      finalText: "What is a black hole?",
      answer: null,
      notCovered: true,
      segmentIds: [],
    });

    expect(await saveTextbookAnswer(questionId, "A region where gravity traps light.")).toBe(
      "A region where gravity traps light.",
    );
    expect(await saveTextbookAnswer(questionId, "A different answer.")).toBe("A region where gravity traps light.");
    const [stored] = await getDb().select().from(questions).where(eq(questions.id, questionId));
    expect(stored?.answer).toBe("A region where gravity traps light.");
  });
});
