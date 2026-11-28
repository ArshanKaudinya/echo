import { JoinClassResponse } from "../../src/contracts/classes";
import { GetLectureResponse } from "../../src/contracts/lectures";
import { AskQuestionResponse, TextbookAnswerResponse } from "../../src/contracts/questions";
import { describeAnswer, expect, runScenarios, step, withDatabase, type Run } from "./harness";

/** Teacher records and publishes; a student joins, asks, follows up and gets a textbook answer. */
export async function coreLoop(run: Run): Promise<void> {
  const teacher = await run.signIn("teacher", "teacher");
  step("teacher signed in", teacher.userId);

  const created = await run.createClass(teacher, "Class 11 Chemistry");
  step("class created", `${created.name} · code ${created.code}`);

  const { lecture, upload } = await run.publishFixtureLecture(teacher, created.id, "Le Chatelier's Principle");
  step("chunk uploaded and transcribed", `${upload.transcription}: "${upload.segment.text}"`);
  step("lecture ended and published", `${lecture.status} · ${lecture.segmentCount} segment(s)`);

  const student = await run.signIn("student", "student");
  const joined = await student.call(JoinClassResponse, "/api/classes/join", {
    method: "POST",
    body: JSON.stringify({ code: created.code.toLowerCase() }),
  });
  step("student joined by code", `You've joined ${joined.class.name}.`);

  const visible = await student.call(GetLectureResponse, `/api/lectures/${lecture.id}`);
  step("student sees the published lecture", `${visible.segments.length} segment(s)`);

  const grounded = await student.call(AskQuestionResponse, `/api/classes/${created.id}/questions`, {
    method: "POST",
    body: JSON.stringify({
      heardText: "",
      finalText: "What happens to equilibrium when pressure increases?",
      parentQuestionId: null,
      followUp: null,
    }),
  });
  step("asked a typed question", describeAnswer(grounded.answer));
  expect(grounded.answer.kind === "from_class", "expected an answer grounded in the class");
  expect(
    grounded.answer.references.every((reference) => reference.segmentId === upload.segment.id),
    "answer cited a segment this run did not create",
  );

  const audio = await student.fetchRaw(grounded.answer.references[0]!.audioUrl, {
    headers: { range: "bytes=0-1023" },
  });
  step("reference audio plays for the student", `${audio.status} ${audio.headers.get("content-range") ?? ""}`);

  const followUp = await student.call(AskQuestionResponse, `/api/classes/${created.id}/questions`, {
    method: "POST",
    body: JSON.stringify({
      heardText: "",
      finalText: "Explain it more simply",
      parentQuestionId: grounded.questionId,
      followUp: "simpler",
    }),
  });
  step("follow-up chip", describeAnswer(followUp.answer));

  const uncovered = await student.call(AskQuestionResponse, `/api/classes/${created.id}/questions`, {
    method: "POST",
    body: JSON.stringify({
      heardText: "",
      finalText: "Photosynthesis kaise hota hai plants mein?",
      parentQuestionId: null,
      followUp: null,
    }),
  });
  step("asked something never taught", describeAnswer(uncovered.answer));

  if (uncovered.answer.kind === "not_covered") {
    const textbook = await student.call(TextbookAnswerResponse, `/api/questions/${uncovered.questionId}/textbook`, {
      method: "POST",
    });
    step("tapped Yes", describeAnswer(textbook.answer));
  }

  const logged = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ n: number }>("select count(*)::int as n from questions where student_id = $1", [
      student.userId,
    ]);
    return rows[0]?.n ?? 0;
  });
  step("questions logged", `${logged} row(s) for this student`);
}

if (process.argv[1]?.endsWith("core-loop.ts")) void runScenarios([coreLoop]);
