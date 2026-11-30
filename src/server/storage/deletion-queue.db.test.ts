import { inArray } from "drizzle-orm";
import type { PoolClient } from "pg";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AudioStorage } from "@/contracts/adapters";
import { getDb, getPool } from "@/db/client";
import { storageDeletions } from "@/db/schema";
import { drainStorageDeletions, enqueueStorageDeletions } from "./deletion-queue";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/** Serializes the test files that drain the shared deletion queue, so one file's drain never touches another's rows mid-test. */
const DELETION_QUEUE_TEST_LOCK = 74_610;

describe.skipIf(!testDatabaseUrl)("the storage deletion queue against a real database", () => {
  const testPaths: string[] = [];
  let queueLock: PoolClient;

  beforeEach(async () => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
    queueLock = await getPool().connect();
    await queueLock.query("select pg_advisory_lock($1)", [DELETION_QUEUE_TEST_LOCK]);
  });

  afterEach(async () => {
    await getDb().delete(storageDeletions).where(inArray(storageDeletions.path, testPaths.splice(0)));
    await queueLock.query("select pg_advisory_unlock($1)", [DELETION_QUEUE_TEST_LOCK]);
    queueLock.release();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await getPool().end();
  });

  function newPath(): string {
    const path = `lectures/${crypto.randomUUID()}/0000.webm`;
    testPaths.push(path);
    return path;
  }

  /** Deletes this test's objects; anything else in the shared queue is someone else's and is refused. */
  function recordingStorage({ fails }: { fails: boolean }): AudioStorage & { deleted: string[] } {
    const deleted: string[] = [];
    return {
      kind: "local",
      deleted,
      save: vi.fn(),
      read: vi.fn(),
      async delete(key) {
        if (!testPaths.includes(key)) throw new Error(`${key} belongs to another test`);
        if (fails) throw new Error("Storage is unreachable.");
        deleted.push(key);
      },
    };
  }

  function queued(paths: string[]) {
    return getDb()
      .select({ path: storageDeletions.path, attempts: storageDeletions.attempts })
      .from(storageDeletions)
      .where(inArray(storageDeletions.path, paths))
      .orderBy(storageDeletions.path);
  }

  it("queues paths only when the caller's transaction commits, once each", async () => {
    const kept = newPath();
    const rolledBack = newPath();

    await getDb().transaction(async (tx) => {
      await enqueueStorageDeletions(tx, [kept]);
      await enqueueStorageDeletions(tx, [kept]);
    });
    await getDb()
      .transaction(async (tx) => {
        await enqueueStorageDeletions(tx, [rolledBack]);
        throw new Error("The rows weren't deleted after all.");
      })
      .catch(() => undefined);

    expect(await queued([kept, rolledBack])).toEqual([{ path: kept, attempts: 0 }]);
  });

  it("deletes one batch, fewest failed attempts first and then oldest first, and forgets what it deleted", async () => {
    const oldest = newPath();
    const older = newPath();
    const stubborn = newPath();
    await getDb()
      .insert(storageDeletions)
      .values([
        { path: stubborn, attempts: 3, createdAt: new Date("1999-01-01T00:00:00Z") },
        { path: oldest, attempts: 0, createdAt: new Date("2000-01-01T00:00:00Z") },
        { path: older, attempts: 0, createdAt: new Date("2000-01-02T00:00:00Z") },
      ]);
    const storage = recordingStorage({ fails: false });

    const result = await drainStorageDeletions(storage, 2);

    expect(result).toEqual({ deleted: 2, failed: 0 });
    expect(storage.deleted.sort()).toEqual([oldest, older].sort());
    expect(await queued([oldest, older, stubborn])).toEqual([{ path: stubborn, attempts: 3 }]);
  });

  it("keeps an object it couldn't delete queued, one attempt further on", async () => {
    const path = newPath();
    await getDb().insert(storageDeletions).values({ path, attempts: 0, createdAt: new Date("2000-01-01T00:00:00Z") });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const result = await drainStorageDeletions(recordingStorage({ fails: true }), 1);

    expect(result).toEqual({ deleted: 0, failed: 1 });
    expect(await queued([path])).toEqual([{ path, attempts: 1 }]);
  });
});
