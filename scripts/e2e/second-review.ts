import { randomUUID } from "node:crypto";
import { UpdateClassResponse } from "../../src/contracts/classes";
import { MAX_KEY_MOMENTS } from "../../src/contracts/enums";
import {
  EndLectureResponse,
  GetLectureResponse,
  LectureResponse,
} from "../../src/contracts/lectures";
import { KeyMomentResponse } from "../../src/contracts/moments";
import {
  ClassDoubtResponse,
  MyQuestionResponse,
  PracticeAttemptResponse,
  StudentLectureView,
  type MyQuestion,
} from "../../src/contracts/student";
import {
  PracticePutResponse,
  TeacherClassDoubtResponse,
} from "../../src/contracts/teacher";
import { LECTURE_VIEWS } from "../../src/app/teach/[classId]/lectures/[lectureId]/lecture-view";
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

/** A teacher with a published lecture and two students in the class. */
type Classroom = {
  run: Run;
  teacher: Member;
  studentA: Member;
  studentB: Member;
  classId: string;
  code: string;
  lectureId: string;
};

/**
 * The second review's promises: a shared doubt never carries its author's private answer, authors remove and teachers
 * hide doubts, teacher replies, practice revisions, publishing with gaps, class code rotation, key moments and
 * follow-up questions.
 */
export async function secondReview(run: Run): Promise<void> {
  const teacher = await run.signUp("review teacher", "teacher");
  const studentA = await run.signUp("review student A", "student");
  const studentB = await run.signUp("review student B", "student");
  const created = await run.createClass(
    teacher,
    "Class 10 Physics (review)",
    "Physics",
  );
  await run.join(studentA, created.code);
  await run.join(studentB, created.code);
  const lecture = await run.publishFixtureLecture(
    teacher,
    created.id,
    "Refraction",
  );
  step("set up a class with a published lecture", "a teacher and two students");
  const classroom: Classroom = {
    run,
    teacher,
    studentA,
    studentB,
    classId: created.id,
    code: created.code,
    lectureId: lecture.id,
  };

  const { questionId, doubtId } = await privacyPromise(classroom);
  await teacherReply(classroom, questionId, doubtId);
  await removeAndHide(classroom, questionId, doubtId);
  await followUp(classroom, questionId);
  await practiceRevisions(classroom);
  await keyMoments(classroom);
  await publishWithGaps(classroom);
  await classCodeRotation(classroom);
}

