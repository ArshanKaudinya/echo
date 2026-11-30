import { HealthResponse } from "../../src/contracts/health";
import { LectureResponse } from "../../src/contracts/lectures";
import {
  ClassDoubtResponse,
  MyQuestionResponse,
  PracticeAttemptResponse,
  type MyQuestionStatus,
} from "../../src/contracts/student";
import { PreferencesResponse } from "../../src/contracts/session";
import {
  PracticePutResponse,
  RetranscribeResponse,
  TeacherClassDoubtResponse,
} from "../../src/contracts/teacher";
import { practiceMessages } from "../../src/i18n/messages/practice";
import {
  askRequest,
  expect,
  expectStatus,
  findDoubtId,
  readLines,
  readPage,
  runScenarios,
  step,
  withDatabase,
  type Member,
  type Run,
} from "./harness";

/**
 * A teacher records, retranscribes, publishes and sets a practice question; one student asks, stays unclear and
 * shares the doubt, a classmate votes, the teacher takes it up; a student tries the practice question.
 */
export async function coreJourney(run: Run): Promise<void> {
  const teacher = await run.signUp("teacher", "teacher");
  const studentA = await run.signUp("student A", "student");
  const studentB = await run.signUp("student B", "student");
  step("teacher and two students signed up");

  const created = await run.createClass(
    teacher,
    "Class 11 Chemistry",
    "Chemistry",
  );
  await run.join(studentA, created.code);
  await run.join(studentB, created.code.toLowerCase());
  step(
    "class created and both students joined",
    `${created.name} · ${created.subject} · code ${created.code}`,
  );

  const health = await run.anonymous.call(HealthResponse, "/api/health");
  const lecture = await run.startLecture(
    teacher,
    created.id,
    "Le Chatelier's Principle",
  );
  for (const position of [0, 1]) {
    const upload = await run.uploadFixture(teacher, lecture.id, position);
    if (health.adapters.speechToText === "configured") {
      expect(
        upload.lines.length > 0,
        `segment ${position} came back with no lines (${upload.transcription})`,
      );
    }
    step(
      `segment ${position} uploaded`,
      `${upload.transcription}, ${upload.lines.length} line(s): "${upload.lines[0]?.text ?? ""}"`,
    );
  }

  const ended = await teacher.call(
    LectureResponse,
    `/api/lectures/${lecture.id}/end`,
    {
      method: "POST",
      body: JSON.stringify({ recordedParts: 2 }),
    },
  );
  expect(
    ended.lecture.status === "draft",
    `ending left the lecture ${ended.lecture.status}`,
  );
  const retranscribeRoute = `/api/lectures/${lecture.id}/retranscribe`;
  const { coverage } = await teacher.call(
    RetranscribeResponse,
    retranscribeRoute,
    { method: "POST" },
  );
  expect(
    coverage.receivedParts === 2,
    `retranscribing counted ${coverage.receivedParts} part(s), expected 2`,
  );
  expect(
    coverage.missingPositions.length === 0,
    `parts ${coverage.missingPositions.join(", ")} are missing`,
  );
  if (health.adapters.speechToText === "configured") {
    expect(
      coverage.captionedParts === 2,
      `only ${coverage.captionedParts} of 2 parts have a transcript`,
    );
  }
  step(
    "teacher retranscribed the draft",
    `coverage: ${coverage.captionedParts}/${coverage.receivedParts} part(s) captioned`,
  );

  const publishStartedAt = performance.now();
  const published = await teacher.call(
    LectureResponse,
    `/api/lectures/${lecture.id}/publish`,
    {
      method: "POST",
      body: JSON.stringify({ acceptGaps: false }),
    },
  );
  const publishMs = Math.round(performance.now() - publishStartedAt);
  expect(
    published.lecture.status === "published",
    `publishing left the lecture ${published.lecture.status}`,
  );
  const lines = await readLines(lecture.id);
  expect(
    lines.length > 1,
    "the student journey needs at least two transcript lines; is the Deepgram key set?",
  );
  step(
    "lecture ended and published",
    `${publishMs} ms · ${published.lecture.segmentCount} segment(s) · ${lines.length} line(s)`,
  );

  expectStatus(
    await teacher.request(retranscribeRoute, { method: "POST" }),
    409,
  );
  step("retranscribing a published lecture is refused (409)");

  expectStatus(
    await studentA.request(`/api/lectures/${lecture.id}/progress`, {
      method: "POST",
      body: JSON.stringify({
        positionMs: lines[1]!.startMs,
        listenedDeltaMs: 0,
      }),
    }),
    204,
  );
  step("student A saved progress", `at ${lines[1]!.startMs} ms`);

  const contextLine = lines[1]!;
  const askedText = "Why does the equilibrium move when the pressure goes up";
  const askInit = askRequest(askedText, contextLine.id);
  const asked = await ask(studentA, lecture.id, askInit, 201);
  expect(
    asked.question.contextLine?.id === contextLine.id,
    "the question lost its context line",
  );
  expect(
    asked.question.status === "answered",
    `a new question reads ${asked.question.status}`,
  );
  expect(
    !asked.question.sharedWithClass,
    "a new question is already shared with the class",
  );
  step(
    "student A asked about a line",
    `line: "${contextLine.text}"\n    answer: "${asked.question.answer}"\n    Server-Timing: ${asked.serverTiming}`,
  );

  const retried = await ask(studentA, lecture.id, askInit, 200);
  expect(
    retried.question.id === asked.question.id,
    "retrying the ask created a second question",
  );
  expect(
    retried.question.answer === asked.question.answer,
    "retrying the ask changed the answer",
  );
  step(
    "student A's retried ask returned the same question (200)",
    `Server-Timing: ${retried.serverTiming}`,
  );

  const studentLecturePath = `/classes/${created.id}/lectures/${lecture.id}`;
  const unclear = await studentA.call(
    MyQuestionResponse,
    `/api/questions/${asked.question.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({ outcome: "still_unclear" }),
    },
  );
  expect(
    unclear.question.status === "unclear",
    `still_unclear left the question ${unclear.question.status}`,
  );
  expect(
    !unclear.question.sharedWithClass,
    "still_unclear shared the question with the class",
  );
  const classmateBeforeSharing = await readPage(studentB, studentLecturePath);
  expect(
    !classmateBeforeSharing.includes(askedText),
    "student B sees student A's private question",
  );
  step(
    "student A marked it still unclear",
    "it stays private: student B's lecture screen doesn't show it",
  );

  expectStatus(
    await studentA.request(`/api/questions/${asked.question.id}`, {
      method: "PATCH",
      body: JSON.stringify({ outcome: "understood" }),
    }),
    409,
  );
  step("a second outcome is refused with 409");

  const sharedText =
    "Why does more pressure push the equilibrium towards fewer moles of gas";
  const shareRoute = `/api/questions/${asked.question.id}/share`;
  const shared = await studentA.call(MyQuestionResponse, shareRoute, {
    method: "POST",
    body: JSON.stringify({ text: sharedText }),
  });
  expect(shared.question.sharedWithClass, "sharing left sharedWithClass false");
  expectStatus(
    await studentA.request(shareRoute, {
      method: "POST",
      body: JSON.stringify({ text: sharedText }),
    }),
    409,
  );
  const classmateAfterSharing = await readPage(studentB, studentLecturePath);
  expect(
    classmateAfterSharing.includes(sharedText),
    "student B doesn't see the doubt student A shared",
  );
  const doubtId = await findDoubtId(asked.question.id);
  step(
    "student A shared it with the class, reworded",
    `student B now sees it; sharing again → 409`,
  );

  const voteRoute = `/api/doubts/${doubtId}/vote`;
  const firstVote = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  const secondVote = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  expect(
    firstVote.doubt.voteCount === 1 && secondVote.doubt.voteCount === 1,
    "voting twice should count once",
  );
  expect(
    secondVote.doubt.votedByMe && !secondVote.doubt.postedByMe,
    "student B's vote view is wrong",
  );
  expect(
    secondVote.doubt.text === sharedText,
    `the doubt reads "${secondVote.doubt.text}"`,
  );
  const unvoted = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "DELETE",
  });
  expect(
    unvoted.doubt.voteCount === 0 && !unvoted.doubt.votedByMe,
    "DELETE should remove the vote",
  );
  const revoted = await studentB.call(ClassDoubtResponse, voteRoute, {
    method: "PUT",
  });
  expect(
    revoted.doubt.voteCount === 1 && revoted.doubt.votedByMe,
    "voting again should count",
  );
  step(
    "student B voted twice, unvoted and voted again",
    `votes: 1 → 1 → 0 → ${revoted.doubt.voteCount}`,
  );

  expectStatus(await studentA.request(voteRoute, { method: "PUT" }), 409);
  step("student A can't vote on their own doubt (409)");

  const clearedRoute = `/api/doubts/${doubtId}/cleared`;
  const cleared = await teacher.call(TeacherClassDoubtResponse, clearedRoute, {
    method: "PUT",
  });
  const clearedAgain = await teacher.call(
    TeacherClassDoubtResponse,
    clearedRoute,
    { method: "PUT" },
  );
  expect(
    cleared.doubt.cleared && clearedAgain.doubt.cleared,
    "the doubt should read cleared",
  );
  expect(
    clearedAgain.doubt.voteCount === 1,
    `the teacher sees ${clearedAgain.doubt.voteCount} vote(s), expected 1`,
  );
  const status = await readMyQuestionStatus(asked.question.id);
  expect(
    status === "cleared",
    `student A's question reads ${status}, expected cleared`,
  );
  step(
    "teacher took the doubt up twice (idempotent)",
    `student A's question now reads: ${status}`,
  );

  await practiceJourney(
    run,
    teacher,
    studentA,
    studentB,
    created.id,
    lecture.id,
  );

  const { preferences } = await studentA.call(
    PreferencesResponse,
    "/api/me/preferences",
    {
      method: "PATCH",
      body: JSON.stringify({ answerLanguage: "hinglish" }),
    },
  );
  expect(
    preferences.answerLanguage === "hinglish",
    `answer language is ${preferences.answerLanguage}`,
  );
  const hinglish = await ask(
    studentA,
    lecture.id,
    askRequest("What happens to equilibrium when pressure increases?", null),
    201,
  );
  step(
    "student A switched answers to Hinglish and asked again",
    `answer: "${hinglish.question.answer}"`,
  );
}

