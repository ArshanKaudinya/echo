import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { Pool } from "pg";
import { z } from "zod";
import {
  CreateClassResponse,
  JoinClassResponse,
  type ClassSummary,
} from "../../src/contracts/classes";
import type { Role } from "../../src/contracts/enums";
import { LectureResponse, type Lecture } from "../../src/contracts/lectures";
import type { TranscriptLine } from "../../src/contracts/lines";
import { UploadSegmentResponse } from "../../src/contracts/segments";
import { Id } from "../../src/contracts/common";

export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

const FIXTURE = path.resolve("scripts/e2e/fixtures/lecture-chunk.m4a");
const FIXTURE_DURATION_MS = 15_900;
const AUTH_ROUTES = "/api/auth/";

/** Better Auth's sign-up and sign-in replies, of which the e2e needs only the account's id. */
const AuthReply = z.object({ user: z.object({ id: Id }) });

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
  route: string;
  label: string;
  status: number;
  headers: Headers;
  body: unknown;
  text: string;
};

/** One device: every request carries its IP, the way a proxy reports the client's address. */
export type Client = {
  ip: string;
  request: (route: string, init?: RequestInit) => Promise<Reply>;
  /** Resolves with the parsed body of a 2xx reply; any other status throws. */
  call: <T>(
    schema: z.ZodType<T>,
    route: string,
    init?: RequestInit,
  ) => Promise<T>;
};

export type Credentials = { email: string; password: string };

/** A signed-in account on its own device. */
export type Member = Client & Credentials & { userId: string; role: Role };

/** Everything one e2e run creates, so it can all be deleted afterwards. */
export type Run = {
  id: string;
  anonymous: Client;
  signUp: (name: string, role: Role) => Promise<Member>;
  /** Signs in again from the member's device, sending `password`; the reply is not checked. */
  requestSignIn: (member: Member, password: string) => Promise<Reply>;
  /** A new session for the member, on the same device. */
  signIn: (member: Member) => Promise<Member>;
  createClass: (
    teacher: Member,
    name: string,
    subject: string,
  ) => Promise<ClassSummary>;
  join: (student: Member, code: string) => Promise<ClassSummary>;
  startLecture: (
    teacher: Member,
    classId: string,
    topic: string,
  ) => Promise<Lecture>;
  uploadFixture: (
    teacher: Member,
    lectureId: string,
    position: number,
  ) => Promise<UploadSegmentResponse>;
  publishFixtureLecture: (
    teacher: Member,
    classId: string,
    topic: string,
  ) => Promise<Lecture>;
  /** Every reply but the auth routes' (which return the caller's own account) must be free of student ids. */
  assertNoStudentIdLeaks: () => readonly Reply[];
  cleanUp: () => Promise<void>;
};

