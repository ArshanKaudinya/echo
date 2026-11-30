import { randomUUID } from "node:crypto";
import pg from "pg";
import { z } from "zod";
import { ApiError, Id } from "../../src/contracts/common";
import { CreateClassResponse, JoinClassResponse } from "../../src/contracts/classes";
import type { Role } from "../../src/contracts/enums";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import { TranscriptLine } from "../../src/contracts/lines";
import { UploadSegmentResponse } from "../../src/contracts/segments";
import { ClassDoubtResponse, MyQuestionResponse, PracticeAttemptResponse } from "../../src/contracts/student";
import { KeyMomentResponse } from "../../src/contracts/moments";
import { PracticePutResponse, TeacherClassDoubtResponse } from "../../src/contracts/teacher";
import { cookieOf, HttpError, step } from "../e2e/harness";
import { demoLectureClips, type DemoLectureClip } from "./demo-lecture";
import { writeSessionCookies, type SessionCookies } from "./sessions";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
const CLASS_NAME = "Class 7-B";
const LECTURE_TOPIC = "Nutrition in Plants";

/** Every visual account shares one password: the database is local and disposable, and populate refuses any other. */
const VISUAL_PASSWORD = "echo-visual-local";

type Person = { name: string; email: string; role: Role; ip: string };

/** Keyed like `.sessions.json`. Each signs in from its own device, since Better Auth limits sign-ins per client IP. */
const PEOPLE: Record<keyof SessionCookies, Person> = {
  teacher: {
    name: "Ms. Verma",
    email: "ms.verma@echo.local",
    role: "teacher",
    ip: "198.19.255.1",
  },
  student: {
    name: "Aarav Sharma",
    email: "aarav@echo.local",
    role: "student",
    ip: "198.19.255.2",
  },
  student2: {
    name: "Priya",
    email: "priya@echo.local",
    role: "student",
    ip: "198.19.255.3",
  },
};

const AuthReply = z.object({ user: z.object({ id: Id }) });

type SignedIn = {
  userId: string;
  cookie: string;
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
};

type Scene = {
  teacher: SignedIn;
  aarav: SignedIn;
  priya: SignedIn;
  classId: string;
  lectureId: string;
};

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

