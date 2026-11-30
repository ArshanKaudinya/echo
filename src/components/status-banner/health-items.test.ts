import { describe, expect, it } from "vitest";
import type { HealthResponse } from "@/contracts/health";
import { healthItems } from "./health-items";

describe("healthItems", () => {
  it("flags a missing key and an unset database while listing the rest as working", () => {
    const health: HealthResponse = {
      ok: false,
      database: { status: "not_configured" },
      storage: { active: "local", warning: null , oldestQueuedDeletionSeconds: null },
      adapters: { speechToText: "key_not_set", languageModel: "configured", embeddings: "configured" },
      session: { secret: "configured" },
    };

    expect(healthItems(health)).toEqual([
      { label: "Database", detail: "DATABASE_URL not set", needsAttention: true },
      { label: "Audio storage", detail: "local disk", needsAttention: false },
      { label: "Speech-to-text", detail: "key not set", needsAttention: true },
      { label: "Language model", detail: "ready", needsAttention: false },
      { label: "Embeddings", detail: "ready", needsAttention: false },
      { label: "Session secret", detail: "set", needsAttention: false },
    ]);
  });

  it("flags a connected database whose migrations are behind this build", () => {
    const health: HealthResponse = {
      ok: false,
      database: { status: "connected", host: "db", schema: "behind" },
      storage: { active: "local", warning: null , oldestQueuedDeletionSeconds: null },
      adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
      session: { secret: "configured" },
    };

    expect(healthItems(health).filter((item) => item.needsAttention)).toEqual([
      {
        label: "Database",
        detail: "connected to db, but its migrations are behind this build",
        needsAttention: true,
      },
    ]);
  });

  it("shows the database error and the storage warning", () => {
    const health: HealthResponse = {
      ok: false,
      database: { status: "down", host: "db", error: "ECONNREFUSED" },
      storage: { active: "local", warning: "S3_BUCKET is not set; using local storage." , oldestQueuedDeletionSeconds: null },
      adapters: { speechToText: "configured", languageModel: "configured", embeddings: "configured" },
      session: { secret: "ephemeral" },
    };

    const flagged = healthItems(health).filter((item) => item.needsAttention);

    expect(flagged).toEqual([
      { label: "Database", detail: "cannot reach db: ECONNREFUSED", needsAttention: true },
      {
        label: "Audio storage",
        detail: "local disk. S3_BUCKET is not set; using local storage.",
        needsAttention: true,
      },
      { label: "Session secret", detail: "not set, so everyone is signed out on restart", needsAttention: true },
    ]);
  });
});
