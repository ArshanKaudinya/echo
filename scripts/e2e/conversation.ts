import { JoinClassResponse } from "../../src/contracts/classes";
import {
  AskQuestionResponse,
  TextbookAnswerResponse,
  type AskQuestionRequest,
  type AskQuestionResponse as AskResponse,
} from "../../src/contracts/questions";
import { arrangeReferences } from "../../src/app/classes/[classId]/ask/builds-on";
import { HttpError, describeAnswer, expect, step, withDatabase, type Client, type Run } from "./harness";

const BACKDATE_DAYS = 30;

/**
 * A student asks, follows up and gets a textbook answer, across two published lectures: one backdated, so an answer
 * citing both reads "This builds on …". Checks the question log keeps the root's embedding for follow-ups to reuse.
 */
export async function conversation(run: Run): Promise<void> {
  const teacher = await run.signIn("conversation teacher", "teacher");
  const created = await run.createClass(teacher, "Class 11 Chemistry (conversation)");
  const earlier = await run.publishFixtureLecture(teacher, created.id, "Equilibrium basics");
  const today = await run.publishFixtureLecture(teacher, created.id, "Le Chatelier's Principle");
  await withDatabase((pool) =>
    pool.query(`update lectures set started_at = started_at - make_interval(days => $2) where id = $1`, [
      earlier.lecture.id,
      BACKDATE_DAYS,
    ]),
  );
  step("two lectures published", `"${earlier.lecture.topic}" backdated ${BACKDATE_DAYS} days, "${today.lecture.topic}" today`);

  const student = await run.signIn("conversation student", "student");
  await student.call(JoinClassResponse, "/api/classes/join", {
    method: "POST",
    body: JSON.stringify({ code: created.code }),
  });
  step("student joined");

  const grounded = await ask(student, created.id, {
    heardText: "",
    finalText: "What happens to equilibrium when pressure increases?",
    parentQuestionId: null,
    followUp: null,
  });
  step("asked a typed question", `${describeAnswer(grounded.body.answer)}\n    Server-Timing: ${grounded.serverTiming}`);
  expect(grounded.body.answer.kind === "from_class", "expected an answer grounded in the class");
  const ownSegments = new Set([earlier.upload.segment.id, today.upload.segment.id]);
  expect(
    grounded.body.answer.references.every((reference) => ownSegments.has(reference.segmentId)),
    "answer cited a segment this run did not create",
  );
  const { buildsOnLine } = arrangeReferences(grounded.body.answer.references);
  step("builds on", buildsOnLine ?? `not shown (${grounded.body.answer.references.length} reference(s) cited)`);

  const followUp = await ask(student, created.id, {
    heardText: "",
    finalText: "Give me an example",
    parentQuestionId: grounded.body.questionId,
    followUp: "example",
  });
  step("follow-up chip", `${describeAnswer(followUp.body.answer)}\n    Server-Timing: ${followUp.serverTiming}`);
  expect(!followUp.serverTiming.includes("embed;"), "a follow-up should reuse the root question's embedding");

  const logged = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ id: string; has_embedding: boolean; follow_up_kind: string | null }>(
      `select id, embedding is not null as has_embedding, follow_up_kind from questions where id = any($1::uuid[])`,
      [[grounded.body.questionId, followUp.body.questionId]],
    );
    return new Map(rows.map((row) => [row.id, row]));
  });
  expect(logged.get(grounded.body.questionId)?.has_embedding === true, "the root question's embedding was not logged");
  expect(
    logged.get(followUp.body.questionId)?.has_embedding === false &&
      logged.get(followUp.body.questionId)?.follow_up_kind === "example",
    "the follow-up should log its kind and no embedding of its own",
  );
  step("question log", "root keeps its embedding; follow-up logs follow_up_kind=example and reuses it");

  const uncovered = await ask(student, created.id, {
    heardText: "",
    finalText: "Photosynthesis kaise hota hai plants mein?",
    parentQuestionId: null,
    followUp: null,
  });
  step("asked something never taught", describeAnswer(uncovered.body.answer));
  expect(uncovered.body.answer.kind === "not_covered", "expected photosynthesis to be not covered");

  const textbook = await student.call(TextbookAnswerResponse, `/api/questions/${uncovered.body.questionId}/textbook`, {
    method: "POST",
  });
  step("tapped Yes for the textbook", describeAnswer(textbook.answer));
}

async function ask(
  student: Client,
  classId: string,
  request: AskQuestionRequest,
): Promise<{ body: AskResponse; serverTiming: string }> {
  const route = `/api/classes/${classId}/questions`;
  const response = await student.fetchRaw(route, { method: "POST", body: JSON.stringify(request) });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new HttpError(`POST ${route}`, response.status, body);
  return { body: AskQuestionResponse.parse(body), serverTiming: response.headers.get("server-timing") ?? "(none)" };
}
