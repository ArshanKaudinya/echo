import "server-only";
import { asc, inArray, sql } from "drizzle-orm";
import type { AudioStorage } from "@/contracts/adapters";
import { getDb, type Database } from "@/db/client";
import { storageDeletions } from "@/db/schema";
import { getAudioStorage } from "@/server/storage";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

const DRAIN_BATCH_SIZE = 25;

/**
 * Queues stored objects for deletion. Called inside the transaction that removes the rows pointing at them, so an
 * object is queued exactly when nothing can reach it any more; storage itself is never called here.
 */
export async function enqueueStorageDeletions(
  db: Database | Transaction,
  paths: readonly string[],
): Promise<void> {
  if (paths.length === 0) return;
  await db
    .insert(storageDeletions)
    .values(paths.map((path) => ({ path })))
    .onConflictDoNothing();
}

export type DrainResult = { deleted: number; failed: number };

/**
 * Deletes one batch of queued objects, fewest failed attempts first so a stubborn object can't hold up newer ones.
 * A deleted object leaves the queue; a failure counts an attempt and waits for the next drain.
 */
export async function drainStorageDeletions(
  storage: AudioStorage = getAudioStorage(),
  batchSize: number = DRAIN_BATCH_SIZE,
): Promise<DrainResult> {
  const queued = await getDb()
    .select({ path: storageDeletions.path })
    .from(storageDeletions)
    .orderBy(asc(storageDeletions.attempts), asc(storageDeletions.createdAt))
    .limit(batchSize);
  const results = await Promise.allSettled(
    queued.map(({ path }) => storage.delete(path)),
  );

  const deleted: string[] = [];
  const failed: string[] = [];
  results.forEach((result, index) => {
    const path = queued[index]!.path;
    if (result.status === "fulfilled") deleted.push(path);
    else {
      failed.push(path);
      console.error(
        `[storage] couldn't delete queued audio ${path}`,
        result.reason,
      );
    }
  });

  if (deleted.length > 0)
    await getDb()
      .delete(storageDeletions)
      .where(inArray(storageDeletions.path, deleted));
  if (failed.length > 0) {
    await getDb()
      .update(storageDeletions)
      .set({ attempts: sql`${storageDeletions.attempts} + 1` })
      .where(inArray(storageDeletions.path, failed));
  }
  return { deleted: deleted.length, failed: failed.length };
}

/** For `after()`: a drain that fails is only logged, since the queue keeps every object for the next one. */
export async function drainStorageDeletionsInBackground(): Promise<void> {
  await drainStorageDeletions().catch((error: unknown) =>
    console.error("[storage] draining the deletion queue failed", error),
  );
}

/** How long the oldest queued object has waited, in whole seconds; null when nothing is queued. */
export async function oldestQueuedDeletionSeconds(): Promise<number | null> {
  const [oldest] = await getDb()
    .select({
      seconds: sql<
        number | null
      >`floor(extract(epoch from now() - min(${storageDeletions.createdAt})))::int`,
    })
    .from(storageDeletions);
  return oldest?.seconds ?? null;
}
