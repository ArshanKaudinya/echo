import type { SchemaStatus } from "@/contracts/health";
import { withTimeout } from "./with-timeout";

export const SCHEMA_PROBE_TIMEOUT_MS = 3_000;

const UNDEFINED_TABLE = "42P01";
const INVALID_SCHEMA_NAME = "3F000";

export interface MigrationJournal {
  entries: readonly { when: number }[];
}

export function latestBundledMigrationAt(journal: MigrationJournal): number {
  return Math.max(...journal.entries.map((entry) => entry.when));
}

/** Drizzle records each applied migration with its journal `when` as `created_at`. */
export async function probeSchema(
  bundledLatestAt: number,
  readAppliedLatestAt: () => Promise<number | null>,
  timeoutMs: number = SCHEMA_PROBE_TIMEOUT_MS,
): Promise<SchemaStatus> {
  try {
    const appliedLatestAt = await withTimeout(readAppliedLatestAt, timeoutMs);
    return appliedLatestAt !== null && appliedLatestAt >= bundledLatestAt ? "current" : "behind";
  } catch (error) {
    return isMissingMigrationsTable(error) ? "behind" : "unknown";
  }
}

function isMissingMigrationsTable(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === UNDEFINED_TABLE || code === INVALID_SCHEMA_NAME;
}
