import { randomUUID } from "node:crypto";
import pg from "pg";
import type { z } from "zod";
import { ApiError } from "../../src/contracts/common";
import { CreateClassResponse, JoinClassResponse, ListClassesResponse } from "../../src/contracts/classes";
import type { Role } from "../../src/contracts/enums";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import { TranscriptLine } from "../../src/contracts/lines";
import { UploadSegmentResponse } from "../../src/contracts/segments";
import { SessionUser, SignInResponse } from "../../src/contracts/session";
import { ClassDoubtResponse, MyQuestionResponse, PracticeAttemptResponse } from "../../src/contracts/student";
import { PracticePutResponse } from "../../src/contracts/teacher";
import { fixtureAudio, HttpError, step } from "../e2e/harness";
import { readSessionCookies, writeSessionCookies } from "./sessions";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
const FIXTURE_DURATION_MS = 15_900;
const SEGMENT_COUNT = 4;
const TEACHER_NAME = "Ms. Verma";
const CLASS_NAME = "Class 7-B";
const LECTURE_TOPIC = "Nutrition in Plants";

type SignedIn = {
  userId: string;
  cookie: string;
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
};

type Scene = { teacher: SignedIn; aarav: SignedIn; priya: SignedIn; classId: string; lectureId: string };

function localBaseUrl(): string {
  const baseUrl = process.env.E2E_BASE_URL ?? "http://localhost:3100";
  const { hostname } = new URL(baseUrl);
  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Refusing to populate ${baseUrl}: E2E_BASE_URL must point at localhost or 127.0.0.1.`);
  }
  return baseUrl;
}

async function expectOk(response: Response, label: string): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new HttpError(label, response.status, body);
  return body;
}

function withCookie(baseUrl: string, userId: string, cookie: string): SignedIn {
  return {
    userId,
    cookie,
    async call(schema, route, init = {}) {
      const headers = new Headers(init.headers);
      headers.set("cookie", cookie);
      if (typeof init.body === "string") headers.set("content-type", "application/json");
      const label = `${init.method ?? "GET"} ${route}`;
      return schema.parse(await expectOk(await fetch(`${baseUrl}${route}`, { ...init, headers }), label));
    },
  };
}

async function signIn(baseUrl: string, name: string, role: Role): Promise<SignedIn> {
  const response = await fetch(`${baseUrl}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, role }),
  });
  const { user } = SignInResponse.parse(await expectOk(response, "POST /api/session"));
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
  return withCookie(baseUrl, user.userId, cookie);
}

/** The session token is `<base64url JSON payload>.<signature>`; the server still verifies every request. */
function sessionUserOf(cookie: string): SessionUser {
  const token = cookie.slice(cookie.indexOf("=") + 1);
  const payload = token.slice(0, token.indexOf("."));
  return SessionUser.parse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
}

function isKeyNotSet(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  const parsed = ApiError.safeParse(error.body);
  return parsed.success && parsed.data.error.code === "key_not_set";
}

async function uploadFixtureSegments(teacher: SignedIn, lectureId: string): Promise<void> {
  for (let position = 0; position < SEGMENT_COUNT; position++) {
    const form = new FormData();
    form.set("audio", await fixtureAudio(), `segment-${position}.m4a`);
    form.set("position", String(position));
    form.set("startMs", String(position * FIXTURE_DURATION_MS));
    form.set("endMs", String((position + 1) * FIXTURE_DURATION_MS));
    const upload = await teacher.call(UploadSegmentResponse, `/api/lectures/${lectureId}/segments`, {
      method: "POST",
      body: form,
    });
    if (upload.transcription === "key_not_set") {
      throw new Error("Transcription returned key_not_set: start the server with DEEPGRAM_API_KEY set (see .env).");
    }
    step(`segment ${position} uploaded`, `${upload.transcription}: "${upload.segment.text}"`);
  }
}

async function publishLecture(teacher: SignedIn, lectureId: string): Promise<Lecture> {
  await teacher.call(LectureResponse, `/api/lectures/${lectureId}/end`, { method: "POST" });
  try {
    const { lecture } = await teacher.call(LectureResponse, `/api/lectures/${lectureId}/publish`, { method: "POST" });
    return lecture;
  } catch (error) {
    if (isKeyNotSet(error)) {
      throw new Error("Publishing returned key_not_set: start the server with the Gemini key set (see .env).");
    }
    throw error;
  }
}

/** Read straight from the local database: students have no lines API, the lecture screen is server-rendered. */
async function queryLocal<T>(text: string, values: unknown[]): Promise<T[]> {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as T[];
  } finally {
    await client.end();
  }
}

