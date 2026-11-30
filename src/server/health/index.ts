import "server-only";
import type { HealthResponse } from "@/contracts/health";
import { getPool } from "@/db/client";
import {
  getEmbeddings,
  getLanguageModel,
  getSpeechToText,
} from "@/server/adapters";
import { sessionSecretStatus } from "@/server/auth/session-secret";
import { activeStorage } from "@/server/storage";
import { oldestQueuedDeletionSeconds } from "@/server/storage/deletion-queue";
import journal from "../../../drizzle/meta/_journal.json";
import { latestAppliedMigrationAt } from "./applied-migrations";
import { buildHealth } from "./build-health";
import { probeDatabase } from "./probe-database";
import { latestBundledMigrationAt, probeSchema } from "./probe-schema";

/** Reads configuration at call time, pings the database and compares its migrations with this build; never rejects. */
export function checkHealth(): Promise<HealthResponse> {
  return buildHealth({
    probeDatabase: () =>
      probeDatabase(process.env.DATABASE_URL, () =>
        getPool().query("select 1"),
      ),
    probeSchema: () =>
      probeSchema(latestBundledMigrationAt(journal), () =>
        latestAppliedMigrationAt(getPool()),
      ),
    activeStorage,
    speechToText: getSpeechToText,
    languageModel: getLanguageModel,
    embeddings: getEmbeddings,
    sessionSecret: sessionSecretStatus,
    oldestQueuedDeletionSeconds: () =>
      process.env.DATABASE_URL
        ? oldestQueuedDeletionSeconds()
        : Promise.resolve(null),
  });
}
