import { describe, expect, it } from "vitest";
import { latestBundledMigrationAt, probeSchema } from "./probe-schema";

describe("latestBundledMigrationAt", () => {
  it("is the newest journal entry's timestamp", () => {
    const journal = { entries: [{ when: 1795766102765 }, { when: 1795956070013 }, { when: 1795956069578 }] };

    expect(latestBundledMigrationAt(journal)).toBe(1795956070013);
  });
});

describe("probeSchema", () => {
  it("is current when the newest applied migration is the newest bundled one", async () => {
    expect(await probeSchema(1795956070013, async () => 1795956070013)).toBe("current");
  });

  it("is current when the database has a migration newer than this build", async () => {
    expect(await probeSchema(1795956070013, async () => 1796000000000)).toBe("current");
  });

  it("is behind when the newest applied migration is older than the newest bundled one", async () => {
    expect(await probeSchema(1795956070013, async () => 1795956069578)).toBe("behind");
  });

  it("is behind when no migration has been applied", async () => {
    expect(await probeSchema(1795956070013, async () => null)).toBe("behind");
  });

  it("is behind when the migrations table does not exist", async () => {
    const undefinedTable = Object.assign(new Error('relation "drizzle.__drizzle_migrations" does not exist'), {
      code: "42P01",
    });

    expect(
      await probeSchema(1795956070013, async () => {
        throw undefinedTable;
      }),
    ).toBe("behind");
  });

  it("is behind when the drizzle schema does not exist", async () => {
    const invalidSchema = Object.assign(new Error('schema "drizzle" does not exist'), { code: "3F000" });

    expect(
      await probeSchema(1795956070013, async () => {
        throw invalidSchema;
      }),
    ).toBe("behind");
  });

  it("is unknown when the migrations cannot be read for another reason", async () => {
    const permissionDenied = Object.assign(new Error("permission denied for schema drizzle"), { code: "42501" });

    expect(
      await probeSchema(1795956070013, async () => {
        throw permissionDenied;
      }),
    ).toBe("unknown");
  });

  it("is unknown when the database does not answer in time", async () => {
    const neverAnswers = () => new Promise<never>(() => {});

    expect(await probeSchema(1795956070013, neverAnswers, 10)).toBe("unknown");
  });
});