/** Student A's stored answer carries a marker; nothing sent to student B or the teacher may contain it. */
async function privacyPromise(
  classroom: Classroom,
): Promise<{ questionId: string; doubtId: string }> {
  const { run, teacher, studentA, studentB, classId, lectureId } = classroom;
  const [line] = await readLines(lectureId);
  expect(line !== undefined, "the lecture has no transcript lines");
  const askedText = `Why does the light bend here ${run.id}`;
  const { question } = await studentA.call(
    MyQuestionResponse,
    `/api/lectures/${lectureId}/questions`,
    askRequest(askedText, line.id),
  );
  const marker = `PRIVATE-MARKER-${randomUUID()}`;
  await withDatabase((pool) =>
    pool.query(
      "update questions set answer = $1 || ' ' || answer where id = $2",
      [marker, question.id],
    ),
  );
  expect(
    (await readPage(studentA, studentLecturePath(classroom))).includes(marker),
    "student A's own lecture screen doesn't show the marked answer",
  );
  await studentA.call(MyQuestionResponse, `/api/questions/${question.id}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome: "still_unclear" }),
  });
  const sharedText = `Why does light bend at the water surface ${run.id}`;
  await studentA.call(
    MyQuestionResponse,
    `/api/questions/${question.id}/share`,
    { method: "POST", body: JSON.stringify({ text: sharedText }) },
  );
  const doubtId = await findDoubtId(question.id);
  step(
    "student A asked, marked the stored answer privately and shared the doubt reworded",
    marker,
  );

  const classmatePage = await readPage(studentB, studentLecturePath(classroom));
  expect(
    classmatePage.includes(sharedText),
    "student B doesn't see the shared doubt",
  );
  expect(
    !classmatePage.includes(askedText),
    "student B was sent student A's original wording",
  );
  const classmateReplies = [
    classmatePage,
    await readPage(studentB, `/classes/${classId}`),
  ];
  for (const method of ["PUT", "DELETE"]) {
    const vote = expectStatus(
      await studentB.request(`/api/doubts/${doubtId}/vote`, { method }),
      200,
    );
    ClassDoubtResponse.parse(vote.body);
    classmateReplies.push(vote.text);
  }
  expect(
    classmateReplies.every((reply) => !reply.includes(marker)),
    "student B was sent student A's private answer",
  );
  step(
    "student B's lecture screen, class page and vote replies carry no private answer",
    `${classmateReplies.length} replies checked`,
  );

  const teacherReplies = [await readPage(teacher, `/teach/${classId}`)];
  for (const view of LECTURE_VIEWS)
    teacherReplies.push(
      await readPage(teacher, `${teacherLecturePath(classroom)}?view=${view}`),
    );
  expect(
    teacherReplies.some((reply) => reply.includes(sharedText)),
    "the teacher doesn't see the shared doubt",
  );
  expect(
    teacherReplies.every((reply) => !reply.includes(marker)),
    "the teacher was sent student A's private answer",
  );
  step(
    "the teacher's class page and every lecture view carry no private answer",
    `views: ${LECTURE_VIEWS.join(", ")}`,
  );
  return { questionId: question.id, doubtId };
}

async function teacherReply(
  classroom: Classroom,
  questionId: string,
  doubtId: string,
): Promise<void> {
  const { run, teacher, studentA, studentB } = classroom;
  const replyRoute = `/api/doubts/${doubtId}/reply`;
  const replyText = `Look at the bending diagram again ${run.id}`;
  const replied = await teacher.call(TeacherClassDoubtResponse, replyRoute, {
    method: "PUT",
    body: JSON.stringify({ text: replyText }),
  });
  expect(
    replied.doubt.teacherReply?.text === replyText,
    `the teacher's doubt reads reply ${JSON.stringify(replied.doubt.teacherReply)}`,
  );
  const authorsQuestion = await readMyQuestion(classroom, studentA, questionId);
  expect(
    authorsQuestion.teacherReply?.text === replyText,
    `student A's question reads reply ${JSON.stringify(authorsQuestion.teacherReply)}`,
  );
  const classmatesDoubt = await readClassDoubt(classroom, studentB, doubtId);
  expect(
    classmatesDoubt?.teacherReply?.text === replyText,
    `student B's class doubt reads reply ${JSON.stringify(classmatesDoubt?.teacherReply)}`,
  );
  step(
    "teacher replied",
    "on student A's own question and on student B's class doubt",
  );

  const removed = await teacher.call(TeacherClassDoubtResponse, replyRoute, {
    method: "DELETE",
  });
  expect(
    removed.doubt.teacherReply === null,
    "DELETE left the teacher's reply",
  );
  expect(
    (await readMyQuestion(classroom, studentA, questionId)).teacherReply ===
      null,
    "student A's question still has the removed reply",
  );
  expect(
    (await readClassDoubt(classroom, studentB, doubtId))?.teacherReply === null,
    "student B's class doubt still has the removed reply",
  );
  step("teacher removed the reply", "gone from both students' lecture screens");
}

