import { randomUUID } from "node:crypto";
import { MyQuestionResponse } from "../../src/contracts/student";
import { expect, expectStatus, findDoubtId, readLines, runScenarios, step, type Run } from "./harness";

/** The negative paths: no session, the wrong role, another class's lecture and another lecture's line. */
export async function accessControl(run: Run): Promise<void> {
  const unknownId = randomUUID();
  const signedOut: [string, RequestInit][] = [
    [
      `/api/lectures/${unknownId}/questions`,
      {
        method: "POST",
        body: JSON.stringify({
          heardText: "",
          text: "Why?",
          contextLineId: null,
        }),
      },
    ],
    [`/api/lectures/${unknownId}/progress`, { method: "POST", body: JSON.stringify({ positionMs: 0 }) }],
    [`/api/questions/${unknownId}`, { method: "PATCH", body: JSON.stringify({ outcome: "understood" }) }],
    [`/api/doubts/${unknownId}/vote`, { method: "PUT" }],
    [`/api/doubts/${unknownId}/cleared`, { method: "PUT" }],
    ["/api/me/preferences", { method: "PATCH", body: JSON.stringify({ answerLanguage: "hi" }) }],
    ["/api/classes", { method: "GET" }],
    [`/api/lectures/${unknownId}`, { method: "DELETE" }],
  ];
  for (const [route, init] of signedOut) expectStatus(await run.anonymous.request(route, init), 401);
  step("every route refuses a signed-out request (401)", `${signedOut.length} routes`);

  const teacher = await run.signIn("access teacher", "teacher");
  const member = await run.signIn("access member", "student");
  const outsider = await run.signIn("access outsider", "student");
  const ownClass = await run.createClass(teacher, "Class 9 Biology (access)", "Biology");
  const otherClass = await run.createClass(teacher, "Class 9 History (access)", "History");
  await run.join(member, ownClass.code);
  await run.join(outsider, otherClass.code);
  const lecture = await run.publishFixtureLecture(teacher, ownClass.id, "Cell structure");
  const otherLecture = await run.startLecture(teacher, otherClass.id, "The French Revolution");
  await run.uploadFixture(teacher, otherLecture.id, 0);
  const [line] = await readLines(lecture.id);
  const [otherLine] = await readLines(otherLecture.id);
  expect(
    line !== undefined && otherLine !== undefined,
    "both lectures need transcript lines; is the Deepgram key set?",
  );
  step("set up two classes", "a published lecture in one, a recording lecture in the other, a member and an outsider");

  const questionsRoute = `/api/lectures/${lecture.id}/questions`;
  const { question } = await member.call(MyQuestionResponse, questionsRoute, {
    method: "POST",
    body: JSON.stringify({
      heardText: "",
      text: "What does this mean?",
      contextLineId: line.id,
    }),
  });
  await member.call(MyQuestionResponse, `/api/questions/${question.id}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome: "still_unclear" }),
  });
  const doubtId = await findDoubtId(question.id);

  expectStatus(await member.request(`/api/doubts/${doubtId}/cleared`, { method: "PUT" }), 403);
  expectStatus(await teacher.request(`/api/doubts/${doubtId}/vote`, { method: "PUT" }), 403);
  expectStatus(
    await teacher.request(questionsRoute, {
      method: "POST",
      body: JSON.stringify({
        heardText: "",
        text: "What does this mean?",
        contextLineId: null,
      }),
    }),
    403,
  );
  step("the wrong role is refused (403)", "a student marking cleared, a teacher voting, a teacher asking");

  expectStatus(
    await outsider.request(questionsRoute, {
      method: "POST",
      body: JSON.stringify({
        heardText: "",
        text: "What does this mean?",
        contextLineId: null,
      }),
    }),
    404,
  );
  step("a student outside the class can't ask about its lecture (404)");

  expectStatus(
    await member.request(questionsRoute, {
      method: "POST",
      body: JSON.stringify({
        heardText: "",
        text: "What does this mean?",
        contextLineId: otherLine.id,
      }),
    }),
    404,
  );
  step("a context line from another lecture is refused (404)");
}

if (process.argv[1]?.endsWith("access-control.ts")) void runScenarios([accessControl]);
