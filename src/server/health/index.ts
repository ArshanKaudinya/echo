import "server-only";
import type { HealthResponse } from "@/contracts/health";
import { getPool } from "@/db/client";
import { getEmbeddings, getLanguageModel, getSpeechToText } from "@/server/adapters";
import { sessionSecretStatus } from "@/server/auth/session-secret";
import { activeStorageKind } from "@/server/storage";
import { buildHealth } from "./build-health";
import { probeDatabase } from "./probe-database";

/** Reads configuration at call time and pings the database; never rejects. */
export function checkHealth(): Promise<HealthResponse> {
  return buildHealth({
    probeDatabase: () => probeDatabase(process.env.DATABASE_URL, () => getPool().query("select 1")),
    activeStorage: activeStorageKind,
    speechToText: getSpeechToText,
    languageModel: getLanguageModel,
    embeddings: getEmbeddings,
    sessionSecret: sessionSecretStatus,
  });
}