async function removeAndHide(
  classroom: Classroom,
  questionId: string,
  doubtId: string,
): Promise<void> {
  const { run, teacher, studentA, studentB } = classroom;
  expectStatus(
    await studentA.request(`/api/doubts/${doubtId}`, { method: "DELETE" }),
    204,
  );
  expect(
    (await readClassDoubt(classroom, studentB, doubtId)) === undefined,
    "student B still sees the doubt student A removed",
  );
  const removed = await readMyQuestion(classroom, studentA, questionId);
  expect(
    !removed.sharedWithClass && removed.status === "unclear",
    `after removing, student A's question reads shared ${removed.sharedWithClass}, ${removed.status}`,
  );
  expectStatus(
    await studentA.request(`/api/doubts/${doubtId}`, { method: "DELETE" }),
    404,
  );
  step(
    "student A removed their doubt from the class (204)",
    "student B no longer sees it; the question is private and unclear again; removing again → 404",
  );

  const reshareText = `Why does a straw look broken in water ${run.id}`;
  const reshared = await studentA.call(
    MyQuestionResponse,
    `/api/questions/${questionId}/share`,
    { method: "POST", body: JSON.stringify({ text: reshareText }) },
  );
  expect(reshared.question.sharedWithClass, "sharing again didn't share it");
  const reshareId = await findDoubtId(questionId);
  expectStatus(
    await studentB.request(`/api/doubts/${reshareId}`, { method: "DELETE" }),
    403,
  );
  expectStatus(
    await teacher.request(`/api/doubts/${reshareId}`, { method: "DELETE" }),
    204,
  );
  const classmatePage = await readPage(studentB, studentLecturePath(classroom));
  expect(
    !classmatePage.includes(reshareText),
    "student B still sees the doubt the teacher hid",
  );
  const hidden = await readMyQuestion(classroom, studentA, questionId);
  expect(
    !hidden.sharedWithClass && hidden.status === "unclear",
    `after hiding, student A's question reads shared ${hidden.sharedWithClass}, ${hidden.status}`,
  );
  step(
    "student A shared again; student B can't remove it (403); the teacher hid it (204)",
    "student B no longer sees it; student A's question is private and unclear",
  );
}

async function followUp(
  classroom: Classroom,
  questionId: string,
): Promise<void> {
  const { studentA, studentB, lectureId } = classroom;
  const questionsRoute = `/api/lectures/${lectureId}/questions`;
  const simpler = "Can you explain that more simply";
  const followed = expectStatus(
    await studentA.request(
      questionsRoute,
      askRequest(simpler, null, questionId),
    ),
    201,
  );
  const { question } = MyQuestionResponse.parse(followed.body);
  expect(
    question.followUpOf === questionId,
    `the follow-up reads followUpOf ${question.followUpOf}`,
  );
  expectStatus(
    await studentB.request(
      questionsRoute,
      askRequest(simpler, null, questionId),
    ),
    404,
  );
  step(
    "student A asked a follow-up of their own question (201)",
    "student B following up student A's question → 404",
  );
}

async function practiceRevisions(classroom: Classroom): Promise<void> {
  const { run, teacher, studentB, lectureId } = classroom;
  const practiceRoute = `/api/lectures/${lectureId}/practice`;
  const attemptRoute = `${practiceRoute}/attempt`;
  const first = {
    question: `A coin sits at the bottom of a glass of water. Does it look deeper or shallower ${run.id}`,
    answer: `Shallower, because light bends away from the normal as it leaves the water ${run.id}`,
  };
  const set = await teacher.call(PracticePutResponse, practiceRoute, {
    method: "PUT",
    body: JSON.stringify({ ...first, change: "wording" }),
  });
  const response = `It looks shallower ${run.id}`;
  await studentB.call(PracticeAttemptResponse, attemptRoute, {
    method: "POST",
    body: JSON.stringify({ revision: set.revision, response }),
  });

  const reworded = {
    ...first,
    question: `A coin lies at the bottom of a glass of water. Does it look deeper or shallower ${run.id}`,
  };
  const rewordedSave = await teacher.call(PracticePutResponse, practiceRoute, {
    method: "PUT",
    body: JSON.stringify({ ...reworded, change: "wording" }),
  });
  expect(
    rewordedSave.revision === set.revision,
    `rewording moved the revision ${set.revision} → ${rewordedSave.revision}`,
  );
  const afterRewording = (await readStudentLectureView(classroom, studentB))
    .practice;
  expect(
    afterRewording?.question === reworded.question &&
      afterRewording.myAttempt?.response === response &&
      afterRewording.answer === first.answer,
    `after rewording, student B's practice reads ${JSON.stringify(afterRewording)}`,
  );
  step(
    "teacher reworded the practice question",
    `revision stays ${set.revision}; student B keeps the try and the answer`,
  );

  const second = {
    question: `Why does a pool look shallower than it is ${run.id}`,
    answer: `Light from the bottom bends at the surface, so it seems to come from higher up ${run.id}`,
  };
  const newSave = await teacher.call(PracticePutResponse, practiceRoute, {
    method: "PUT",
    body: JSON.stringify({ ...second, change: "new_question" }),
  });
  expect(
    newSave.revision === set.revision + 1,
    `a new question moved the revision ${set.revision} → ${newSave.revision}`,
  );
  const classmatePage = await readPage(studentB, studentLecturePath(classroom));
  const afterNewQuestion = parseStudentLectureView(classmatePage).practice;
  expect(
    afterNewQuestion?.question === second.question &&
      afterNewQuestion.myAttempt === null &&
      afterNewQuestion.answer === null,
    `after a new question, student B's practice reads ${JSON.stringify(afterNewQuestion)}`,
  );
  expect(
    !classmatePage.includes(second.answer),
    "student B was sent the new answer before trying",
  );
  step(
    "teacher set a new question",
    `revision ${newSave.revision}; student B sees it without a try or its answer`,
  );

  expectStatus(
    await studentB.request(attemptRoute, {
      method: "POST",
      body: JSON.stringify({ revision: set.revision, response }),
    }),
    409,
  );
  expectStatus(
    await studentB.request(attemptRoute, {
      method: "POST",
      body: JSON.stringify({
        revision: set.revision,
        selfAssessment: "got_it",
      }),
    }),
    409,
  );
  const tried = await studentB.call(PracticeAttemptResponse, attemptRoute, {
    method: "POST",
    body: JSON.stringify({
      revision: newSave.revision,
      response: `The light bends ${run.id}`,
    }),
  });
  expect(
    tried.practice.answer === second.answer,
    `trying the new question revealed "${tried.practice.answer}"`,
  );
  step(
    "a try or rating at the old revision → 409",
    "a try at the new revision reveals the new answer",
  );
}

