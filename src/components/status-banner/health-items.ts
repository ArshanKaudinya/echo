import type { AdapterStatus, DatabaseHealth, HealthResponse } from "@/contracts/health";

export interface HealthItem {
  label: string;
  detail: string;
  needsAttention: boolean;
}

const STORAGE_NAMES: Record<HealthResponse["storage"]["active"], string> = {
  local: "local disk",
  s3: "S3 bucket",
  vercel_blob: "Vercel Blob",
};

const ADAPTER_LABELS: Record<keyof HealthResponse["adapters"], string> = {
  speechToText: "Speech-to-text",
  languageModel: "Language model",
  embeddings: "Embeddings",
};

const ADAPTER_DETAILS: Record<AdapterStatus, string> = {
  configured: "ready",
  key_not_set: "key not set",
};

export function storageName(health: HealthResponse): string {
  return STORAGE_NAMES[health.storage.active];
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
      needsAttention: health.database.status !== "connected",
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
      return `connected to ${database.host}`;
    case "down":
      return `cannot reach ${database.host}: ${database.error}`;
    case "not_configured":
      return "DATABASE_URL not set";
  }
}
