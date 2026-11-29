import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import type { z } from "zod";
import { CreateClassResponse, JoinClassResponse, type ClassSummary } from "../../src/contracts/classes";
import type { Role } from "../../src/contracts/enums";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import type { TranscriptLine } from "../../src/contracts/lines";
import { UploadSegmentResponse } from "../../src/contracts/segments";
import { SignInResponse } from "../../src/contracts/session";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const FIXTURE = path.resolve("scripts/e2e/fixtures/lecture-chunk.m4a");
const FIXTURE_DURATION_MS = 15_900;
const SIGN_IN_LABEL = "POST /api/session";

export class HttpError extends Error {
  constructor(
    readonly label: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`${label} → ${status} ${JSON.stringify(body)}`);
  }
}

export type Reply = {
  label: string;
  status: number;
  headers: Headers;
  body: unknown;
  text: string;
};

export type Client = {
  request: (route: string, init?: RequestInit) => Promise<Reply>;
  /** Resolves with the parsed body of a 2xx reply; any other status throws. */
  call: <T>(schema: z.ZodType<T>, route: string, init?: RequestInit) => Promise<T>;
};

export type Member = Client & { userId: string; role: Role };

/** Everything one e2e run creates, so it can all be deleted afterwards. */
export type Run = {
  id: string;
  anonymous: Client;
  signIn: (name: string, role: Role) => Promise<Member>;
  createClass: (teacher: Member, name: string, subject: string) => Promise<ClassSummary>;
  join: (student: Member, code: string) => Promise<ClassSummary>;
  startLecture: (teacher: Member, classId: string, topic: string) => Promise<Lecture>;
  uploadFixture: (teacher: Member, lectureId: string, position: number) => Promise<UploadSegmentResponse>;
  publishFixtureLecture: (teacher: Member, classId: string, topic: string) => Promise<Lecture>;
  /** Every reply but sign-in's must be free of student ids. Resolves with the replies checked. */
  assertNoStudentIdLeaks: () => readonly Reply[];
  cleanUp: () => Promise<void>;
};

export function createRun(): Run {
  const id = `e2e-${Date.now().toString(36)}`;
  const journal: Reply[] = [];
  const members: Member[] = [];
  const lectureTeachers = new Map<string, Member>();
  const anonymous = createClient(null, journal);

  const run: Run = {
    id,
    anonymous,
    async signIn(name, role) {
      const reply = await anonymous.request("/api/session", {
        method: "POST",
        body: JSON.stringify({ name: `${id} ${name}`, role }),
      });
      const { user } = SignInResponse.parse(okBody(reply));
      const cookie = reply.headers
        .getSetCookie()
        .map((header) => header.split(";")[0])
        .join("; ");
      const member: Member = {
        ...createClient(cookie, journal),
        userId: user.userId,
        role,
      };
      members.push(member);
      await expectSameDatabase(member.userId);
      return member;
    },
    async createClass(teacher, name, subject) {
      const { class: created } = await teacher.call(CreateClassResponse, "/api/classes", {
        method: "POST",
        body: JSON.stringify({ name: `${id} ${name}`, subject }),
      });
      return created;
    },
    async join(student, code) {
      const { class: joined } = await student.call(JoinClassResponse, "/api/classes/join", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      return joined;
    },
    async startLecture(teacher, classId, topic) {
      const { lecture } = await teacher.call(LectureResponse, `/api/classes/${classId}/lectures`, {
        method: "POST",
        body: JSON.stringify({ topic }),
      });
      lectureTeachers.set(lecture.id, teacher);
      return lecture;
    },
    async uploadFixture(teacher, lectureId, position) {
      const form = new FormData();
      form.set("audio", await fixtureAudio(), `chunk-${position}.m4a`);
      form.set("position", String(position));
      form.set("startMs", String(position * FIXTURE_DURATION_MS));
      form.set("endMs", String((position + 1) * FIXTURE_DURATION_MS));
      return teacher.call(UploadSegmentResponse, `/api/lectures/${lectureId}/segments`, {
        method: "POST",
        body: form,
      });
    },
    async publishFixtureLecture(teacher, classId, topic) {
      const lecture = await run.startLecture(teacher, classId, topic);
      await run.uploadFixture(teacher, lecture.id, 0);
      await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/end`, {
        method: "POST",
      });
      const published = await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/publish`, { method: "POST" });
      return published.lecture;
    },
    assertNoStudentIdLeaks() {
      const studentIds = members.filter((member) => member.role === "student").map((member) => member.userId);
      const checked = journal.filter((reply) => reply.label !== SIGN_IN_LABEL);
      for (const reply of checked) {
        const leaked = studentIds.find((studentId) => reply.text.includes(studentId));
        expect(leaked === undefined, `${reply.label} → ${reply.status} contains student id ${leaked}`);
      }
      return checked;
    },
    async cleanUp() {
      const lectureIds = [...lectureTeachers.keys()];
      let discarded = 0;
      for (const [lectureId, teacher] of lectureTeachers) {
        const unpublished = await teacher.request(`/api/lectures/${lectureId}/unpublish`, { method: "POST" });
        if (unpublished.status !== 200 && unpublished.status !== 409 && unpublished.status !== 404) {
          console.error(`  could not unpublish lecture ${lectureId}: ${describe(unpublished)}`);
        }
        const deleted = await teacher.request(`/api/lectures/${lectureId}`, { method: "DELETE" });
        if (deleted.status === 204) discarded++;
        else if (deleted.status !== 404) console.error(`  could not discard lecture ${lectureId}: ${describe(deleted)}`);
      }
      if (members.length === 0) return;
      const userIds = members.map((member) => member.userId);
      await withDatabase(async (pool) => {
        const segmentsLeft = await pool.query<{ count: number }>(
          "select count(*)::int as count from segments where lecture_id = any($1::uuid[])",
          [lectureIds],
        );
        await pool.query(
          "delete from rate_limits where exists (select 1 from unnest($1::text[]) u where key like '%' || u || '%')",
          [userIds],
        );
        const { rowCount } = await pool.query("delete from users where id = any($1::uuid[])", [userIds]);
        const { rows } = await pool.query<{
          users: number;
          classes: number;
          lectures: number;
        }>(
          `select (select count(*)::int from users where name like $1) as users,
                  (select count(*)::int from classes where name like $1) as classes,
                  (select count(*)::int from lectures where id = any($2::uuid[])) as lectures`,
          [`${id}%`, lectureIds],
        );
        const left = rows[0];
        const audioLeft = segmentsLeft.rows[0]?.count ?? 0;
        console.log(
          `✓ cleaned up: ${discarded}/${lectureIds.length} lecture(s) discarded with their audio (the rest already were), ${rowCount} user(s)\n` +
            `    left from this run: ${audioLeft} segment(s) with audio, ${left?.users} user(s), ${left?.classes} class(es), ${left?.lectures} lecture(s)`,
        );
        if (audioLeft > 0) {
          console.error(`✗ ${audioLeft} segment(s) kept their audio: discarding through the API failed`);
          process.exitCode = 1;
        }
      });
    },
  };
  return run;
}

