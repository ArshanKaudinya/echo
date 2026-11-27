import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { questionSegments, questions } from "@/db/schema";

export interface LoggedQuestion {
  id: string;
  classId: string;
  studentId: string;
  parentQuestionId: string | null;
  finalText: string;
  answer: string | null;
  notCovered: boolean;
}

export interface QuestionLogEntry {
  classId: string;
  studentId: string;
  parentQuestionId: string | null;
  heardText: string;
  finalText: string;
  answer: string | null;
  notCovered: boolean;
  /** Segments the answer used, most relevant first. */
  segmentIds: readonly string[];
}

export async function logQuestion(entry: QuestionLogEntry): Promise<string> {
  const { segmentIds, ...question } = entry;
  return getDb().transaction(async (tx) => {
    const [row] = await tx.insert(questions).values(question).returning({ id: questions.id });
    if (!row) throw new Error("Inserting a question returned no row.");
    if (segmentIds.length > 0) {
      await tx
        .insert(questionSegments)
        .values(segmentIds.map((segmentId, index) => ({ questionId: row.id, segmentId, rank: index + 1 })));
    }
    return row.id;
  });
}

/** Keeps an answer that is already stored, so concurrent requests agree; resolves the stored answer. */
export async function saveTextbookAnswer(questionId: string, answer: string): Promise<string> {
  const [row] = await getDb()
    .update(questions)
    .set({ answer: sql`coalesce(${questions.answer}, ${answer})` })
    .where(and(eq(questions.id, questionId), eq(questions.notCovered, true)))
    .returning({ answer: questions.answer });
  if (!row?.answer) throw new Error(`Question ${questionId} is not a not-covered question.`);
  return row.answer;
}

interface ThreadRow extends Record<string, unknown> {
  id: string;
  class_id: string;
  student_id: string;
  parent_question_id: string | null;
  final_text: string;
  answer: string | null;
  not_covered: boolean;
}

/** The question and its ancestors, root first; empty when the question does not exist. */
export async function findQuestionThread(questionId: string): Promise<LoggedQuestion[]> {
  const { rows } = await getDb().execute<ThreadRow>(sql`
    with recursive thread as (
      select ${questions.id} as id, ${questions.parentQuestionId} as parent_question_id, 0 as depth
      from ${questions}
      where ${questions.id} = ${questionId}
      union all
      select parent.id, parent.parent_question_id, thread.depth + 1
      from ${questions} parent
      inner join thread on parent.id = thread.parent_question_id
    )
    select q.id, q.class_id, q.student_id, q.parent_question_id, q.final_text, q.answer, q.not_covered
    from thread
    inner join ${questions} q on q.id = thread.id
    order by thread.depth desc
  `);

  return rows.map((row) => ({
    id: row.id,
    classId: row.class_id,
    studentId: row.student_id,
    parentQuestionId: row.parent_question_id,
    finalText: row.final_text,
    answer: row.answer,
    notCovered: row.not_covered,
  }));
}