async function keyMoments(classroom: Classroom): Promise<void> {
  const { run, teacher, studentB, lectureId } = classroom;
  const momentsRoute = `/api/lectures/${lectureId}/moments`;
  const mark = (atMs: number, title: string | null) =>
    teacher.request(momentsRoute, {
      method: "POST",
      body: JSON.stringify({ atMs, title }),
    });
  const untitled = KeyMomentResponse.parse(
    expectStatus(await mark(1_000, null), 201).body,
  ).moment;
  const firstTitle = `Where the light bends ${run.id}`;
  const titled = KeyMomentResponse.parse(
    expectStatus(await mark(2_000, firstTitle), 201).body,
  ).moment;
  const classmatePage = await readPage(studentB, studentLecturePath(classroom));
  const startHere = parseStudentLectureView(classmatePage).keyMoments;
  expect(
    startHere.length === 1 &&
      startHere[0]?.id === titled.id &&
      startHere[0].title === firstTitle,
    `student B's Start here reads ${JSON.stringify(startHere)}`,
  );
  expect(
    !classmatePage.includes(untitled.id),
    "student B was sent the untitled moment",
  );
  step(
    "teacher marked an untitled and a titled moment",
    "student B's Start here shows only the titled one",
  );

  for (let titledCount = 1; titledCount < MAX_KEY_MOMENTS; titledCount++)
    expectStatus(
      await mark(2_000 + titledCount * 1_000, `Moment ${titledCount + 1}`),
      201,
    );
  expectStatus(await mark(9_000, "One too many"), 409);
  expectStatus(
    await teacher.request(`${momentsRoute}/${untitled.id}`, {
      method: "PATCH",
      body: JSON.stringify({ title: "One too many" }),
    }),
    409,
  );
  const full = (await readStudentLectureView(classroom, studentB)).keyMoments;
  expect(
    full.length === MAX_KEY_MOMENTS,
    `student B's Start here has ${full.length} moment(s)`,
  );
  step(
    `a titled moment past ${MAX_KEY_MOMENTS} → 409`,
    "marking a new one or titling the untitled one",
  );
}

