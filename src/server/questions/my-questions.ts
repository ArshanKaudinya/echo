import "server-only";
import { and, desc, eq, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { LineRef } from "@/contracts/lines";
import type { MyQuestion, MyQuestionListItem } from "@/contracts/student";
import { getDb } from "@/db/client";
import { doubts, lectures, questions, transcriptLines } from "@/db/schema";

export interface LectureQuestionEntry {
  classId: string;
  lectureId: string;
  studentId: string;
  requestId: string;
  heardText: string;
  finalText: string;
  answer: string;
  contextLineId: string | null;
  citedLineId: string | null;
}

export async function saveLectureQuestion(entry: LectureQuestionEntry): Promise<{ id: string; createdAt: string }> {
  const [row] = await getDb()
    .insert(questions)
    .values({ ...entry, status: "answered" })
    .returning({ id: questions.id, createdAt: questions.createdAt });
  if (!row) throw new Error("Inserting a question returned no row.");
  return { id: row.id, createdAt: row.createdAt.toISOString() };
}

/** The student's questions about shared lectures, newest first; questions from before lectures are left out. */
export async function listMyQuestions(
  studentId: string,
  scope: { lectureId: string } | { classId: string },
): Promise<MyQuestionListItem[]> {
  const rows = await selectMyQuestions(
    studentId,
    "lectureId" in scope ? eq(questions.lectureId, scope.lectureId) : eq(lectures.classId, scope.classId),
  );
  return rows.map((row) => ({ ...toMyQuestion(row), lectureTitle: row.lectureTitle }));
}

export async function findMyQuestion(questionId: string, studentId: string): Promise<MyQuestion | null> {
  const [row] = await selectMyQuestions(studentId, eq(questions.id, questionId));
  return row ? toMyQuestion(row) : null;
}

const contextLines = alias(transcriptLines, "context_line");
const citedLines = alias(transcriptLines, "cited_line");

/**
 * The inner join on lectures leaves out questions asked before questions were tied to a lecture. Questions about a
 * lecture the teacher stopped sharing are hidden until it is shared again.
 */
function selectMyQuestions(studentId: string, condition: SQL | undefined) {
  return getDb()
    .select({
      id: questions.id,
      lectureId: lectures.id,
      lectureTitle: lectures.topic,
      text: questions.finalText,
      answer: questions.answer,
      status: questions.status,
      doubtId: doubts.id,
      clearedAt: doubts.clearedAt,
      createdAt: questions.createdAt,
      contextLineId: contextLines.id,
      contextLineStartMs: contextLines.startMs,
      contextLineText: contextLines.text,
      citedLineId: citedLines.id,
      citedLineStartMs: citedLines.startMs,
      citedLineText: citedLines.text,
    })
    .from(questions)
    .innerJoin(lectures, eq(lectures.id, questions.lectureId))
    .leftJoin(contextLines, eq(contextLines.id, questions.contextLineId))
    .leftJoin(citedLines, eq(citedLines.id, questions.citedLineId))
    .leftJoin(doubts, eq(doubts.questionId, questions.id))
    .where(and(eq(questions.studentId, studentId), eq(lectures.status, "published"), condition))
    .orderBy(desc(questions.createdAt), desc(questions.id));
}

type MyQuestionRow = Awaited<ReturnType<typeof selectMyQuestions>>[number];

function toMyQuestion(row: MyQuestionRow): MyQuestion {
  return {
    id: row.id,
    lectureId: row.lectureId,
    text: row.text,
    contextLine: lineRef(row.contextLineId, row.contextLineStartMs, row.contextLineText),
    citedLine: lineRef(row.citedLineId, row.citedLineStartMs, row.citedLineText),
    answer: row.answer ?? "",
    status: row.clearedAt ? "cleared" : row.status,
    sharedWithClass: row.doubtId !== null,
    createdAt: row.createdAt.toISOString(),
  };
}

function lineRef(id: string | null, startMs: number | null, text: string | null): LineRef | null {
  return id === null || startMs === null || text === null ? null : { id, startMs, text };
}
