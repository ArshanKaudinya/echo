import { randomUUID } from "node:crypto";
import { MyQuestionResponse } from "../../src/contracts/student";
import { PracticePutResponse } from "../../src/contracts/teacher";
import {
  askRequest,
  expect,
  expectStatus,
  findDoubtId,
  readLines,
  runScenarios,
  step,
  type Run,
} from "./harness";

const PRACTICE_BODY = JSON.stringify({
  question: "Name one cell organelle.",
  answer: "The nucleus.",
  change: "wording",
});

/** The negative paths: no session, the wrong role, another class's lecture and question, and another lecture's line. */
export async function accessControl(run: Run): Promise<void> {
  const unknownId = randomUUID();
  const signedOut: [string, RequestInit][] = [
    [`/api/lectures/${unknownId}/questions`, askRequest("Why?", null)],
    [
      `/api/lectures/${unknownId}/progress`,
      {
        method: "POST",
        body: JSON.stringify({ positionMs: 0, listenedDeltaMs: 0 }),
      },
    ],
    [
      `/api/questions/${unknownId}`,
      { method: "PATCH", body: JSON.stringify({ outcome: "understood" }) },
    ],
    [
      `/api/questions/${unknownId}/share`,
      { method: "POST", body: JSON.stringify({ text: "Why?" }) },
    ],
    [`/api/doubts/${unknownId}/vote`, { method: "PUT" }],
    [`/api/doubts/${unknownId}/cleared`, { method: "PUT" }],
    [
      `/api/lectures/${unknownId}/practice`,
      { method: "PUT", body: PRACTICE_BODY },
    ],
    [
      `/api/lectures/${unknownId}/practice/attempt`,
      {
        method: "POST",
        body: JSON.stringify({ revision: 1, response: "Yes" }),
      },
    ],
    [`/api/lectures/${unknownId}/retranscribe`, { method: "POST" }],
    [
      "/api/me/preferences",
      { method: "PATCH", body: JSON.stringify({ answerLanguage: "hi" }) },
    ],
    ["/api/classes", { method: "GET" }],
    [`/api/lectures/${unknownId}`, { method: "DELETE" }],
  ];
  for (const [route, init] of signedOut)
    expectStatus(await run.anonymous.request(route, init), 401);
  step(
    "every route refuses a signed-out request (401)",
    `${signedOut.length} routes`,
  );

  const teacher = await run.signUp("access teacher", "teacher");
  const member = await run.signUp("access member", "student");
  const outsider = await run.signUp("access outsider", "student");
  const ownClass = await run.createClass(
    teacher,
    "Class 9 Biology (access)",
    "Biology",
  );
  const otherClass = await run.createClass(
    teacher,
    "Class 9 History (access)",
    "History",
  );
  await run.join(member, ownClass.code);
  await run.join(outsider, otherClass.code);
  const lecture = await run.publishFixtureLecture(
    teacher,
    ownClass.id,
    "Cell structure",
  );
  const otherLecture = await run.startLecture(
    teacher,
    otherClass.id,
    "The French Revolution",
  );
  await run.uploadFixture(teacher, otherLecture.id, 0);
  const [line] = await readLines(lecture.id);
  const [otherLine] = await readLines(otherLecture.id);
  expect(
    line !== undefined && otherLine !== undefined,
    "both lectures need transcript lines; is the Deepgram key set?",
  );
  step(
    "set up two classes",
    "a published lecture in one, a recording lecture in the other, a member and an outsider",
  );

  const questionsRoute = `/api/lectures/${lecture.id}/questions`;
  const { question } = await member.call(
    MyQuestionResponse,
    questionsRoute,
    askRequest("What does this mean?", line.id),
  );
  await member.call(MyQuestionResponse, `/api/questions/${question.id}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome: "still_unclear" }),
  });
  const shareRoute = `/api/questions/${question.id}/share`;
  const shareInit = {
    method: "POST",
    body: JSON.stringify({ text: "What does this line mean?" }),
  };
  expectStatus(await outsider.request(shareRoute, shareInit), 404);
  step("a student can't share another student's question (404)");
  await member.call(MyQuestionResponse, shareRoute, shareInit);
  const doubtId = await findDoubtId(question.id);

  expectStatus(
    await member.request(`/api/doubts/${doubtId}/cleared`, { method: "PUT" }),
    403,
  );
  expectStatus(
    await teacher.request(`/api/doubts/${doubtId}/vote`, { method: "PUT" }),
    403,
  );
  expectStatus(
    await teacher.request(
      questionsRoute,
      askRequest("What does this mean?", null),
    ),
    403,
  );
  expectStatus(await teacher.request(shareRoute, shareInit), 403);
  expectStatus(
    await member.request(`/api/lectures/${lecture.id}/practice`, {
      method: "PUT",
      body: PRACTICE_BODY,
    }),
    403,
  );
  expectStatus(
    await member.request(`/api/lectures/${otherLecture.id}/retranscribe`, {
      method: "POST",
    }),
    403,
  );
  step(
    "the wrong role is refused (403)",
    "a student marking cleared, setting practice or retranscribing; a teacher voting, asking or sharing",
  );

  expectStatus(
    await outsider.request(
      questionsRoute,
      askRequest("What does this mean?", null),
    ),
    404,
  );
  await teacher.call(
    PracticePutResponse,
    `/api/lectures/${lecture.id}/practice`,
    { method: "PUT", body: PRACTICE_BODY },
  );
  expectStatus(
    await outsider.request(`/api/lectures/${lecture.id}/practice/attempt`, {
      method: "POST",
      body: JSON.stringify({ revision: 1, response: "The nucleus" }),
    }),
    404,
  );
  step(
    "a student outside the class can't ask about its lecture or try its practice (404)",
  );

  expectStatus(
    await member.request(
      questionsRoute,
      askRequest("What does this mean?", otherLine.id),
    ),
    404,
  );
  step("a context line from another lecture is refused (404)");
}

if (process.argv[1]?.endsWith("access-control.ts"))
  void runScenarios([accessControl]);
