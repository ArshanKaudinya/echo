import { inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSIONS, type LectureStatus } from "@/contracts/enums";
import { getDb, getPool } from "@/db/client";
import { classes, lectures, questionSegments, questions, segments, users } from "@/db/schema";
import { findRelevantTeacherAnswers } from "./teacher-answers";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** A unit vector at `degrees` from the first axis, so cosine distance to unitVector(0) is 1 − cos(degrees). */
function unitVector(degrees: number): number[] {
  const radians = (degrees * Math.PI) / 180;
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  vector[0] = Math.cos(radians);
  vector[1] = Math.sin(radians);
  return vector;
}

describe.skipIf(!TEST_DATABASE_URL)("findRelevantTeacherAnswers", () => {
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

  async function createClassWithStudent(name: string) {
    const [teacher] = await getDb().insert(users).values({ name: `${name} teacher`, role: "teacher" }).returning();
    const [student] = await getDb().insert(users).values({ name: `${name} student`, role: "student" }).returning();
    createdUserIds.push(teacher!.id, student!.id);
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [klass] = await getDb().insert(classes).values({ name, code, teacherId: teacher!.id }).returning();
    return { classId: klass!.id, studentId: student!.id };
  }

  async function createSegment(classId: string, status: LectureStatus, position: number) {
    const [lecture] = await getDb()
      .insert(lectures)
      .values({ classId, topic: `${status} lecture`, status, startedAt: new Date("2026-10-29T04:30:00.000Z") })
      .returning();
    const [segment] = await getDb()
      .insert(segments)
      .values({
        lectureId: lecture!.id,
        position,
        startMs: position * 30_000,
        endMs: (position + 1) * 30_000,
        text: `segment ${position}`,
        transcription: "transcribed",
        audioPath: `lectures/${lecture!.id}/${position}.webm`,
      })
      .returning();
    return { lecture: lecture!, segment: segment! };
  }

  async function createQuestion(
    owner: { classId: string; studentId: string },
    fields: { finalText: string; embedding: number[] | null; teacherAnswer: string | null; citedSegmentIds?: string[] },
  ) {
    const [question] = await getDb()
      .insert(questions)
      .values({
        classId: owner.classId,
        studentId: owner.studentId,
        heardText: "",
        finalText: fields.finalText,
        embedding: fields.embedding,
        answer: "Echo's first answer.",
        teacherAnswer: fields.teacherAnswer,
        teacherCorrectedAt: fields.teacherAnswer === null ? null : new Date(),
      })
      .returning();
    const cited = fields.citedSegmentIds ?? [];
    if (cited.length > 0) {
      await getDb()
        .insert(questionSegments)
        .values(cited.map((segmentId, index) => ({ questionId: question!.id, segmentId, rank: index + 1 })));
    }
    return question!;
  }

  it("returns corrected questions within the distance cut-off, nearest first, at most two", async () => {
    const chemistry = await createClassWithStudent("Chemistry");
    await createQuestion(chemistry, { finalText: "At 30°", embedding: unitVector(30), teacherAnswer: "Answer at 30°" });
    await createQuestion(chemistry, { finalText: "At 10°", embedding: unitVector(10), teacherAnswer: "Answer at 10°" });
    await createQuestion(chemistry, { finalText: "At 20°", embedding: unitVector(20), teacherAnswer: "Answer at 20°" });

    const found = await findRelevantTeacherAnswers(chemistry.classId, unitVector(0));

    expect(found).toEqual([
      { question: "At 10°", answer: "Answer at 10°", references: [] },
      { question: "At 20°", answer: "Answer at 20°", references: [] },
    ]);
  });

  it("leaves out a corrected question beyond the cut-off", async () => {
    const chemistry = await createClassWithStudent("Chemistry");
    // 1 − cos(45°) ≈ 0.29 is within 0.35; 1 − cos(55°) ≈ 0.43 is not.
    await createQuestion(chemistry, { finalText: "Close", embedding: unitVector(45), teacherAnswer: "Close answer" });
    await createQuestion(chemistry, { finalText: "Far", embedding: unitVector(55), teacherAnswer: "Far answer" });

    const found = await findRelevantTeacherAnswers(chemistry.classId, unitVector(0));

    expect(found.map((teacherAnswer) => teacherAnswer.question)).toEqual(["Close"]);
  });

  it("ignores uncorrected questions, questions without an embedding and other classes' corrections", async () => {
    const chemistry = await createClassWithStudent("Chemistry");
    const physics = await createClassWithStudent("Physics");
    await createQuestion(chemistry, { finalText: "Uncorrected", embedding: unitVector(0), teacherAnswer: null });
    await createQuestion(chemistry, { finalText: "Follow-up", embedding: null, teacherAnswer: "Corrected follow-up" });
    await createQuestion(physics, { finalText: "Other class", embedding: unitVector(0), teacherAnswer: "Physics answer" });

    expect(await findRelevantTeacherAnswers(chemistry.classId, unitVector(0))).toEqual([]);
  });

  it("attaches the corrected question's cited segments from published lectures only, in rank order", async () => {
    const chemistry = await createClassWithStudent("Chemistry");
    const first = await createSegment(chemistry.classId, "published", 4);
    const second = await createSegment(chemistry.classId, "published", 2);
    const unpublished = await createSegment(chemistry.classId, "draft", 0);
    await createQuestion(chemistry, {
      finalText: "Pressure badhane se kya hota hai?",
      embedding: unitVector(0),
      teacherAnswer: "Equilibrium moves to fewer gas moles.",
      citedSegmentIds: [second.segment.id, unpublished.segment.id, first.segment.id],
    });

    const [found] = await findRelevantTeacherAnswers(chemistry.classId, unitVector(0));

    expect(found).toEqual({
      question: "Pressure badhane se kya hota hai?",
      answer: "Equilibrium moves to fewer gas moles.",
      references: [
        {
          segmentId: second.segment.id,
          lectureId: second.lecture.id,
          lectureTopic: "published lecture",
          lectureStartedAt: "2026-10-29T04:30:00.000Z",
          startMs: 60_000,
          audioUrl: `/api/audio/lectures/${second.lecture.id}/2.webm`,
        },
        {
          segmentId: first.segment.id,
          lectureId: first.lecture.id,
          lectureTopic: "published lecture",
          lectureStartedAt: "2026-10-29T04:30:00.000Z",
          startMs: 120_000,
          audioUrl: `/api/audio/lectures/${first.lecture.id}/4.webm`,
        },
      ],
    });
  });
});
