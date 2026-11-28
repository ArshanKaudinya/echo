import { like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, getPool } from "@/db/client";
import { rateLimits } from "@/db/schema";
import { enforceRateLimit, RATE_LIMITS } from "./rate-limit";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("enforceRateLimit against a real database", () => {
  const subject = `test-${crypto.randomUUID()}`;

  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterEach(async () => {
    await getDb().delete(rateLimits).where(like(rateLimits.key, `%${subject}`));
  });

  afterAll(async () => {
    await getPool().end();
  });

  it("allows requests up to the limit and refuses the next one with 429", async () => {
    const { limit } = RATE_LIMITS.teacherModelCall;
    const allowed = [];
    for (let request = 0; request < limit; request++) allowed.push(await enforceRateLimit("teacherModelCall", subject));

    const refused = await enforceRateLimit("teacherModelCall", subject);

    expect(allowed.every((response) => response === null)).toBe(true);
    expect(refused?.status).toBe(429);
    expect(await refused?.json()).toMatchObject({ error: { code: "rate_limited" } });
  });

  it("counts each limit and subject separately", async () => {
    for (let request = 0; request < RATE_LIMITS.teacherModelCall.limit; request++) {
      await enforceRateLimit("teacherModelCall", subject);
    }

    expect(await enforceRateLimit("question", subject)).toBeNull();
    expect(await enforceRateLimit("teacherModelCall", `other-${subject}`)).toBeNull();
    await getDb().delete(rateLimits).where(like(rateLimits.key, `%other-${subject}`));
  });
});
