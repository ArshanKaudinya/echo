import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import type { z } from "zod";
import { CreateClassResponse, JoinClassResponse } from "../src/contracts/classes";
import { GetLectureResponse, LectureResponse } from "../src/contracts/lectures";
import { AskQuestionResponse, TextbookAnswerResponse, type Answer } from "../src/contracts/questions";
import { UploadSegmentResponse } from "../src/contracts/segments";
import { SignInResponse } from "../src/contracts/session";

const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const FIXTURE = path.resolve("scripts/fixtures/lecture-chunk.m4a");
const FIXTURE_DURATION_MS = 15_900;
const RUN_ID = `e2e-${Date.now().toString(36)}`;

type Client = {
  userId: string;
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
  send: (route: string, init: RequestInit) => Promise<void>;
  fetchRaw: (route: string, init?: RequestInit) => Promise<Response>;
};

async function signIn(name: string, role: "teacher" | "student"): Promise<Client> {
  const response = await fetch(`${BASE_URL}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, role }),
  });
  const { user } = SignInResponse.parse(await expectOk(response, "POST /api/session"));
  const cookie = response.headers.getSetCookie().map((header) => header.split(";")[0]).join("; ");

  async function request(route: string, init: RequestInit): Promise<unknown> {
    const headers = new Headers(init.headers);
    headers.set("cookie", cookie);
    if (typeof init.body === "string") headers.set("content-type", "application/json");
    const result = await fetch(`${BASE_URL}${route}`, { ...init, headers });
    return expectOk(result, `${init.method ?? "GET"} ${route}`);
  }
  return {
    userId: user.userId,
    call: async (schema, route, init = {}) => schema.parse(await request(route, init)),
    send: async (route, init) => {
      await request(route, init);
    },
    fetchRaw: (route, init = {}) => {
      const headers = new Headers(init.headers);
      headers.set("cookie", cookie);
      return fetch(`${BASE_URL}${route}`, { ...init, headers });
    },
  };
}

async function expectOk(response: Response, label: string): Promise<unknown> {
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(`${label} → ${response.status} ${JSON.stringify(body)}`);
  return body;
}

function describeAnswer(answer: Answer): string {
  switch (answer.kind) {
    case "from_class":
      return `from_class: "${answer.text}"\n    segment IDs: ${answer.references.map((r) => r.segmentId).join(", ")}`;
    case "not_covered":
      return "not_covered";
    case "from_textbook":
      return `from_textbook (Not from class): "${answer.text}"`;
  }
}

function step(label: string, detail: string) {
  console.log(`✓ ${label}\n    ${detail}`);
}

async function main() {
  const userIds: string[] = [];
  const segmentIds: string[] = [];
  let teacher: Client | null = null;
  try {
    teacher = await signIn(`${RUN_ID} teacher`, "teacher");
    userIds.push(teacher.userId);
    step("teacher signed in", teacher.userId);

    const { class: created } = await teacher.call(CreateClassResponse, "/api/classes", {
      method: "POST",
      body: JSON.stringify({ name: `${RUN_ID} Class 11 Chemistry` }),
    });
    step("class created", `${created.name} · code ${created.code}`);

    const { lecture } = await teacher.call(LectureResponse, `/api/classes/${created.id}/lectures`, {
      method: "POST",
      body: JSON.stringify({ topic: "Le Chatelier's Principle" }),
    });
    step("lecture started", `${lecture.topic} · ${lecture.status}`);

    const form = new FormData();
    form.set("audio", new Blob([await readFile(FIXTURE)], { type: "audio/mp4" }), "chunk-0000.m4a");
    form.set("position", "0");
    form.set("startMs", "0");
    form.set("endMs", String(FIXTURE_DURATION_MS));
    const upload = await teacher.call(UploadSegmentResponse, `/api/lectures/${lecture.id}/segments`, {
      method: "POST",
      body: form,
    });
    segmentIds.push(upload.segment.id);
    step("chunk uploaded and transcribed", `${upload.transcription}: "${upload.segment.text}"`);

    await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/end`, { method: "POST" });
    const published = await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/publish`, { method: "POST" });
    step("lecture ended and published", `${published.lecture.status} · ${published.lecture.segmentCount} segment(s)`);

    const student = await signIn(`${RUN_ID} student`, "student");
    userIds.push(student.userId);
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
        replyLanguage: null,
      }),
    });
    step("asked a typed question", describeAnswer(grounded.answer));
    if (grounded.answer.kind !== "from_class") throw new Error("expected an answer grounded in the class");
    if (!grounded.answer.references.every((reference) => segmentIds.includes(reference.segmentId))) {
      throw new Error("answer cited a segment this run did not create");
    }

    const audioPath = grounded.answer.references[0]!.audioUrl;
    const audio = await student.fetchRaw(audioPath, { headers: { range: "bytes=0-1023" } });
    step("reference audio plays for the student", `${audio.status} ${audio.headers.get("content-range") ?? ""}`);

    const followUp = await student.call(AskQuestionResponse, `/api/classes/${created.id}/questions`, {
      method: "POST",
      body: JSON.stringify({
        heardText: "",
        finalText: "Explain it more simply",
        parentQuestionId: grounded.questionId,
        followUp: "simpler",
        replyLanguage: null,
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
        replyLanguage: null,
      }),
    });
    step("asked something never taught", describeAnswer(uncovered.answer));

    if (uncovered.answer.kind === "not_covered") {
      const textbook = await student.call(TextbookAnswerResponse, `/api/questions/${uncovered.questionId}/textbook`, {
        method: "POST",
      });
      step("tapped Yes", describeAnswer(textbook.answer));
    }

    const logged = await countRows("select count(*)::int as n from questions where student_id = $1", [student.userId]);
    step("questions logged", `${logged} row(s) for this student`);
  } finally {
    await cleanUp(teacher, segmentIds, userIds);
  }
}

async function countRows(sql: string, params: unknown[]): Promise<number> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const { rows } = await pool.query<{ n: number }>(sql, params);
    return rows[0]?.n ?? 0;
  } finally {
    await pool.end();
  }
}

async function cleanUp(teacher: Client | null, segmentIds: string[], userIds: string[]) {
  for (const segmentId of segmentIds) {
    await teacher?.send(`/api/segments/${segmentId}`, { method: "DELETE" }).catch(
      (error: unknown) => console.error(`  could not delete segment ${segmentId}:`, error),
    );
  }
  if (userIds.length === 0) return;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    const { rowCount } = await pool.query("delete from users where id = any($1::uuid[])", [userIds]);
    const { rows } = await pool.query<{ n: number }>(
      "select count(*)::int as n from classes where name like $1",
      [`${RUN_ID}%`],
    );
    console.log(`✓ cleaned up: ${segmentIds.length} segment(s) with audio, ${rowCount} user(s); classes left from this run: ${rows[0]?.n}`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("✗", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