export function createRun(): Run {
  const startedAt = Date.now();
  const id = `e2e-${startedAt.toString(36)}`;
  const journal: Reply[] = [];
  const members: Member[] = [];
  const lectureTeachers = new Map<string, Member>();
  const deviceIps = new Set<string>();
  const nextDeviceIp = (): string => {
    let ip: string;
    do ip = randomBenchmarkingIp();
    while (deviceIps.has(ip));
    deviceIps.add(ip);
    return ip;
  };
  const memberFrom = (
    reply: Reply,
    ip: string,
    credentials: Credentials,
    role: Role,
  ): Member => {
    const { user } = AuthReply.parse(okBody(reply));
    return {
      ...createClient(cookieOf(reply), ip, journal),
      ...credentials,
      userId: user.id,
      role,
    };
  };
  const anonymous = createClient(null, nextDeviceIp(), journal);

  const run: Run = {
    id,
    anonymous,
    async signUp(name, role) {
      const device = createClient(null, nextDeviceIp(), journal);
      const credentials = {
        email: `${id}-${members.length}-${slug(name)}@example.com`,
        password: randomUUID(),
      };
      const reply = await device.request(`${AUTH_ROUTES}sign-up/email`, {
        method: "POST",
        body: JSON.stringify({
          name: `${id} ${name}`,
          ...credentials,
          appLanguage: "en",
          role,
        }),
      });
      const member = memberFrom(reply, device.ip, credentials, role);
      members.push(member);
      await expectSameDatabase(member.userId);
      return member;
    },
    requestSignIn(member, password) {
      return createClient(null, member.ip, journal).request(
        `${AUTH_ROUTES}sign-in/email`,
        {
          method: "POST",
          body: JSON.stringify({ email: member.email, password }),
        },
      );
    },
    async signIn(member) {
      return memberFrom(
        await run.requestSignIn(member, member.password),
        member.ip,
        member,
        member.role,
      );
    },
    async createClass(teacher, name, subject) {
      const { class: created } = await teacher.call(
        CreateClassResponse,
        "/api/classes",
        {
          method: "POST",
          body: JSON.stringify({ name: `${id} ${name}`, subject }),
        },
      );
      return created;
    },
    async join(student, code) {
      const { class: joined } = await student.call(
        JoinClassResponse,
        "/api/classes/join",
        {
          method: "POST",
          body: JSON.stringify({ code }),
        },
      );
      return joined;
    },
    async startLecture(teacher, classId, topic) {
      const { lecture } = await teacher.call(
        LectureResponse,
        `/api/classes/${classId}/lectures`,
        {
          method: "POST",
          body: JSON.stringify({ topic }),
        },
      );
      lectureTeachers.set(lecture.id, teacher);
      return lecture;
    },
    async uploadFixture(teacher, lectureId, position) {
      const form = new FormData();
      form.set("audio", await fixtureAudio(), `chunk-${position}.m4a`);
      form.set("position", String(position));
      form.set("startMs", String(position * FIXTURE_DURATION_MS));
      form.set("endMs", String((position + 1) * FIXTURE_DURATION_MS));
      return teacher.call(
        UploadSegmentResponse,
        `/api/lectures/${lectureId}/segments`,
        {
          method: "POST",
          body: form,
        },
      );
    },
    async publishFixtureLecture(teacher, classId, topic) {
      const lecture = await run.startLecture(teacher, classId, topic);
      await run.uploadFixture(teacher, lecture.id, 0);
      await teacher.call(LectureResponse, `/api/lectures/${lecture.id}/end`, {
        method: "POST",
        body: JSON.stringify({ recordedParts: 1 }),
      });
      const published = await teacher.call(
        LectureResponse,
        `/api/lectures/${lecture.id}/publish`,
        {
          method: "POST",
          body: JSON.stringify({ acceptGaps: false }),
        },
      );
      return published.lecture;
    },
    assertNoStudentIdLeaks() {
      const studentIds = members
        .filter((member) => member.role === "student")
        .map((member) => member.userId);
      const checked = journal.filter(
        (reply) => !reply.route.startsWith(AUTH_ROUTES),
      );
      for (const reply of checked) {
        const leaked = studentIds.find((studentId) =>
          reply.text.includes(studentId),
        );
        expect(
          leaked === undefined,
          `${reply.label} → ${reply.status} contains student id ${leaked}`,
        );
      }
      return checked;
    },
    async cleanUp() {
      const lectureIds = [...lectureTeachers.keys()];
      let discarded = 0;
      for (const [lectureId, teacher] of lectureTeachers) {
        const unpublished = await teacher.request(
          `/api/lectures/${lectureId}/unpublish`,
          { method: "POST" },
        );
        if (
          unpublished.status !== 200 &&
          unpublished.status !== 409 &&
          unpublished.status !== 404
        ) {
          console.error(
            `  could not unpublish lecture ${lectureId}: ${describe(unpublished)}`,
          );
        }
        const deleted = await teacher.request(`/api/lectures/${lectureId}`, {
          method: "DELETE",
        });
        if (deleted.status === 204) discarded++;
        else if (deleted.status !== 404)
          console.error(
            `  could not discard lecture ${lectureId}: ${describe(deleted)}`,
          );
      }
      const userIds = [...new Set(members.map((member) => member.userId))];
      const runEmails = `${id}-%@example.com`;
      await withDatabase(async (pool) => {
        const segmentsLeft = await pool.query<{ count: number }>(
          "select count(*)::int as count from segments where lecture_id = any($1::uuid[])",
          [lectureIds],
        );
        await pool.query(
          "delete from rate_limits where exists (select 1 from unnest($1::text[]) u where key like '%' || u || '%')",
          [userIds],
        );
        await pool.query(
          "delete from auth_rate_limits where split_part(key, '|', 1) = any($1::text[]) or last_request >= $2",
          [[...deviceIps], startedAt],
        );
        const { rowCount } = await pool.query(
          "delete from users where id = any($1::uuid[]) or email like $2",
          [userIds, runEmails],
        );
        const { rows } = await pool.query<{
          users: number;
          sessions: number;
          classes: number;
          lectures: number;
          questions: number;
          doubts: number;
          practice: number;
          moments: number;
        }>(
          `select (select count(*)::int from users where name like $1 or email like $3) as users,
                  (select count(*)::int from auth_sessions where user_id = any($4::uuid[])) as sessions,
                  (select count(*)::int from classes where name like $1) as classes,
                  (select count(*)::int from lectures where id = any($2::uuid[])) as lectures,
                  (select count(*)::int from questions where lecture_id = any($2::uuid[]) or student_id = any($4::uuid[])) as questions,
                  (select count(*)::int from doubts where lecture_id = any($2::uuid[])) as doubts,
                  (select count(*)::int from practice_questions where lecture_id = any($2::uuid[])) as practice,
                  (select count(*)::int from key_moments where lecture_id = any($2::uuid[])) as moments`,
          [`${id}%`, lectureIds, runEmails, userIds],
        );
        const left = rows[0];
        const audioLeft = segmentsLeft.rows[0]?.count ?? 0;
        console.log(
          `✓ cleaned up: ${discarded}/${lectureIds.length} lecture(s) discarded with their audio (the rest already were), ${rowCount} user(s)\n` +
            `    left from this run: ${audioLeft} segment(s) with audio, ${left?.users} user(s), ${left?.sessions} session(s), ${left?.classes} class(es), ${left?.lectures} lecture(s), ` +
            `${left?.questions} question(s), ${left?.doubts} doubt(s), ${left?.practice} practice question(s), ${left?.moments} key moment(s)`,
        );
        if (audioLeft > 0) {
          console.error(
            `✗ ${audioLeft} segment(s) kept their audio: discarding through the API failed`,
          );
          process.exitCode = 1;
        }
        const rowsLeft = Object.values(left ?? {}).reduce(
          (sum, count) => sum + count,
          0,
        );
        if (rowsLeft > 0) {
          console.error(`✗ ${rowsLeft} row(s) from this run were left behind`);
          process.exitCode = 1;
        }
      });
    },
  };
  return run;
}

