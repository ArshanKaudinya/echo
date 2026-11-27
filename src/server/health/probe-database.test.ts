import { describe, expect, it } from "vitest";
import { probeDatabase } from "./probe-database";

describe("probeDatabase", () => {
  it("reports not_configured without querying when DATABASE_URL is empty", async () => {
    let queried = false;
    const selectOne = async () => {
      queried = true;
    };

    expect(await probeDatabase("", selectOne)).toEqual({ status: "not_configured" });
    expect(await probeDatabase(undefined, selectOne)).toEqual({ status: "not_configured" });
    expect(queried).toBe(false);
  });

  it("reports connected with the hostname only", async () => {
    const health = await probeDatabase(
      "postgres://echo:hunter2-secret@ep-quiet-sun.ap-south-1.aws.neon.tech/echo?sslmode=require",
      async () => ({ rows: [{ "?column?": 1 }] }),
    );

    expect(health).toEqual({ status: "connected", host: "ep-quiet-sun.ap-south-1.aws.neon.tech" });
  });

  it("reports down with an error message free of the password", async () => {
    const connectionString = "postgres://echo:hunter2%40secret@db.internal:5432/echo";
    const failingQuery = async () => {
      throw new Error(
        `connect failed for postgres://echo:hunter2%40secret@db.internal:5432/echo (password "hunter2@secret")`,
      );
    };

    const health = await probeDatabase(connectionString, failingQuery);

    expect(health.status).toBe("down");
    if (health.status !== "down") return;
    expect(health.host).toBe("db.internal");
    expect(health.error).not.toContain("hunter2");
    expect(health.error).toContain("db.internal");
  });

  it("uses the error code when the driver throws an error without a message", async () => {
    const refused = Object.assign(new AggregateError([], ""), { code: "ECONNREFUSED" });

    const health = await probeDatabase("postgres://echo:pw@localhost:5432/echo", async () => {
      throw refused;
    });

    expect(health).toEqual({ status: "down", host: "localhost", error: "ECONNREFUSED" });
  });

  it("reports down when the database does not answer in time", async () => {
    const neverAnswers = () => new Promise<never>(() => {});

    const health = await probeDatabase("postgres://echo:pw@slow.example.com/echo", neverAnswers, 10);

    expect(health).toEqual({ status: "down", host: "slow.example.com", error: "no response within 10 ms" });
  });
});
