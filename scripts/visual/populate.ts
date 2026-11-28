import pg from "pg";
import type { z } from "zod";
import { ApiError } from "../../src/contracts/common";
import { CreateClassResponse, JoinClassResponse, type ClassSummary } from "../../src/contracts/classes";
import type { Role } from "../../src/contracts/enums";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import { UploadSegmentResponse } from "../../src/contracts/segments";
import { SignInResponse } from "../../src/contracts/session";
import { ClassDoubtResponse, MyQuestionResponse } from "../../src/contracts/student";
import { TranscriptLine } from "../../src/contracts/lines";
import { fixtureAudio, HttpError, step } from "../e2e/harness";
import { writeSessionCookies } from "./sessions";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
const FIXTURE_DURATION_MS = 15_900;
const SEGMENT_COUNT = 4;

type SignedIn = {
  cookie: string;
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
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

async function signIn(baseUrl: string, name: string, role: Role): Promise<SignedIn> {
  const response = await fetch(`${baseUrl}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, role }),
  });
  SignInResponse.parse(await expectOk(response, "POST /api/session"));
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

  return {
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

function isKeyNotSet(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  const parsed = ApiError.safeParse(error.body);
  return parsed.success && parsed.data.error.code === "key_not_set";
}

async function joinClass(student: SignedIn, created: ClassSummary): Promise<void> {
  await student.call(JoinClassResponse, "/api/classes/join", {
    method: "POST",
    body: JSON.stringify({ code: created.code }),
  });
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

async function askAndDecide(
  student: SignedIn,
  lectureId: string,
  line: TranscriptLine | undefined,
  text: string,
  outcome: "understood" | "still_unclear",
): Promise<{ id: string }> {
  const { question } = await student.call(MyQuestionResponse, `/api/lectures/${lectureId}/questions`, {
    method: "POST",
    body: JSON.stringify({ heardText: "", text, contextLineId: line?.id ?? null }),
  });
  await student.call(MyQuestionResponse, `/api/questions/${question.id}`, {
    method: "PATCH",
    body: JSON.stringify({ outcome }),
  });
  return question;
}

/** Lines and doubt ids are read from the database directly, so it must be the local one the server uses. */
function requireLocalDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !LOCAL_HOSTS.includes(new URL(databaseUrl).hostname)) {
    throw new Error("Refusing to populate: DATABASE_URL must be the server's local database (localhost).");
  }
}

async function main(): Promise<void> {
  const baseUrl = localBaseUrl();
  requireLocalDatabase();

  const teacher = await signIn(baseUrl, "Ms. Verma", "teacher");
  const aarav = await signIn(baseUrl, "Aarav Sharma", "student");
  const priya = await signIn(baseUrl, "Priya", "student");
  step("signed in", "Ms. Verma (teacher), Aarav Sharma and Priya (students)");

  const { class: created } = await teacher.call(CreateClassResponse, "/api/classes", {
    method: "POST",
    body: JSON.stringify({ name: "Class 7-B", subject: "Science" }),
  });
  await joinClass(aarav, created);
  await joinClass(priya, created);
  step("class created and joined", `${created.name} · ${created.subject} · code ${created.code}`);

  const { lecture: started } = await teacher.call(LectureResponse, `/api/classes/${created.id}/lectures`, {
    method: "POST",
    body: JSON.stringify({ topic: "Nutrition in Plants" }),
  });
  await uploadFixtureSegments(teacher, started.id);
  const published = await publishLecture(teacher, started.id);
  step("lecture published", `${published.topic} · ${published.segmentCount} segment(s) · ${published.id}`);

  const lines = await lectureLines(published.id);
  const asked = await askAndDecide(aarav, published.id, lines[1], "Why does pressure push it towards fewer moles?", "still_unclear");
  await askAndDecide(aarav, published.id, lines[2], "Explain this simply", "understood");
  const priyaDoubt = await askAndDecide(priya, published.id, lines[3], "What is the Haber process making?", "still_unclear");
  await priya.call(ClassDoubtResponse, `/api/doubts/${await doubtIdOf(asked.id)}/vote`, { method: "PUT" });
  await aarav.call(ClassDoubtResponse, `/api/doubts/${await doubtIdOf(priyaDoubt.id)}/vote`, { method: "PUT" });
  step("questions asked", "3 questions, 2 still unclear with a vote each");

  const sessionsFile = await writeSessionCookies({ teacher: teacher.cookie, student: aarav.cookie, student2: priya.cookie });
  step("sessions saved", sessionsFile);
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