function createClient(
  cookie: string | null,
  ip: string,
  journal: Reply[],
): Client {
  async function request(
    route: string,
    init: RequestInit = {},
  ): Promise<Reply> {
    const headers = new Headers(init.headers);
    headers.set("x-forwarded-for", ip);
    if (init.method && init.method !== "GET") headers.set("origin", BASE_URL);
    if (cookie) headers.set("cookie", cookie);
    if (typeof init.body === "string")
      headers.set("content-type", "application/json");
    const response = await fetchWaitingOutAuthLimit(route, {
      ...init,
      headers,
    });
    const text = await response.text();
    const reply = {
      route,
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
    ip,
    request,
    call: async (schema, route, init) =>
      schema.parse(okBody(await request(route, init))),
  };
}

/** The `Cookie` request header that sends back every cookie a reply set. */
export function cookieOf(reply: Pick<Reply, "headers">): string {
  return reply.headers
    .getSetCookie()
    .map((header) => header.split(";")[0])
    .join("; ");
}

const MAX_AUTH_LIMIT_WAITS = 5;

/**
 * A proxy that overwrites `x-forwarded-for` (Vercel does) makes the whole run one client to Better Auth's sign-in
 * limits, so an auth request that is limited waits out the window the server names and goes again.
 */
async function fetchWaitingOutAuthLimit(
  route: string,
  init: RequestInit,
): Promise<Response> {
  for (let waits = 0; ; waits++) {
    const response = await fetch(`${BASE_URL}${route}`, init);
    const retryAfterSeconds = Number(response.headers.get("x-retry-after"));
    if (
      response.status !== 429 ||
      !route.startsWith(AUTH_ROUTES) ||
      waits === MAX_AUTH_LIMIT_WAITS
    )
      return response;
    await response.body?.cancel();
    await new Promise((resolve) =>
      setTimeout(resolve, (Math.max(retryAfterSeconds, 1) + 1) * 1000),
    );
  }
}

/**
 * Better Auth limits sign-ups and sign-ins per client IP, so each person signs in from their own device, as people do.
 * 198.18.0.0/15 is reserved for network testing (RFC 2544).
 */
function randomBenchmarkingIp(): string {
  const byte = (span: number) => Math.floor(Math.random() * span);
  return `198.${18 + byte(2)}.${byte(256)}.${1 + byte(254)}`;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** A new ask; sending the same init again is a retry of it. */
export function askRequest(
  text: string,
  contextLineId: string | null,
  followUpOf: string | null = null,
): RequestInit {
  return {
    method: "POST",
    body: JSON.stringify({
      requestId: randomUUID(),
      heardText: "",
      text,
      contextLineId,
      followUpOf,
    }),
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
    const { rowCount } = await pool.query("select 1 from users where id = $1", [
      userId,
    ]);
    return rowCount === 1;
  });
  expect(
    found,
    "DATABASE_URL is not the database the server at E2E_BASE_URL uses",
  );
}

export async function withDatabase<T>(
  query: (pool: Pool) => Promise<T>,
): Promise<T> {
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
    const { rows } = await pool.query<{ id: string }>(
      "select id from doubts where question_id = $1",
      [questionId],
    );
    return rows[0]?.id;
  });
  expect(
    id !== undefined,
    `no class doubt was created for question ${questionId}`,
  );
  return id;
}

export function step(label: string, detail = "") {
  console.log(detail ? `✓ ${label}\n    ${detail}` : `✓ ${label}`);
}

export function expect(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

/** Runs scenarios against one shared run, checks anonymity across every reply, and always deletes what they created. */
export async function runScenarios(
  scenarios: readonly ((run: Run) => Promise<void>)[],
): Promise<void> {
  const run = createRun();
  try {
    for (const scenario of scenarios) await scenario(run);
    const checked = run.assertNoStudentIdLeaks();
    const votesAndClears = checked.filter((reply) =>
      /\/(vote|cleared)$/.test(reply.label),
    ).length;
    step(
      "no reply leaks a student id",
      `${checked.length} replies checked, ${votesAndClears} of them vote or cleared`,
    );
  } catch (error) {
    console.error("✗", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  } finally {
    await run.cleanUp();
  }
}
