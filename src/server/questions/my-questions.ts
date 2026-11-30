import "server-only";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { LineRef } from "@/contracts/lines";
import type { AbstainReason, MyQuestion, MyQuestionListItem } from "@/contracts/student";
import { getDb } from "@/db/client";
import { doubts, lectures, memberships, questions, transcriptLines } from "@/db/schema";
import { ownQuestionInJoinedClass } from "./own-question";

export interface LectureQuestionEntry {
  classId: string;
  lectureId: string;
  studentId: string;
  requestId: string;
  heardText: string;
  finalText: string;
  answer: string;
  abstainReason: AbstainReason | null;
  contextLineId: string | null;
  citedLineId: string | null;
  parentQuestionId: string | null;
}

export type SaveLectureQuestionResult =
  | { kind: "saved"; id: string; createdAt: string }
  | { kind: "duplicate_request" }
  | { kind: "context_line_missing" }
  | { kind: "cited_line_missing" };

/**
 * Locks the referenced lines so they can't be deleted before the insert commits; a line already gone is reported
 * instead of failing the foreign key. A request id the student already used inserts nothing.
 */
export async function saveLectureQuestion(entry: LectureQuestionEntry): Promise<SaveLectureQuestionResult> {
  return getDb().transaction(async (tx) => {
    const referencedLineIds = [entry.contextLineId, entry.citedLineId].filter((lineId) => lineId !== null);
    const presentLines =
      referencedLineIds.length === 0
        ? []
        : await tx
            .select({ id: transcriptLines.id })
            .from(transcriptLines)
            .where(inArray(transcriptLines.id, referencedLineIds))
            .for("key share");
    const isPresent = (lineId: string | null) => lineId === null || presentLines.some((line) => line.id === lineId);
    if (!isPresent(entry.contextLineId)) return { kind: "context_line_missing" };
    if (!isPresent(entry.citedLineId)) return { kind: "cited_line_missing" };

    const [row] = await tx
      .insert(questions)
      .values({ ...entry, status: "answered" })
      .onConflictDoNothing({ target: [questions.studentId, questions.requestId] })
      .returning({ id: questions.id, createdAt: questions.createdAt });
    return row ? { kind: "saved", id: row.id, createdAt: row.createdAt.toISOString() } : { kind: "duplicate_request" };
  });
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

export async function findMyQuestionByRequest(studentId: string, requestId: string): Promise<MyQuestion | null> {
  const [row] = await selectMyQuestions(studentId, eq(questions.requestId, requestId));
  return row ? toMyQuestion(row) : null;
}

/** A question of the student's that a follow-up asks Echo to explain more simply. */
export interface ParentQuestion {
  id: string;
  text: string;
  /** Echo's answer from a cited line; null when Echo found none. */
  answer: string | null;
  contextLineId: string | null;
  citedLineId: string | null;
}

export async function findParentQuestion(
  questionId: string,
  studentId: string,
  lectureId: string,
): Promise<ParentQuestion | null> {
  const [row] = await getDb()
    .select({
      id: questions.id,
      text: questions.finalText,
      answer: questions.answer,
      contextLineId: questions.contextLineId,
      citedLineId: questions.citedLineId,
    })
    .from(questions)
    .where(and(ownQuestionInJoinedClass(questionId, studentId), eq(questions.lectureId, lectureId)));
  if (!row) return null;
  return { ...row, answer: row.citedLineId === null ? null : row.answer };
}

const contextLines = alias(transcriptLines, "context_line");
const citedLines = alias(transcriptLines, "cited_line");

/**
 * The inner join on lectures leaves out questions asked before questions were tied to a lecture. Questions about a
 * lecture the teacher stopped sharing are hidden until it is shared again, and questions in a class the student left
 * until they rejoin.
 */
function selectMyQuestions(studentId: string, condition: SQL | undefined) {
  return getDb()
    .select({
      id: questions.id,
      lectureId: lectures.id,
      lectureTitle: lectures.topic,
      text: questions.finalText,
      answer: questions.answer,
      abstainReason: questions.abstainReason,
      followUpOf: questions.parentQuestionId,
      status: questions.status,
      doubtId: doubts.id,
      clearedAt: doubts.clearedAt,
      teacherReply: doubts.teacherReply,
      teacherRepliedAt: doubts.teacherRepliedAt,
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
    .innerJoin(memberships, and(eq(memberships.classId, questions.classId), eq(memberships.userId, studentId)))
    .leftJoin(contextLines, eq(contextLines.id, questions.contextLineId))
    .leftJoin(citedLines, eq(citedLines.id, questions.citedLineId))
    .leftJoin(doubts, eq(doubts.questionId, questions.id))
    .where(and(eq(questions.studentId, studentId), eq(lectures.status, "published"), condition))
    .orderBy(desc(questions.createdAt), desc(questions.id));
}

type MyQuestionRow = Awaited<ReturnType<typeof selectMyQuestions>>[number];

function toMyQuestion(row: MyQuestionRow): MyQuestion {
  const citedLine = lineRef(row.citedLineId, row.citedLineStartMs, row.citedLineText);
  return {
    id: row.id,
    lectureId: row.lectureId,
    followUpOf: row.followUpOf,
    text: row.text,
    contextLine: lineRef(row.contextLineId, row.contextLineStartMs, row.contextLineText),
    citedLine,
    answer: row.answer ?? "",
    abstainReason: citedLine === null ? (row.abstainReason ?? "no_match") : null,
    status: row.clearedAt ? "cleared" : row.status,
    sharedWithClass: row.doubtId !== null,
    teacherReply:
      row.teacherReply === null || row.teacherRepliedAt === null
        ? null
        : { text: row.teacherReply, repliedAt: row.teacherRepliedAt.toISOString() },
    createdAt: row.createdAt.toISOString(),
  };
}

function lineRef(id: string | null, startMs: number | null, text: string | null): LineRef | null {
  return id === null || startMs === null || text === null ? null : { id, startMs, text };
}