function createClient(cookie: string | null, journal: Reply[]): Client {
  async function request(route: string, init: RequestInit = {}): Promise<Reply> {
    const headers = new Headers(init.headers);
    if (cookie) headers.set("cookie", cookie);
    if (typeof init.body === "string") headers.set("content-type", "application/json");
    const response = await fetch(`${BASE_URL}${route}`, { ...init, headers });
    const text = await response.text();
    const reply = {
      label: `${init.method ?? "GET"} ${route}`,
      status: response.status,
      headers: response.headers,
      body: parseJson(text),
      text,
    };
    journal.push(reply);
    return reply;
  }
  return {
    request,
    call: async (schema, route, init) => schema.parse(okBody(await request(route, init))),
  };
}

/** A new ask; sending the same init again is a retry of it. */
export function askRequest(text: string, contextLineId: string | null): RequestInit {
  return {
    method: "POST",
    body: JSON.stringify({ requestId: randomUUID(), heardText: "", text, contextLineId }),
  };
}

/** Screens read their data on the server, so a page's HTML holds everything its viewer was sent. */
export async function readPage(viewer: Member, route: string): Promise<string> {
  return expectStatus(await viewer.request(route), 200).text;
}

export async function fixtureAudio(): Promise<Blob> {
  return new Blob([await readFile(FIXTURE)], { type: "audio/mp4" });
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function describe(reply: Reply): string {
  return `${reply.label} → ${reply.status} ${reply.text.slice(0, 300)}`;
}

function okBody(reply: Reply): unknown {
  if (reply.status < 200 || reply.status > 299)
    throw new HttpError(reply.label, reply.status, reply.body ?? reply.text);
  return reply.body;
}

export function expectStatus(reply: Reply, expected: number): Reply {
  expect(reply.status === expected, `expected ${expected}: ${describe(reply)}`);
  return reply;
}

/** Reads and clean-up go straight to DATABASE_URL, so it must be the server's database. */
async function expectSameDatabase(userId: string): Promise<void> {
  const found = await withDatabase(async (pool) => {
    const { rowCount } = await pool.query("select 1 from users where id = $1", [userId]);
    return rowCount === 1;
  });
  expect(found, "DATABASE_URL is not the database the server at E2E_BASE_URL uses");
}

export async function withDatabase<T>(query: (pool: Pool) => Promise<T>): Promise<T> {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  try {
    return await query(pool);
  } finally {
    await pool.end();
  }
}

/** Students have no API for a lecture's lines; the server renders them. */
export async function readLines(lectureId: string): Promise<TranscriptLine[]> {
  return withDatabase(async (pool) => {
    const { rows } = await pool.query<TranscriptLine>(
      `select id, start_ms as "startMs", end_ms as "endMs", text from transcript_lines
       where lecture_id = $1 order by start_ms, id`,
      [lectureId],
    );
    return rows;
  });
}

/** A doubt's id reaches students only through the server-rendered lecture screen. */
export async function findDoubtId(questionId: string): Promise<string> {
  const id = await withDatabase(async (pool) => {
    const { rows } = await pool.query<{ id: string }>("select id from doubts where question_id = $1", [questionId]);
    return rows[0]?.id;
  });
  expect(id !== undefined, `no class doubt was created for question ${questionId}`);
  return id;
}

export function step(label: string, detail = "") {
  console.log(detail ? `✓ ${label}\n    ${detail}` : `✓ ${label}`);
}

export function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Runs scenarios against one shared run, checks anonymity across every reply, and always deletes what they created. */
export async function runScenarios(scenarios: readonly ((run: Run) => Promise<void>)[]): Promise<void> {
  const run = createRun();
  try {
    for (const scenario of scenarios) await scenario(run);
    const checked = run.assertNoStudentIdLeaks();
    const votesAndClears = checked.filter((reply) => /\/(vote|cleared)$/.test(reply.label)).length;
    step("no reply leaks a student id", `${checked.length} replies checked, ${votesAndClears} of them vote or cleared`);
  } catch (error) {
    console.error("✗", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await run.cleanUp();
  }
}
