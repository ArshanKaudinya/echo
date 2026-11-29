import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import journal from "../../../drizzle/meta/_journal.json";
import { getPool } from "@/db/client";
import { latestAppliedMigrationAt } from "./applied-migrations";
import { latestBundledMigrationAt, probeSchema } from "./probe-schema";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

describe.skipIf(!testDatabaseUrl)("latestAppliedMigrationAt against a migrated database", () => {
  beforeEach(() => {
    vi.stubEnv("DATABASE_URL", testDatabaseUrl);
  });

  afterAll(async () => {
    await getPool().end();
  });

  it("reads the bundled journal's newest timestamp, which is how drizzle records the newest migration", async () => {
    const newestJournalEntry = journal.entries.at(-1)!;

    expect(await latestAppliedMigrationAt(getPool())).toBe(newestJournalEntry.when);
  });

  it("reports the migrated database as current for this build", async () => {
    const schema = await probeSchema(latestBundledMigrationAt(journal), () => latestAppliedMigrationAt(getPool()));

    expect(schema).toBe("current");
  });

  it("reports the database as behind a build that bundles a newer migration", async () => {
    const buildWithANewerMigration = latestBundledMigrationAt(journal) + 1;

    const schema = await probeSchema(buildWithANewerMigration, () => latestAppliedMigrationAt(getPool()));

    expect(schema).toBe("behind");
  });
});
