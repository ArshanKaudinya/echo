import type { ActiveStorage } from "@/contracts/adapters";
import type { AdapterStatus, DatabaseHealth, HealthResponse } from "@/contracts/health";

export type SessionSecretStatus = HealthResponse["session"]["secret"];

interface ConfigurableAdapter {
  isConfigured(): boolean;
}

export interface HealthSources {
  probeDatabase(): Promise<DatabaseHealth>;
  activeStorage(): ActiveStorage;
  speechToText(): ConfigurableAdapter;
  languageModel(): ConfigurableAdapter;
  embeddings(): ConfigurableAdapter;
  sessionSecret(): SessionSecretStatus;
}

/** Never rejects: a source that throws is reported in its least healthy state. */
export async function buildHealth(sources: HealthSources): Promise<HealthResponse> {
  const database = await probeOrDown(() => sources.probeDatabase());
  const storage = readOr<ActiveStorage>(() => sources.activeStorage(), {
    kind: "local",
    warning: "The storage configuration could not be read.",
  });
  const adapters = {
    speechToText: adapterStatus(() => sources.speechToText()),
    languageModel: adapterStatus(() => sources.languageModel()),
    embeddings: adapterStatus(() => sources.embeddings()),
  };
  const secret = readOr<SessionSecretStatus>(() => sources.sessionSecret(), "ephemeral");

  const ok =
    database.status === "connected" &&
    Object.values(adapters).every((status) => status === "configured") &&
    storage.warning === null &&
    secret === "configured";

  return {
    ok,
    database,
    storage: { active: storage.kind, warning: storage.warning },
    adapters,
    session: { secret },
  };
}

async function probeOrDown(probe: () => Promise<DatabaseHealth>): Promise<DatabaseHealth> {
  try {
    return await probe();
  } catch (error) {
    console.error("[health] database probe failed", error);
    return { status: "down", host: "unknown", error: "The database check failed unexpectedly." };
  }
}

function adapterStatus(getAdapter: () => ConfigurableAdapter): AdapterStatus {
  const configured = readOr(() => getAdapter().isConfigured(), false);
  return configured ? "configured" : "key_not_set";
}

function readOr<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch (error) {
    console.error("[health] source failed", error);
    return fallback;
  }
}
