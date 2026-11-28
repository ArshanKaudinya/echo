import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import type { z } from "zod";
import type { Role } from "../../src/contracts/enums";
import { CreateClassResponse, type ClassSummary } from "../../src/contracts/classes";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import type { Answer } from "../../src/contracts/questions";
import { UploadSegmentResponse, type UploadSegmentResponse as Upload } from "../../src/contracts/segments";
import { SignInResponse } from "../../src/contracts/session";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const FIXTURE = path.resolve("scripts/e2e/fixtures/lecture-chunk.m4a");
const FIXTURE_DURATION_MS = 15_900;

export class HttpError extends Error {
  constructor(
    readonly label: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`${label} → ${status} ${JSON.stringify(body)}`);
  }
}

export type Client = {
  userId: string;
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
  send: (route: string, init: RequestInit) => Promise<void>;
  /** Resolves with the HTTP status of a request expected to fail. */
  statusOf: (route: string, init?: RequestInit) => Promise<number>;
  fetchRaw: (route: string, init?: RequestInit) => Promise<Response>;
};

/** Everything one e2e run creates, so it can all be deleted afterwards. */
export type Run = {
  id: string;
  signIn: (name: string, role: Role) => Promise<Client>;
  createClass: (teacher: Client, name: string) => Promise<ClassSummary>;
  publishFixtureLecture: (teacher: Client, classId: string, topic: string) => Promise<{ lecture: Lecture; upload: Upload }>;
  cleanUp: () => Promise<void>;
};

export function createRun(): Run {
  const id = `e2e-${Date.now().toString(36)}`;
  const userIds: string[] = [];
  const uploads: { teacher: Client; segmentId: string }[] = [];

  return {
    id,
    async signIn(name, role) {
      const client = await signIn(`${id} ${name}`, role);
      userIds.push(client.userId);
      return client;
    },
    async createClass(teacher, name) {
      const { class: created } = await teacher.call(CreateClassResponse, "/api/classes", {
        method: "POST",
        body: JSON.stringify({ name: `${id} ${name}` }),
      });
      return created;
    },
    async publishFixtureLecture(teacher, classId, topic) {
      const { lecture } = await teacher.call(LectureResponse, `/api/classes/${classId}/lectures`, {
        method: "POST",
        body: JSON.stringify({ topic }),
      });
      const upload = await uploadFixture(teacher, lecture.id, 0);
      uploads.push({ teacher, segmentId: upload.segment.id });
      await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/end`, { method: "POST" });
      const published = await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/publish`, { method: "POST" });
      return { lecture: published.lecture, upload };
    },
    async cleanUp() {
      for (const { teacher, segmentId } of uploads) {
        await teacher.send(`/api/segments/${segmentId}`, { method: "DELETE" }).catch((error: unknown) => {
          console.error(`  could not delete segment ${segmentId}:`, error);
        });
      }
      if (userIds.length === 0) return;
      await withDatabase(async (pool) => {
        const { rowCount } = await pool.query("delete from users where id = any($1::uuid[])", [userIds]);
        const { rows } = await pool.query<{ n: number }>("select count(*)::int as n from classes where name like $1", [
          `${id}%`,
        ]);
        console.log(
          `✓ cleaned up: ${uploads.length} segment(s) with audio, ${rowCount} user(s); classes left from this run: ${rows[0]?.n}`,
        );
      });
    },
  };
}

async function signIn(name: string, role: Role): Promise<Client> {
  const response = await fetch(`${BASE_URL}/api/session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, role }),
  });
  const { user } = SignInResponse.parse(await expectOk(response, "POST /api/session"));
  const cookie = response.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");

  function fetchRaw(route: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("cookie", cookie);
    if (typeof init.body === "string") headers.set("content-type", "application/json");
    return fetch(`${BASE_URL}${route}`, { ...init, headers });
  }
  async function request(route: string, init: RequestInit): Promise<unknown> {
    return expectOk(await fetchRaw(route, init), `${init.method ?? "GET"} ${route}`);
  }

  return {
    userId: user.userId,
    call: async (schema, route, init = {}) => schema.parse(await request(route, init)),
    send: async (route, init) => {
      await request(route, init);
    },
    statusOf: async (route, init = {}) => (await fetchRaw(route, init)).status,
    fetchRaw,
  };
}

async function expectOk(response: Response, label: string): Promise<unknown> {
  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new HttpError(label, response.status, body);
  return body;
}

async function uploadFixture(teacher: Client, lectureId: string, position: number): Promise<Upload> {
  const form = new FormData();
  form.set("audio", new Blob([await readFile(FIXTURE)], { type: "audio/mp4" }), `chunk-${position}.m4a`);
  form.set("position", String(position));
  form.set("startMs", "0");
  form.set("endMs", String(FIXTURE_DURATION_MS));
  return teacher.call(UploadSegmentResponse, `/api/lectures/${lectureId}/segments`, { method: "POST", body: form });
}

export async function fixtureAudio(): Promise<Blob> {
  return new Blob([await readFile(FIXTURE)], { type: "audio/mp4" });
}

export async function withDatabase<T>(query: (pool: Pool) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    return await query(pool);
  } finally {
    await pool.end();
  }
}

export function step(label: string, detail = "") {
  console.log(detail ? `✓ ${label}\n    ${detail}` : `✓ ${label}`);
}

export function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export function describeAnswer(answer: Answer): string {
  switch (answer.kind) {
    case "from_class": {
      const checked = answer.checkedByTeacher ? " (checked by your teacher)" : "";
      const ids = answer.references.map((reference) => reference.segmentId).join(", ");
      return `from_class${checked}: "${answer.text}"\n    segment IDs: ${ids}`;
    }
    case "from_teacher":
      return `from_teacher: "${answer.text}"`;
    case "not_covered":
      return "not_covered";
    case "from_textbook":
      return `from_textbook (Not from class): "${answer.text}"`;
  }
}

/** Runs scenarios against one shared run, always deleting what they created. */
export async function runScenarios(scenarios: readonly ((run: Run) => Promise<void>)[]): Promise<void> {
  const run = createRun();
  try {
    for (const scenario of scenarios) await scenario(run);
  } catch (error) {
    console.error("✗", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await run.cleanUp();
  }
}
