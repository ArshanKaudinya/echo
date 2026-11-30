import type { ActiveStorage } from "@/contracts/adapters";
import type { SessionSecretStatus } from "@/contracts/enums";
import type { AdapterStatus, DatabaseHealth, HealthResponse, SchemaStatus } from "@/contracts/health";
import type { DatabaseReachability } from "./probe-database";

interface ConfigurableAdapter {
  isConfigured(): boolean;
}

export interface HealthSources {
  probeDatabase(): Promise<DatabaseReachability>;
  probeSchema(): Promise<SchemaStatus>;
  activeStorage(): ActiveStorage;
  speechToText(): ConfigurableAdapter;
  languageModel(): ConfigurableAdapter;
  embeddings(): ConfigurableAdapter;
  sessionSecret(): SessionSecretStatus;
  oldestQueuedDeletionSeconds(): Promise<number | null>;
}

/** Never rejects: a source that throws is reported in its least healthy state. */
export async function buildHealth(sources: HealthSources): Promise<HealthResponse> {
  const [reachability, schema, oldestQueuedDeletionSeconds] = await Promise.all([
    probeOrDown(() => sources.probeDatabase()),
    probeOrUnknown(() => sources.probeSchema()),
    Promise.resolve()
      .then(() => sources.oldestQueuedDeletionSeconds())
      .catch((error: unknown) => {
        console.error("[health] storage deletion queue could not be read", error);
        return null;
      }),
  ]);
  const storage = readOr<ActiveStorage>(() => sources.activeStorage(), {
    kind: "local",
    warning: "The storage configuration could not be read.",
  });
  const adapters = {
    speechToText: adapterStatus(() => sources.speechToText()),
    languageModel: adapterStatus(() => sources.languageModel()),
    embeddings: adapterStatus(() => sources.embeddings()),
  };
  const database: DatabaseHealth =
    reachability.status === "connected" ? { ...reachability, schema } : reachability;
  const secret = readOr<SessionSecretStatus>(() => sources.sessionSecret(), "ephemeral");

  const ok =
    database.status === "connected" &&
    schema === "current" &&
    Object.values(adapters).every((status) => status === "configured") &&
    storage.warning === null &&
    secret === "configured";

  return {
    ok,
    database,
    storage: { active: storage.kind, warning: storage.warning, oldestQueuedDeletionSeconds },
    adapters,
    session: { secret },
  };
}

async function probeOrDown(probe: () => Promise<DatabaseReachability>): Promise<DatabaseReachability> {
  try {
    return await probe();
  } catch (error) {
    console.error("[health] database probe failed", error);
    return { status: "down", host: "unknown", error: "The database check failed unexpectedly." };
  }
}

async function probeOrUnknown(probe: () => Promise<SchemaStatus>): Promise<SchemaStatus> {
  try {
    return await probe();
  } catch (error) {
    console.error("[health] schema probe failed", error);
    return "unknown";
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
