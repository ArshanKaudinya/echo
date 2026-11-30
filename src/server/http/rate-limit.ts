import "server-only";
import { sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { apiError } from "./api-error";

type RateLimitPolicy = { limit: number; windowMs: number };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Caps the routes that spend speech-to-text or language-model quota, so one client can't exhaust it for everyone, and
 * joining by code, so an account can't walk the code space.
 */
export const RATE_LIMITS = {
  /** Per student: tries at a class code, right or wrong. */
  classJoin: { limit: 10, windowMs: MINUTE_MS },
  question: { limit: 30, windowMs: MINUTE_MS },
  transcription: { limit: 30, windowMs: MINUTE_MS },
  /** Per teacher and lecture: a chunk every 30 s, plus retries and a resent backlog. */
  segmentUpload: { limit: 20, windowMs: MINUTE_MS },
  /** Per teacher: publishing, which embeds the lecture and then builds its glossary. */
  teacherModelCall: { limit: 10, windowMs: HOUR_MS },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitName = keyof typeof RATE_LIMITS;

const EXPIRED_WINDOW_SWEEP_CHANCE = 0.01;

/**
 * Counts one request against a fixed window. Resolves a 429 response when the subject is over the limit, otherwise
 * null. Fails open: a database problem never blocks a request here, the route reports it instead.
 */
export async function enforceRateLimit(
  name: RateLimitName,
  subject: string,
): Promise<Response | null> {
  return (await isWithinRateLimit(name, subject))
    ? null
    : apiError(
        429,
        "rate_limited",
        "Too many requests. Wait a minute and try again.",
      );
}

/** Counts one request, as `enforceRateLimit` does, for pages that answer an over-limit visitor with a page, not a 429. */
export async function isWithinRateLimit(
  name: RateLimitName,
  subject: string,
): Promise<boolean> {
  const { limit, windowMs } = RATE_LIMITS[name];
  try {
    const count = await countRequest(`${name}:${subject}`, windowMs);
    if (Math.random() < EXPIRED_WINDOW_SWEEP_CHANCE)
      await sweepExpiredWindows();
    return count <= limit;
  } catch (error) {
    console.error(
      `[rate-limit] couldn't count ${name}; allowing the request`,
      error,
    );
    return true;
  }
}

async function countRequest(key: string, windowMs: number): Promise<number> {
  const { rows } = await getDb().execute<{ count: number }>(sql`
    insert into rate_limits (key, window_start, count)
    values (${key}, to_timestamp(floor(extract(epoch from now()) * 1000 / ${windowMs}) * ${windowMs} / 1000.0), 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count
  `);
  return rows[0]?.count ?? 0;
}

async function sweepExpiredWindows(): Promise<void> {
  await getDb().execute(
    sql`delete from rate_limits where window_start < now() - interval '1 day'`,
  );
}
