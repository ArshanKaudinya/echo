import {
  JoinClassResponse,
  ListClassesResponse,
  UpdateClassResponse,
} from "../../src/contracts/classes";
import { HealthResponse } from "../../src/contracts/health";
import {
  GetLectureResponse,
  LectureResponse,
} from "../../src/contracts/lectures";
import { MyQuestionResponse } from "../../src/contracts/student";
import {
  askRequest,
  expect,
  expectStatus,
  runScenarios,
  step,
  type Member,
  type Run,
} from "./harness";

/**
 * A teacher renames a class and a lecture and unshares it; a student joins twice, loses and regains it, then leaves
 * and can no longer rate or share their questions.
 */
export async function manageClass(run: Run): Promise<void> {
  const teacher = await run.signUp("manage teacher", "teacher");
  const student = await run.signUp("manage student", "student");

  const created = await run.createClass(
    teacher,
    "Class 6 Maths (manage)",
    "Maths",
  );
  const { class: renamedClass } = await teacher.call(
    UpdateClassResponse,
    `/api/classes/${created.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: `${run.id} Class 6-B Maths (manage)`,
        subject: null,
      }),
    },
  );
  expect(
    renamedClass.name === `${run.id} Class 6-B Maths (manage)` &&
      renamedClass.subject === null,
    `the class reads ${renamedClass.name} · ${renamedClass.subject}`,
  );
  expect(renamedClass.code === created.code, "renaming changed the class code");
  step(
    "teacher created and renamed a class",
    `${created.name} → ${renamedClass.name}, subject cleared`,
  );

  const recorded = await run.startLecture(teacher, created.id, "Fractions");
  await run.uploadFixture(teacher, recorded.id, 0);
  await teacher.call(LectureResponse, `/api/lectures/${recorded.id}/end`, {
    method: "POST",
    body: JSON.stringify({ recordedParts: 1 }),
  });
  const { lecture: renamedLecture } = await teacher.call(
    LectureResponse,
    `/api/lectures/${recorded.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({ topic: "Adding fractions" }),
    },
  );
  expect(
    renamedLecture.topic === "Adding fractions",
    `the lecture reads ${renamedLecture.topic}`,
  );
  const shared = await teacher.call(
    LectureResponse,
    `/api/lectures/${recorded.id}/publish`,
    { method: "POST", body: JSON.stringify({ acceptGaps: false }) },
  );
  expect(
    shared.lecture.status === "published",
    `sharing left the lecture ${shared.lecture.status}`,
  );
  step(
    "teacher recorded, renamed and shared a lecture",
    `"${recorded.topic}" → "${renamedLecture.topic}"`,
  );

  const firstJoin = await join(student, created.code);
  const secondJoin = await join(student, created.code);
  expect(
    !firstJoin.alreadyMember && secondJoin.alreadyMember,
    "alreadyMember should read false, then true",
  );
  const seen = await student.call(
    GetLectureResponse,
    `/api/lectures/${recorded.id}`,
  );
  expect(
    seen.lecture.topic === "Adding fractions",
    `the student sees "${seen.lecture.topic}"`,
  );
  step(
    "student joined twice and sees the lecture",
    `alreadyMember: ${firstJoin.alreadyMember} → ${secondJoin.alreadyMember}`,
  );

  const health = await run.anonymous.call(HealthResponse, "/api/health");
  const canAsk =
    health.adapters.embeddings === "configured" &&
    health.adapters.languageModel === "configured";
  const questionsRoute = `/api/lectures/${recorded.id}/questions`;
  const asked = canAsk
    ? await student.call(
        MyQuestionResponse,
        questionsRoute,
        askRequest("What is this lecture about?", null),
      )
    : null;
  const unrated = canAsk
    ? await student.call(
        MyQuestionResponse,
        questionsRoute,
        askRequest("Which fraction is bigger?", null),
      )
    : null;
  if (asked && unrated)
    step("student asked two questions", `answer: "${asked.question.answer}"`);

  const unshared = await teacher.call(
    LectureResponse,
    `/api/lectures/${recorded.id}/unpublish`,
    { method: "POST" },
  );
  expect(
    unshared.lecture.status === "draft" &&
      unshared.lecture.publishedAt === null,
    `unsharing left the lecture ${unshared.lecture.status}, published ${unshared.lecture.publishedAt}`,
  );
  expectStatus(
    await teacher.request(`/api/lectures/${recorded.id}/unpublish`, {
      method: "POST",
    }),
    409,
  );
  expectStatus(await student.request(`/api/lectures/${recorded.id}`), 404);
  expectStatus(
    await student.request(
      questionsRoute,
      askRequest("What is this lecture about?", null),
    ),
    404,
  );
  step(
    "teacher unshared the lecture",
    "unsharing again → 409; student lecture GET and ask → 404",
  );

  await teacher.call(LectureResponse, `/api/lectures/${recorded.id}/publish`, {
    method: "POST",
    body: JSON.stringify({ acceptGaps: false }),
  });
  await student.call(GetLectureResponse, `/api/lectures/${recorded.id}`);
  if (asked) {
    const rated = await student.call(
      MyQuestionResponse,
      `/api/questions/${asked.question.id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ outcome: "understood" }),
      },
    );
    expect(
      rated.question.status === "resolved",
      `the earlier question reads ${rated.question.status}`,
    );
  }
  step(
    "teacher shared the lecture again",
    asked
      ? "the student's earlier question is back and can be rated"
      : "no question asked: model keys not set",
  );

  expectStatus(
    await student.request(`/api/classes/${created.id}/membership`, {
      method: "DELETE",
    }),
    204,
  );
  const { classes } = await student.call(ListClassesResponse, "/api/classes");
  expect(
    !classes.some((listed) => listed.id === created.id),
    "the class still lists after leaving",
  );
  expectStatus(await student.request(`/api/lectures/${recorded.id}`), 404);
  expectStatus(
    await student.request(`/api/classes/${created.id}/membership`, {
      method: "DELETE",
    }),
    404,
  );
  step(
    "student left the class",
    "it no longer lists, its lecture → 404, leaving again → 404",
  );

  if (unrated) {
    const questionRoute = `/api/questions/${unrated.question.id}`;
    expectStatus(
      await student.request(questionRoute, {
        method: "PATCH",
        body: JSON.stringify({ outcome: "still_unclear" }),
      }),
      404,
    );
    expectStatus(
      await student.request(`${questionRoute}/share`, {
        method: "POST",
        body: JSON.stringify({ text: "Which fraction is bigger?" }),
      }),
      404,
    );
  }
  step(
    "a former member can't rate or share their unrated question (404)",
    unrated ? "" : "skipped: model keys not set",
  );
}

async function join(student: Member, code: string): Promise<JoinClassResponse> {
  return student.call(JoinClassResponse, "/api/classes/join", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

if (process.argv[1]?.endsWith("manage-class.ts"))
  void runScenarios([manageClass]);