async function exists(text: string, values: unknown[]): Promise<boolean> {
  const [row] = await queryLocal<{ found: boolean }>(`select exists (${text}) as found`, values);
  return row?.found === true;
}

async function lectureLines(lectureId: string): Promise<TranscriptLine[]> {
  const rows = await queryLocal(
    `select id, start_ms as "startMs", end_ms as "endMs", text from transcript_lines where lecture_id = $1 order by start_ms, id`,
    [lectureId],
  );
  return TranscriptLine.array().parse(rows);
}

async function doubtIdOf(questionId: string): Promise<string> {
  const [row] = await queryLocal<{ id: string }>("select id from doubts where question_id = $1", [questionId]);
  if (!row) throw new Error(`No doubt for question ${questionId}`);
  return row.id;
}

async function ask(
  student: SignedIn,
  lectureId: string,
  line: TranscriptLine | undefined,
  text: string,
): Promise<MyQuestionResponse["question"]> {
  const { question } = await student.call(MyQuestionResponse, `/api/lectures/${lectureId}/questions`, {
    method: "POST",
    body: JSON.stringify({ requestId: randomUUID(), heardText: "", text, contextLineId: line?.id ?? null }),
  });
  return question;
}

async function rate(student: SignedIn, questionId: string, outcome: "understood" | "still_unclear"): Promise<void> {
  await student.call(MyQuestionResponse, `/api/questions/${questionId}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome }),
  });
}

async function share(student: SignedIn, questionId: string, text: string): Promise<void> {
  await student.call(MyQuestionResponse, `/api/questions/${questionId}/share`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

/** Lines and doubt ids are read from the database directly, so it must be the local one the server uses. */
function requireLocalDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !LOCAL_HOSTS.includes(new URL(databaseUrl).hostname)) {
    throw new Error("Refusing to populate: DATABASE_URL must be the server's local database (localhost).");
  }
}

async function seedScene(baseUrl: string): Promise<Scene> {
  const teacher = await signIn(baseUrl, TEACHER_NAME, "teacher");
  const aarav = await signIn(baseUrl, "Aarav Sharma", "student");
  const priya = await signIn(baseUrl, "Priya", "student");
  step("signed in", `${TEACHER_NAME} (teacher), Aarav Sharma and Priya (students)`);

  const { class: created } = await teacher.call(CreateClassResponse, "/api/classes", {
    method: "POST",
    body: JSON.stringify({ name: CLASS_NAME, subject: "Science" }),
  });
  for (const student of [aarav, priya]) {
    await student.call(JoinClassResponse, "/api/classes/join", {
      method: "POST",
      body: JSON.stringify({ code: created.code }),
    });
  }
  step("class created and joined", `${created.name} · ${created.subject} · code ${created.code}`);

  const { lecture: started } = await teacher.call(LectureResponse, `/api/classes/${created.id}/lectures`, {
    method: "POST",
    body: JSON.stringify({ topic: LECTURE_TOPIC }),
  });
  await uploadFixtureSegments(teacher, started.id);
  const published = await publishLecture(teacher, started.id);
  step("lecture published", `${published.topic} · ${published.segmentCount} segment(s) · ${published.id}`);

  const sessionsFile = await writeSessionCookies({ teacher: teacher.cookie, student: aarav.cookie, student2: priya.cookie });
  step("sessions saved", sessionsFile);
  return { teacher, aarav, priya, classId: created.id, lectureId: published.id };
}

/** Resumes the populated class through its saved sessions, so a second run adds to it instead of duplicating it. */
async function resumeScene(baseUrl: string): Promise<Scene | null> {
  const populated = await exists(
    `select 1 from classes c join users u on u.id = c.teacher_id where c.name = $1 and u.name = $2`,
    [CLASS_NAME, TEACHER_NAME],
  );
  if (!populated) return null;

  const refusal = `${CLASS_NAME} is already populated, but scripts/visual/.sessions.json doesn't hold its users' sessions. Copy it from the checkout that populated it, or drop and recreate echo_visual.`;
  const cookies = await readSessionCookies().catch(() => {
    throw new Error(refusal);
  });
  const resume = (cookie: string) => withCookie(baseUrl, sessionUserOf(cookie).userId, cookie);
  const teacher = resume(cookies.teacher);
  const aarav = resume(cookies.student);
  const priya = resume(cookies.student2);
  const [found] = await queryLocal<{ classId: string; lectureId: string }>(
    `select c.id as "classId", l.id as "lectureId" from classes c
     join lectures l on l.class_id = c.id and l.topic = $3 and l.status = 'published'
     where c.name = $1 and c.teacher_id = $2
       and exists (select 1 from memberships m where m.class_id = c.id and m.user_id = $4)
       and exists (select 1 from memberships m where m.class_id = c.id and m.user_id = $5)`,
    [CLASS_NAME, teacher.userId, LECTURE_TOPIC, aarav.userId, priya.userId],
  );
  if (!found) throw new Error(refusal);
  for (const signedIn of [teacher, aarav, priya]) await signedIn.call(ListClassesResponse, "/api/classes");
  step("resumed the populated class", `${CLASS_NAME} · ${LECTURE_TOPIC} · ${found.lectureId}`);
  return { teacher, aarav, priya, ...found };
}

async function ensure(label: string, present: () => Promise<boolean>, add: () => Promise<string>): Promise<void> {
  if (await present()) {
    step(`${label}: already there`);
    return;
  }
  step(`${label}: added`, await add());
}

/** Every answer and doubt state the lecture and doubts screens show, each added only when it is missing. */
async function addLearningStates({ teacher, aarav, priya, lectureId }: Scene): Promise<void> {
  const lines = await lectureLines(lectureId);

  const asked = (text: string) =>
    exists("select 1 from questions where lecture_id = $1 and final_text = $2", [lectureId, text]);

  const aaravText = "Why does pressure push it towards fewer moles?";
  const priyaText = "What is the Haber process making?";
  await ensure(
    "shared doubts with a vote each",
    () => exists("select 1 from doubts where lecture_id = $1 and text = $2", [lectureId, aaravText]),
    async () => {
      const aaravQuestion = await ask(aarav, lectureId, lines[1], aaravText);
      await rate(aarav, aaravQuestion.id, "still_unclear");
      await share(aarav, aaravQuestion.id, aaravText);
      const priyaQuestion = await ask(priya, lectureId, lines[3], priyaText);
      await share(priya, priyaQuestion.id, priyaText);
      await priya.call(ClassDoubtResponse, `/api/doubts/${await doubtIdOf(aaravQuestion.id)}/vote`, { method: "PUT" });
      await aarav.call(ClassDoubtResponse, `/api/doubts/${await doubtIdOf(priyaQuestion.id)}/vote`, { method: "PUT" });
      return `"${aaravText}" and "${priyaText}"`;
    },
  );

  const understoodText = "Explain this simply";
  await ensure(
    "an understood answer",
    () => asked(understoodText),
    async () => {
      const question = await ask(aarav, lectureId, lines[2], understoodText);
      await rate(aarav, question.id, "understood");
      return `"${question.text}"`;
    },
  );

  const privateText = "Why does more pressure make more ammonia?";
  await ensure(
    "a private still-unclear question",
    () => asked(privateText),
    async () => {
      const question = await ask(aarav, lectureId, lines[2], privateText);
      await rate(aarav, question.id, "still_unclear");
      return `"${question.text}", not shared`;
    },
  );

  const offTopicText = "How do plants make food from sunlight?";
  await ensure(
    "a question the lecture doesn't cover",
    () => asked(offTopicText),
    async () => {
      const question = await ask(aarav, lectureId, undefined, offTopicText);
      return question.citedLine === null
        ? `not covered: "${question.answer}"`
        : `the model cited "${question.citedLine.text}", so this is not a not-covered answer`;
    },
  );

  await ensure(
    "a practice question with one rated try",
    () => exists("select 1 from practice_questions where lecture_id = $1", [lectureId]),
    async () => {
      const { practice } = await teacher.call(PracticePutResponse, `/api/lectures/${lectureId}/practice`, {
        method: "PUT",
        body: JSON.stringify({
          question: "A gas reaction has 4 moles on the left and 2 on the right. Which way does it shift when you raise the pressure?",
          answer: "To the right: that side has fewer moles of gas, so the system eases the pressure by making more of it.",
        }),
      });
      const attemptRoute = `/api/lectures/${lectureId}/practice/attempt`;
      await priya.call(PracticeAttemptResponse, attemptRoute, {
        method: "POST",
        body: JSON.stringify({ response: "To the right, because there are fewer moles there." }),
      });
      await priya.call(PracticeAttemptResponse, attemptRoute, {
        method: "POST",
        body: JSON.stringify({ selfAssessment: "partly" }),
      });
      return `"${practice.question}"; Priya tried it and rated partly, Aarav hasn't tried`;
    },
  );
}

async function main(): Promise<void> {
  const baseUrl = localBaseUrl();
  requireLocalDatabase();
  const scene = (await resumeScene(baseUrl)) ?? (await seedScene(baseUrl));
  await addLearningStates(scene);
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
