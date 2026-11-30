import { afterEach, describe, expect, it, vi } from "vitest";
import { buildHealth, type HealthSources } from "./build-health";

const configured = { isConfigured: () => true };
const keyNotSet = { isConfigured: () => false };

function allConfiguredSources(): HealthSources {
  return {
    probeDatabase: async () => ({ status: "connected", host: "db" }),
    probeSchema: async () => "current",
    activeStorage: () => ({ kind: "s3", warning: null }),
    speechToText: () => configured,
    languageModel: () => configured,
    embeddings: () => configured,
    sessionSecret: () => "configured",
    oldestQueuedDeletionSeconds: async () => null,
  };
}

describe("buildHealth", () => {
  it("reports how long the oldest queued audio deletion has waited, without marking Echo unhealthy", async () => {
    const health = await buildHealth({ ...allConfiguredSources(), oldestQueuedDeletionSeconds: async () => 7_200 });

    expect(health.storage.oldestQueuedDeletionSeconds).toBe(7_200);
    expect(health.ok).toBe(true);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("is ok when the database is connected and everything is configured", async () => {
    const health = await buildHealth(allConfiguredSources());

    expect(health).toEqual({
      ok: true,
      database: { status: "connected", host: "db", schema: "current" },
      storage: { active: "s3", warning: null, oldestQueuedDeletionSeconds: null },
      adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
      session: { secret: "configured" },
    });
  });

  it("reports key_not_set for each adapter without a key and is not ok", async () => {
    const health = await buildHealth({
      ...allConfiguredSources(),
      speechToText: () => keyNotSet,
      embeddings: () => keyNotSet,
    });

    expect(health.ok).toBe(false);
    expect(health.adapters).toEqual({
      speechToText: "key_not_set",
      languageModel: "configured",
      embeddings: "key_not_set",
    });
  });

  it("is not ok when the database's migrations are behind this build", async () => {
    const health = await buildHealth({ ...allConfiguredSources(), probeSchema: async () => "behind" });

    expect(health.ok).toBe(false);
    expect(health.database).toEqual({ status: "connected", host: "db", schema: "behind" });
  });

  it("is not ok when the database's migrations cannot be read", async () => {
    const health = await buildHealth({ ...allConfiguredSources(), probeSchema: async () => "unknown" });

    expect(health.ok).toBe(false);
  });

  it("is not ok when the schema probe throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const health = await buildHealth({
      ...allConfiguredSources(),
      probeSchema: async () => {
        throw new Error("permission denied for schema drizzle");
      },
    });

    expect(health.ok).toBe(false);
    expect(health.database).toEqual({ status: "connected", host: "db", schema: "unknown" });
  });

  it("is not ok when the database is not configured", async () => {
    const health = await buildHealth({
      ...allConfiguredSources(),
      probeDatabase: async () => ({ status: "not_configured" }),
    });

    expect(health.ok).toBe(false);
    expect(health.database).toEqual({ status: "not_configured" });
  });

  it("passes a down database through and is not ok", async () => {
    const health = await buildHealth({
      ...allConfiguredSources(),
      probeDatabase: async () => ({ status: "down", host: "db", error: "ECONNREFUSED" }),
    });

    expect(health.ok).toBe(false);
    expect(health.database).toEqual({ status: "down", host: "db", error: "ECONNREFUSED" });
  });

  it("surfaces the warning and is not ok when S3 is only partly configured", async () => {
    const warning = "S3_BUCKET and S3_SECRET_ACCESS_KEY are not set; using local storage.";
    const health = await buildHealth({
      ...allConfiguredSources(),
      activeStorage: () => ({ kind: "local", warning }),
    });

    expect(health.ok).toBe(false);
    expect(health.storage).toEqual({ active: "local", warning, oldestQueuedDeletionSeconds: null });
  });

  it("is ok with local storage when no S3 variable is set", async () => {
    const health = await buildHealth({
      ...allConfiguredSources(),
      activeStorage: () => ({ kind: "local", warning: null }),
    });

    expect(health.ok).toBe(true);
    expect(health.storage).toEqual({ active: "local", warning: null, oldestQueuedDeletionSeconds: null });
  });

  it("is not ok when the session secret is ephemeral", async () => {
    const health = await buildHealth({ ...allConfiguredSources(), sessionSecret: () => "ephemeral" });

    expect(health.ok).toBe(false);
    expect(health.session).toEqual({ secret: "ephemeral" });
  });

  it("resolves with the least healthy state when sources throw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const explode = () => {
      throw new Error("boom postgres://echo:hunter2@db/echo");
    };

    const health = await buildHealth({
      probeDatabase: explode,
      probeSchema: explode,
      activeStorage: explode,
      speechToText: explode,
      languageModel: () => ({ isConfigured: explode }),
      embeddings: () => configured,
      sessionSecret: explode,
      oldestQueuedDeletionSeconds: explode,
    });

    expect(health.ok).toBe(false);
    expect(health.database).toMatchObject({ status: "down" });
    expect(health.storage.warning).not.toBeNull();
    expect(health.adapters).toEqual({
      speechToText: "key_not_set",
      languageModel: "key_not_set",
      embeddings: "configured",
    });
    expect(health.session.secret).toBe("ephemeral");
    expect(JSON.stringify(health)).not.toContain("hunter2");
  });
});
