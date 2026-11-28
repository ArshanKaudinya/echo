import "server-only";
import { and, asc, desc, eq, inArray, isNull, type SQL } from "drizzle-orm";
import type { AnswerReference, ReviewedQuestion } from "@/contracts/questions";
import { getDb } from "@/db/client";
import { classes, lectures, questionSegments, questions, segments } from "@/db/schema";
import { audioUrl } from "@/server/storage";

const REVIEWED_QUESTION_LIMIT = 200;
const NOT_COVERED_LIMIT = 50;

const reviewedColumns = {
  id: questions.id,
  finalText: questions.finalText,
  answer: questions.answer,
  notCovered: questions.notCovered,
  teacherAnswer: questions.teacherAnswer,
  createdAt: questions.createdAt,
};

type ReviewedRow = Pick<typeof questions.$inferSelect, keyof typeof reviewedColumns>;

/** New questions (not follow-ups) whose answers cited this lecture, newest first. */
export async function listReviewedQuestions(lectureId: string): Promise<ReviewedQuestion[]> {
  const citingLecture = getDb()
    .select({ questionId: questionSegments.questionId })
    .from(questionSegments)
    .innerJoin(segments, eq(segments.id, questionSegments.segmentId))
    .where(eq(segments.lectureId, lectureId));
  return selectReviewed(
    and(isNull(questions.parentQuestionId), inArray(questions.id, citingLecture)),
    REVIEWED_QUESTION_LIMIT,
  );
}

/** New questions in the teacher's class that its lectures didn't cover, newest first. */
export async function listNotCoveredQuestions(classId: string, teacherId: string): Promise<ReviewedQuestion[]> {
  const taughtClass = getDb()
    .select({ id: classes.id })
    .from(classes)
    .where(and(eq(classes.id, classId), eq(classes.teacherId, teacherId)));
  return selectReviewed(
    and(inArray(questions.classId, taughtClass), isNull(questions.parentQuestionId), eq(questions.notCovered, true)),
    NOT_COVERED_LIMIT,
  );
}

export async function findReviewedQuestion(questionId: string): Promise<ReviewedQuestion | null> {
  const [question] = await selectReviewed(eq(questions.id, questionId), 1);
  return question ?? null;
}

async function selectReviewed(condition: SQL | undefined, limit: number): Promise<ReviewedQuestion[]> {
  const rows = await getDb()
    .select(reviewedColumns)
    .from(questions)
    .where(condition)
    .orderBy(desc(questions.createdAt), desc(questions.id))
    .limit(limit);
  const referencesByQuestion = await findReferences(rows.map((row) => row.id));
  return rows.map((row) => toReviewedQuestion(row, referencesByQuestion.get(row.id) ?? []));
}

function toReviewedQuestion(row: ReviewedRow, references: AnswerReference[]): ReviewedQuestion {
  return { ...row, references, createdAt: row.createdAt.toISOString() };
}

/** Each question's cited segments, best-ranked first. */
async function findReferences(questionIds: readonly string[]): Promise<Map<string, AnswerReference[]>> {
  const referencesByQuestion = new Map<string, AnswerReference[]>();
  if (questionIds.length === 0) return referencesByQuestion;

  const rows = await getDb()
    .select({
      questionId: questionSegments.questionId,
      segmentId: segments.id,
      lectureId: lectures.id,
      lectureTopic: lectures.topic,
      lectureStartedAt: lectures.startedAt,
      startMs: segments.startMs,
      audioPath: segments.audioPath,
    })
    .from(questionSegments)
    .innerJoin(segments, eq(segments.id, questionSegments.segmentId))
    .innerJoin(lectures, eq(lectures.id, segments.lectureId))
    .where(inArray(questionSegments.questionId, [...questionIds]))
    .orderBy(asc(questionSegments.questionId), asc(questionSegments.rank));

  for (const { questionId, audioPath, lectureStartedAt, ...reference } of rows) {
    const references = referencesByQuestion.get(questionId) ?? [];
    references.push({ ...reference, lectureStartedAt: lectureStartedAt.toISOString(), audioUrl: audioUrl(audioPath) });
    referencesByQuestion.set(questionId, references);
  }
  return referencesByQuestion;
}