/** The teacher's answer stays hidden until a student tries; teachers see only counts. */
async function practiceJourney(
  run: Run,
  teacher: Member,
  studentA: Member,
  studentB: Member,
  classId: string,
  lectureId: string,
): Promise<void> {
  const studentLecturePath = `/classes/${classId}/lectures/${lectureId}`;
  const practiceRoute = `/api/lectures/${lectureId}/practice`;
  const attemptRoute = `${practiceRoute}/attempt`;
  const practice = {
    question: `A sealed flask of nitrogen dioxide is squeezed to half its volume. Which way does it shift ${run.id}`,
    answer: `Towards dinitrogen tetroxide, the side with fewer moles of gas ${run.id}`,
  };
  const saved = await teacher.call(PracticePutResponse, practiceRoute, {
    method: "PUT",
    body: JSON.stringify({ ...practice, change: "wording" }),
  });
  expect(
    saved.practice.question === practice.question,
    `the practice question reads "${saved.practice.question}"`,
  );
  step("teacher set a practice question");

  const beforeTrying = await readPage(studentA, studentLecturePath);
  expect(
    beforeTrying.includes(practice.question),
    "student A's lecture screen doesn't show the practice question",
  );
  expect(
    !beforeTrying.includes(practice.answer),
    "student A was sent the teacher's answer before trying",
  );
  expectStatus(
    await studentB.request(attemptRoute, {
      method: "POST",
      body: JSON.stringify({
        revision: saved.revision,
        selfAssessment: "got_it",
      }),
    }),
    409,
  );
  step("before trying, the screen has no answer", "rating without a try → 409");

  const tried = await studentA.call(PracticeAttemptResponse, attemptRoute, {
    method: "POST",
    body: JSON.stringify({
      revision: saved.revision,
      response: "It moves to the side with fewer gas molecules",
    }),
  });
  expect(
    tried.practice.answer === practice.answer,
    `after trying, the answer reads "${tried.practice.answer}"`,
  );
  expect(
    tried.practice.myAttempt?.selfAssessment === null,
    "a new try already has a rating",
  );
  const rated = await studentA.call(PracticeAttemptResponse, attemptRoute, {
    method: "POST",
    body: JSON.stringify({
      revision: saved.revision,
      selfAssessment: "got_it",
    }),
  });
  expect(
    rated.practice.myAttempt?.selfAssessment === "got_it",
    "the rating didn't save",
  );
  step("student A tried, saw the teacher's answer and rated it got_it");

  const teacherPage = await readPage(
    teacher,
    `/teach/${classId}/lectures/${lectureId}?view=practice`,
  );
  const summary = practiceMessages.en.summary(1, 1, 0, 0);
  expect(
    teacherPage.includes(summary),
    `the teacher's overview doesn't read "${summary}"`,
  );
  step("teacher's overview counts the try", summary);

  expectStatus(await teacher.request(practiceRoute, { method: "DELETE" }), 204);
  expectStatus(await teacher.request(practiceRoute, { method: "DELETE" }), 204);
  expectStatus(
    await studentA.request(attemptRoute, {
      method: "POST",
      body: JSON.stringify({ revision: saved.revision, response: "Again" }),
    }),
    404,
  );
  step(
    "teacher deleted the practice question twice (204)",
    "a try at it now → 404",
  );
}

async function ask(
  student: Member,
  lectureId: string,
  init: RequestInit,
  expectedStatus: 200 | 201,
): Promise<MyQuestionResponse & { serverTiming: string }> {
  const reply = expectStatus(
    await student.request(`/api/lectures/${lectureId}/questions`, init),
    expectedStatus,
  );
  return {
    ...MyQuestionResponse.parse(reply.body),
    serverTiming: reply.headers.get("server-timing") ?? "(none)",
  };
}

/** The status "My doubts" shows: "cleared" once the question's doubt is taken up, else the stored status. */
async function readMyQuestionStatus(
  questionId: string,
): Promise<MyQuestionStatus> {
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

if (process.argv[1]?.endsWith("core-journey.ts"))
  void runScenarios([coreJourney]);