async function publishWithGaps(classroom: Classroom): Promise<void> {
  const { run, teacher, classId } = classroom;
  const lecture = await run.startLecture(teacher, classId, "Lenses");
  for (const position of [0, 1])
    await run.uploadFixture(teacher, lecture.id, position);
  const { coverage } = await teacher.call(
    EndLectureResponse,
    `/api/lectures/${lecture.id}/end`,
    { method: "POST", body: JSON.stringify({ recordedParts: 3 }) },
  );
  expect(
    coverage.expectedParts === 3 &&
      coverage.receivedParts === 2 &&
      coverage.missingPositions.join() === "2",
    `coverage reads ${JSON.stringify(coverage)}`,
  );
  const publishRoute = `/api/lectures/${lecture.id}/publish`;
  expectStatus(
    await teacher.request(publishRoute, {
      method: "POST",
      body: JSON.stringify({ acceptGaps: false }),
    }),
    409,
  );
  const published = await teacher.call(LectureResponse, publishRoute, {
    method: "POST",
    body: JSON.stringify({ acceptGaps: true }),
  });
  expect(
    published.lecture.status === "published",
    `accepting the gaps left the lecture ${published.lecture.status}`,
  );
  step(
    "a lecture ended at 3 parts with 2 uploaded",
    "coverage misses position 2; publishing → 409, accepting the gaps → 200",
  );
}

async function classCodeRotation(classroom: Classroom): Promise<void> {
  const { run, teacher, studentB, classId, code, lectureId } = classroom;
  const { class: rotated } = await teacher.call(
    UpdateClassResponse,
    `/api/classes/${classId}/code`,
    { method: "POST" },
  );
  expect(rotated.code !== code, "rotating kept the class code");
  const newcomer = await run.signUp("review newcomer", "student");
  expectStatus(
    await newcomer.request("/api/classes/join", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),
    404,
  );
  const joined = await run.join(newcomer, rotated.code);
  expect(joined.id === classId, "the new code joined another class");
  await studentB.call(GetLectureResponse, `/api/lectures/${lectureId}`);
  step(
    "teacher rotated the class code",
    `${code} → ${rotated.code}: the old code → 404, the new one joins; members keep their access`,
  );
}

function studentLecturePath({ classId, lectureId }: Classroom): string {
  return `/classes/${classId}/lectures/${lectureId}`;
}

function teacherLecturePath({ classId, lectureId }: Classroom): string {
  return `/teach/${classId}/lectures/${lectureId}`;
}

async function readMyQuestion(
  classroom: Classroom,
  student: Member,
  questionId: string,
): Promise<MyQuestion> {
  const view = await readStudentLectureView(classroom, student);
  const question = view.myQuestions.find((mine) => mine.id === questionId);
  expect(
    question !== undefined,
    `question ${questionId} is missing from its author's lecture screen`,
  );
  return question;
}

async function readClassDoubt(
  classroom: Classroom,
  student: Member,
  doubtId: string,
) {
  const view = await readStudentLectureView(classroom, student);
  return view.classDoubts.find((doubt) => doubt.id === doubtId);
}

async function readStudentLectureView(
  classroom: Classroom,
  student: Member,
): Promise<StudentLectureView> {
  return parseStudentLectureView(
    await readPage(student, studentLecturePath(classroom)),
  );
}

const FLIGHT_CHUNK = /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g;
const VIEW_PROP = '"view":{"lecture":';

/** The lecture screen is a client component, so its `view` prop is serialized into the page's React Flight data. */
function parseStudentLectureView(html: string): StudentLectureView {
  const flight = [...html.matchAll(FLIGHT_CHUNK)]
    .map(([, chunk]) => JSON.parse(chunk!) as string)
    .join("");
  const propAt = flight.indexOf(VIEW_PROP);
  expect(propAt >= 0, "the lecture screen's view prop is missing");
  const objectAt = propAt + '"view":'.length;
  return StudentLectureView.parse(
    JSON.parse(flight.slice(objectAt, jsonObjectEnd(flight, objectAt))),
  );
}

/** The index just past the JSON object that opens at `start`. */
function jsonObjectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index++;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "{" || char === "[") depth++;
    else if (char === "}" || char === "]") {
      depth--;
      if (depth === 0) return index + 1;
    }
  }
  throw new Error("the lecture screen's view prop is cut short");
}

if (process.argv[1]?.endsWith("second-review.ts"))
  void runScenarios([secondReview]);
