import { HealthResponse } from "../../src/contracts/health";
import { LectureResponse } from "../../src/contracts/lectures";
import { ClassDoubtResponse, MyQuestionResponse, type MyQuestionStatus } from "../../src/contracts/student";
import { PreferencesResponse } from "../../src/contracts/session";
import { TeacherClassDoubtResponse } from "../../src/contracts/teacher";
import {
  expect,
  expectStatus,
  findDoubtId,
  readLines,
  runScenarios,
  step,
  withDatabase,
  type Member,
  type Run,
} from "./harness";

/** A teacher records and publishes; one student asks and stays unclear, a classmate votes, the teacher takes it up. */
export async function coreJourney(run: Run): Promise<void> {
  const teacher = await run.signIn("teacher", "teacher");
  const studentA = await run.signIn("student A", "student");
  const studentB = await run.signIn("student B", "student");
  step("teacher and two students signed in");

  const created = await run.createClass(teacher, "Class 11 Chemistry", "Chemistry");
  await run.join(studentA, created.code);
  await run.join(studentB, created.code.toLowerCase());
  step("class created and both students joined", `${created.name} · ${created.subject} · code ${created.code}`);

  const health = await run.anonymous.call(HealthResponse, "/api/health");
  const lecture = await run.startLecture(teacher, created.id, "Le Chatelier's Principle");
  for (const position of [0, 1]) {
    const upload = await run.uploadFixture(teacher, lecture.id, position);
    if (health.adapters.speechToText === "configured") {
      expect(upload.lines.length > 0, `segment ${position} came back with no lines (${upload.transcription})`);
    }
    step(
      `segment ${position} uploaded`,
      `${upload.transcription}, ${upload.lines.length} line(s): "${upload.lines[0]?.text ?? ""}"`,
    );
  }

  const ended = await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/end`, { method: "POST" });
  expect(ended.lecture.status === "draft", `ending left the lecture ${ended.lecture.status}`);
  const publishStartedAt = performance.now();
  const published = await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/publish`, { method: "POST" });
  const publishMs = Math.round(performance.now() - publishStartedAt);
  expect(published.lecture.status === "published", `publishing left the lecture ${published.lecture.status}`);
  const lines = await readLines(lecture.id);
  expect(lines.length > 1, "the student journey needs at least two transcript lines; is the Deepgram key set?");
  step(
    "lecture ended and published",
    `${publishMs} ms · ${published.lecture.segmentCount} segment(s) · ${lines.length} line(s)`,
  );

  expectStatus(
    await studentA.request(`/api/lectures/${lecture.id}/progress`, {
      method: "POST",
      body: JSON.stringify({ positionMs: lines[1]!.startMs }),
    }),
    204,
  );
  step("student A saved progress", `at ${lines[1]!.startMs} ms`);

  const contextLine = lines[1]!;
  const asked = await ask(studentA, lecture.id, "Why does this happen?", contextLine.id);
  expect(asked.question.contextLine?.id === contextLine.id, "the question lost its context line");
  expect(asked.question.status === "answered", `a new question reads ${asked.question.status}`);
  step(
    "student A asked about a line",
    `line: "${contextLine.text}"\n    answer: "${asked.question.answer}"\n    Server-Timing: ${asked.serverTiming}`,
  );

  const unclear = await studentA.call(MyQuestionResponse, `/api/questions/${asked.question.id}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome: "still_unclear" }),
  });
  expect(unclear.question.status === "unclear", `still_unclear left the question ${unclear.question.status}`);
  const doubtId = await findDoubtId(asked.question.id);
  step("student A marked it still unclear", `class doubt ${doubtId} created`);

  expectStatus(
    await studentA.request(`/api/questions/${asked.question.id}`, {
      method: "PATCH",
      body: JSON.stringify({ outcome: "understood" }),
    }),
    409,
  );
  step("a second outcome is refused with 409");

  const voteRoute = `/api/doubts/${doubtId}/vote`;
  const firstVote = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  const secondVote = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  expect(firstVote.doubt.voteCount === 1 && secondVote.doubt.voteCount === 1, "voting twice should count once");
  expect(secondVote.doubt.votedByMe && !secondVote.doubt.postedByMe, "student B's vote view is wrong");
  const unvoted = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "DELETE",
  });
  expect(unvoted.doubt.voteCount === 0 && !unvoted.doubt.votedByMe, "DELETE should remove the vote");
  const revoted = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  expect(revoted.doubt.voteCount === 1 && revoted.doubt.votedByMe, "voting again should count");
  step("student B voted twice, unvoted and voted again", `votes: 1 → 1 → 0 → ${revoted.doubt.voteCount}`);

  expectStatus(await studentA.request(voteRoute, { method: "PUT" }), 409);
  step("student A can't vote on their own doubt (409)");

  const clearedRoute = `/api/doubts/${doubtId}/cleared`;
  const cleared = await teacher.call(TeacherClassDoubtResponse, clearedRoute, {
    method: "PUT",
  });
  const clearedAgain = await teacher.call(TeacherClassDoubtResponse, clearedRoute, { method: "PUT" });
  expect(cleared.doubt.cleared && clearedAgain.doubt.cleared, "the doubt should read cleared");
  expect(clearedAgain.doubt.voteCount === 1, `the teacher sees ${clearedAgain.doubt.voteCount} vote(s), expected 1`);
  const status = await readMyQuestionStatus(asked.question.id);
  expect(status === "cleared", `student A's question reads ${status}, expected cleared`);
  step("teacher took the doubt up twice (idempotent)", `student A's question now reads: ${status}`);

  const { preferences } = await studentA.call(PreferencesResponse, "/api/me/preferences", {
    method: "PATCH",
    body: JSON.stringify({ answerLanguage: "hinglish" }),
  });
  expect(preferences.answerLanguage === "hinglish", `answer language is ${preferences.answerLanguage}`);
  const hinglish = await ask(studentA, lecture.id, "What happens to equilibrium when pressure increases?", null);
  step("student A switched answers to Hinglish and asked again", `answer: "${hinglish.question.answer}"`);
}

async function ask(
  student: Member,
  lectureId: string,
  text: string,
  contextLineId: string | null,
): Promise<MyQuestionResponse & { serverTiming: string }> {
  const reply = expectStatus(
    await student.request(`/api/lectures/${lectureId}/questions`, {
      method: "POST",
      body: JSON.stringify({ heardText: "", text, contextLineId }),
    }),
    201,
  );
  return {
    ...MyQuestionResponse.parse(reply.body),
    serverTiming: reply.headers.get("server-timing") ?? "(none)",
  };
}

/** The status "My doubts" shows: "cleared" once the question's doubt is taken up, else the stored status. */
async function readMyQuestionStatus(questionId: string): Promise<MyQuestionStatus> {
  return withDatabase(async (pool) => {
    const { rows } = await pool.query<{ status: MyQuestionStatus }>(
      `select case when d.cleared_at is not null then 'cleared' else q.status::text end as status
       from questions q left join doubts d on d.question_id = q.id where q.id = $1`,
      [questionId],
    );
    const row = rows[0];
    expect(row !== undefined, `question ${questionId} is missing`);
    return row.status;
  });
}

if (process.argv[1]?.endsWith("core-journey.ts")) void runScenarios([coreJourney]);
