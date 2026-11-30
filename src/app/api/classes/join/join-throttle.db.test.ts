import { eq, inArray } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { getDb, getPool } from "@/db/client";
import { classes, memberships, rateLimits, users } from "@/db/schema";
import { getSession } from "@/server/auth/session";
import { POST as joinClass } from "./route";

vi.mock("@/server/auth/session", () => ({ getSession: vi.fn() }));

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

const MINUTE_MS = 60_000;
const ROOM_BEFORE_NEXT_WINDOW_MS = 5_000;

describe.skipIf(!testDatabaseUrl)("POST /api/classes/join throttling against a real database", () => {
  const createdUserIds: string[] = [];

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    const userIds = createdUserIds.splice(0);
    await getDb()
      .delete(rateLimits)
      .where(inArray(rateLimits.key, userIds.map((userId) => `classJoin:${userId}`)));
    await getDb().delete(users).where(inArray(users.id, userIds));
  });

  afterAll(async () => {
    await getPool().end();
  });

  async function createUser(name: string, role: SessionUser["role"]): Promise<SessionUser> {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    createdUserIds.push(row!.id);
    return { userId: row!.id, name, role };
  }

  function join(code: string) {
    return joinClass(new Request("http://echo.test", { method: "POST", body: JSON.stringify({ code }) }));
  }

  /** The limit counts per wall-clock minute, so the eleven tries must not straddle a minute boundary. */
  async function startWellInsideAMinute() {
    const intoMinute = Date.now() % MINUTE_MS;
    if (intoMinute > MINUTE_MS - ROOM_BEFORE_NEXT_WINDOW_MS) {
      await new Promise((resolve) => setTimeout(resolve, MINUTE_MS - intoMinute + 200));
    }
  }

  it("answers the eleventh try in a minute with 429, even with the right code, and joins nothing", async () => {
    const teacher = await createUser("Mrs Iyer", "teacher");
    const code = crypto.randomUUID().replaceAll("-", "").slice(0, 6).toUpperCase();
    const [physics] = await getDb()
      .insert(classes)
      .values({ name: "Physics", code, teacherId: teacher.userId })
      .returning({ id: classes.id });
    const riya = await createUser("Riya", "student");
    vi.mocked(getSession).mockResolvedValue(riya);
    await startWellInsideAMinute();

    const guesses = [];
    for (let attempt = 0; attempt < 10; attempt++) guesses.push((await join("ZZZZZ9")).status);
    const eleventh = await join(code);

    expect(guesses).toEqual(Array(10).fill(404));
    expect(eleventh.status).toBe(429);
    expect(await eleventh.json()).toMatchObject({ error: { code: "rate_limited" } });
    expect(await getDb().select().from(memberships).where(eq(memberships.classId, physics!.id))).toEqual([]);
  }, 15_000);

  it("doesn't count a malformed code against the limit", async () => {
    const riya = await createUser("Riya", "student");
    vi.mocked(getSession).mockResolvedValue(riya);
    await startWellInsideAMinute();

    for (let attempt = 0; attempt < 11; attempt++) await join("no");
    const wellFormed = await join("ZZZZZ9");

    expect(wellFormed.status).toBe(404);
  }, 15_000);
});
