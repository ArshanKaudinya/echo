import { STORAGE_KIND_NAMES } from "@/contracts/enums";
import type { AdapterStatus, DatabaseHealth, HealthResponse } from "@/contracts/health";

export interface HealthItem {
  label: string;
  detail: string;
  needsAttention: boolean;
}

const ADAPTER_LABELS: Record<keyof HealthResponse["adapters"], string> = {
  speechToText: "Speech-to-text",
  languageModel: "Language model",
  embeddings: "Embeddings",
};

const ADAPTER_DETAILS: Record<AdapterStatus, string> = {
  configured: "ready",
  key_not_set: "key not set",
};

function storageName(health: HealthResponse): string {
  return STORAGE_KIND_NAMES[health.storage.active];
}

export function healthItems(health: HealthResponse): HealthItem[] {
  const adapterItems = (Object.keys(ADAPTER_LABELS) as (keyof HealthResponse["adapters"])[]).map((adapter) => ({
    label: ADAPTER_LABELS[adapter],
    detail: ADAPTER_DETAILS[health.adapters[adapter]],
    needsAttention: health.adapters[adapter] !== "configured",
  }));

  return [
    {
      label: "Database",
      detail: databaseDetail(health.database),
      needsAttention: health.database.status !== "connected" || health.database.schema !== "current",
    },
    {
      label: "Audio storage",
      detail: [storageName(health), health.storage.warning].filter(Boolean).join(". "),
      needsAttention: health.storage.warning !== null,
    },
    ...adapterItems,
    {
      label: "Session secret",
      detail: health.session.secret === "configured" ? "set" : "not set, so everyone is signed out on restart",
      needsAttention: health.session.secret !== "configured",
    },
  ];
}

function databaseDetail(database: DatabaseHealth): string {
  switch (database.status) {
    case "connected":
      return {
        current: `connected to ${database.host}`,
        behind: `connected to ${database.host}, but its migrations are behind this build`,
        unknown: `connected to ${database.host}, but its migrations couldn't be checked`,
      }[database.schema];
    case "down":
      return `cannot reach ${database.host}: ${database.error}`;
    case "not_configured":
      return "DATABASE_URL not set";
  }
}