async function postAuth(baseUrl: string, person: Person, path: string, body: object): Promise<Response> {
  return fetch(`${baseUrl}/api/auth/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: baseUrl,
      "x-forwarded-for": person.ip,
    },
    body: JSON.stringify(body),
  });
}

/** Signs the person in, creating their account on the first run. */
async function signInOrUp(baseUrl: string, person: Person): Promise<SignedIn> {
  const credentials = { email: person.email, password: VISUAL_PASSWORD };
  const signIn = await postAuth(baseUrl, person, "sign-in/email", credentials);
  const response =
    signIn.status === 401
      ? await postAuth(baseUrl, person, "sign-up/email", {
          ...credentials,
          name: person.name,
          role: person.role,
          appLanguage: "en",
        })
      : signIn;
  const { user } = AuthReply.parse(await expectOk(response, `POST ${new URL(response.url).pathname}`));
  return withCookie(baseUrl, user.id, cookieOf(response));
}

function isKeyNotSet(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  const parsed = ApiError.safeParse(error.body);
  return parsed.success && parsed.data.error.code === "key_not_set";
}

async function uploadDemoLecture(teacher: SignedIn, lectureId: string, clips: DemoLectureClip[]): Promise<void> {
  for (const [position, clip] of clips.entries()) {
    const form = new FormData();
    form.set("audio", clip.audio, `part-${position + 1}.m4a`);
    form.set("position", String(position));
    form.set("startMs", String(clip.startMs));
    form.set("endMs", String(clip.endMs));
    const upload = await teacher.call(UploadSegmentResponse, `/api/lectures/${lectureId}/segments`, {
      method: "POST",
      body: form,
    });
    if (upload.transcription === "key_not_set") {
      throw new Error("Transcription returned key_not_set: start the server with a speech-to-text key set (see .env).");
    }
    step(`part ${position + 1} uploaded`, `${upload.transcription}: "${upload.segment.text}"`);
  }
}

async function publishLecture(teacher: SignedIn, lectureId: string, recordedParts: number): Promise<Lecture> {
  await teacher.call(LectureResponse, `/api/lectures/${lectureId}/end`, {
    method: "POST",
    body: JSON.stringify({ recordedParts }),
  });
  try {
    const { lecture } = await teacher.call(LectureResponse, `/api/lectures/${lectureId}/publish`, {
      method: "POST",
      body: JSON.stringify({ acceptGaps: false }),
    });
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
    body: JSON.stringify({
      requestId: randomUUID(),
      heardText: "",
      text,
      contextLineId: line?.id ?? null,
    }),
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

async function signInEveryone(baseUrl: string): Promise<Record<keyof SessionCookies, SignedIn>> {
  const teacher = await signInOrUp(baseUrl, PEOPLE.teacher);
  const student = await signInOrUp(baseUrl, PEOPLE.student);
  const student2 = await signInOrUp(baseUrl, PEOPLE.student2);
  const sessionsFile = await writeSessionCookies({
    teacher: teacher.cookie,
    student: student.cookie,
    student2: student2.cookie,
  });
  const who = Object.values(PEOPLE).map((person) => `${person.name} <${person.email}>`);
  step("signed in", `${who.join(", ")} · password "${VISUAL_PASSWORD}" · sessions saved to ${sessionsFile}`);
  return { teacher, student, student2 };
}

async function seedScene(teacher: SignedIn, aarav: SignedIn, priya: SignedIn): Promise<Scene> {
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
  const clips = await demoLectureClips();
  await uploadDemoLecture(teacher, started.id, clips);
  const published = await publishLecture(teacher, started.id, clips.length);
  step("lecture published", `${published.topic} · ${published.segmentCount} segment(s) · ${published.id}`);
  return {
    teacher,
    aarav,
    priya,
    classId: created.id,
    lectureId: published.id,
  };
}

/** Resumes the teacher's populated class, so a second run adds to it instead of duplicating it. */
async function resumeScene(teacher: SignedIn, aarav: SignedIn, priya: SignedIn): Promise<Scene | null> {
  const populated = await exists("select 1 from classes where name = $1 and teacher_id = $2", [
    CLASS_NAME,
    teacher.userId,
  ]);
  if (!populated) return null;

  const [found] = await queryLocal<{ classId: string; lectureId: string }>(
    `select c.id as "classId", l.id as "lectureId" from classes c
     join lectures l on l.class_id = c.id and l.topic = $3 and l.status = 'published'
     where c.name = $1 and c.teacher_id = $2
       and exists (select 1 from memberships m where m.class_id = c.id and m.user_id = $4)
       and exists (select 1 from memberships m where m.class_id = c.id and m.user_id = $5)`,
    [CLASS_NAME, teacher.userId, LECTURE_TOPIC, aarav.userId, priya.userId],
  );
  if (!found) {
    throw new Error(
      `${CLASS_NAME} exists but lacks its published lecture or a student: an earlier run stopped part-way. Drop and recreate echo_visual.`,
    );
  }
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
  const clips = await demoLectureClips();
  /** Found by an English term, which both speech-to-text providers keep in English. */
  const lineSaying = (term: string): TranscriptLine => {
    const line = lines.find((candidate) => candidate.text.toLowerCase().includes(term));
    if (!line) throw new Error(`No line of the demo lecture says "${term}".`);
    return line;
  };
  /** The first line that starts inside the part, so a moment never lands on the last words of the part before. */
  const firstLineOfPart = (part: number): TranscriptLine => {
    const clip = clips[part - 1];
    const line = clip && lines.find((candidate) => candidate.startMs >= clip.startMs);
    if (!line) throw new Error(`Part ${part} of the demo lecture has no transcript lines.`);
    return line;
  };
  const pigmentLine = lineSaying("pigment");
  const iodineLine = lineSaying("iodine");

  const asked = (text: string) =>
    exists("select 1 from questions where lecture_id = $1 and final_text = $2", [lectureId, text]);

  const aaravText = "Why do plants need chlorophyll to make food?";
  const priyaText = "What are stomata?";
  await ensure(
    "shared doubts with a vote each",
    () => exists("select 1 from doubts where lecture_id = $1 and text = $2", [lectureId, aaravText]),
    async () => {
      const aaravQuestion = await ask(aarav, lectureId, pigmentLine, aaravText);
      await rate(aarav, aaravQuestion.id, "still_unclear");
      await share(aarav, aaravQuestion.id, aaravText);
      const priyaQuestion = await ask(priya, lectureId, lineSaying("stomata"), priyaText);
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
      const question = await ask(aarav, lectureId, iodineLine, understoodText);
      await rate(aarav, question.id, "understood");
      return `"${question.text}"`;
    },
  );

  const privateText = "Why does iodine turn the leaf blue-black?";
  await ensure(
    "a private still-unclear question",
    () => asked(privateText),
    async () => {
      const question = await ask(aarav, lectureId, iodineLine, privateText);
      await rate(aarav, question.id, "still_unclear");
      return `"${question.text}", not shared`;
    },
  );

  const pigmentQuestions = [
    { student: priya, text: "Where in the leaf is chlorophyll?" },
    { student: aarav, text: "Why is chlorophyll green?" },
    { student: priya, text: "Does every leaf have chlorophyll?" },
    { student: aarav, text: "What does capture the energy mean?" },
  ];
  await ensure(
    "five questions on the chlorophyll line, so the teacher transcript shades it",
    () => asked(pigmentQuestions[0]!.text),
    async () => {
      for (const { student, text } of pigmentQuestions) await ask(student, lectureId, pigmentLine, text);
      return `"${pigmentLine.text}"`;
    },
  );

  const offTopicText = "Why do leaves change colour in autumn?";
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
      const { practice, revision } = await teacher.call(PracticePutResponse, `/api/lectures/${lectureId}/practice`, {
        method: "PUT",
        body: JSON.stringify({
          question: "Cuscuta has no chlorophyll. How does it get its food, and what do we call plants like it?",
          answer:
            "It takes its food from the plant it grows on, because without chlorophyll it can't make its own. Plants like it are parasites.",
          change: "wording",
        }),
      });
      const attemptRoute = `/api/lectures/${lectureId}/practice/attempt`;
      await priya.call(PracticeAttemptResponse, attemptRoute, {
        method: "POST",
        body: JSON.stringify({
          revision,
          response: "It takes food from another plant.",
        }),
      });
      await priya.call(PracticeAttemptResponse, attemptRoute, {
        method: "POST",
        body: JSON.stringify({ revision, selfAssessment: "partly" }),
      });
      return `"${practice.question}"; Priya tried it and rated partly, Aarav hasn't tried`;
    },
  );

  const replyText = "Tiny pores on the leaf. Listen to this line again: carbon dioxide comes in through them.";
  await ensure(
    "a teacher reply on Priya's shared doubt",
    () =>
      exists("select 1 from doubts where lecture_id = $1 and text = $2 and teacher_reply is not null", [
        lectureId,
        priyaText,
      ]),
    async () => {
      const [doubt] = await queryLocal<{ id: string }>("select id from doubts where lecture_id = $1 and text = $2", [
        lectureId,
        priyaText,
      ]);
      if (!doubt) throw new Error(`No shared doubt "${priyaText}" to reply to`);
      await teacher.call(TeacherClassDoubtResponse, `/api/doubts/${doubt.id}/reply`, {
        method: "PUT",
        body: JSON.stringify({ text: replyText }),
      });
      return `"${replyText}"`;
    },
  );

  const moments = [
    { atMs: firstLineOfPart(2).startMs, title: "What a plant needs to make food" },
    { atMs: firstLineOfPart(4).startMs, title: "Plants that can't make their own food" },
  ];
  await ensure(
    "two titled key moments",
    () => exists("select 1 from key_moments where lecture_id = $1 and title is not null", [lectureId]),
    async () => {
      for (const { atMs, title } of moments) {
        await teacher.call(KeyMomentResponse, `/api/lectures/${lectureId}/moments`, {
          method: "POST",
          body: JSON.stringify({ atMs, title }),
        });
      }
      return moments.map(({ title }) => `"${title}"`).join(" and ");
    },
  );
}

async function main(): Promise<void> {
  const baseUrl = localBaseUrl();
  requireLocalDatabase();
  const { teacher, student, student2 } = await signInEveryone(baseUrl);
  const scene = (await resumeScene(teacher, student, student2)) ?? (await seedScene(teacher, student, student2));
  await addLearningStates(scene);
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
