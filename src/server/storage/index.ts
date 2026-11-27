import "server-only";
import type { ActiveStorage, AudioStorage } from "@/contracts/adapters";
import type { StorageKind } from "@/contracts/enums";
import { readEnv } from "@/server/env";
import { createLocalAudioStorage } from "./local";
import { createS3AudioStorage, type S3Config } from "./s3";
import { createVercelBlobAudioStorage } from "./vercel-blob";

export { InvalidAudioKeyError } from "./keys";
export { UnsatisfiableRangeError } from "./ranges";

const DEFAULT_AUDIO_STORAGE_DIR = "./data/audio";

const S3_ENV_VARS = {
  endpoint: "S3_ENDPOINT",
  region: "S3_REGION",
  bucket: "S3_BUCKET",
  accessKeyId: "S3_ACCESS_KEY_ID",
  secretAccessKey: "S3_SECRET_ACCESS_KEY",
} as const satisfies Record<keyof S3Config, string>;

const STORAGE_NAMES: Record<StorageKind, string> = {
  local: "local storage",
  s3: "S3 storage",
  vercel_blob: "Vercel Blob storage",
};

const LOCAL_ON_VERCEL_WARNING =
  "Local disk does not persist on Vercel, so recorded audio would be lost. Connect a Vercel Blob store to the project.";

type StorageSelection =
  | { kind: "s3"; config: S3Config; warning: null }
  | { kind: "vercel_blob" | "local"; warning: string | null };

let cachedS3: { signature: string; storage: AudioStorage } | null = null;
let vercelBlobStorage: AudioStorage | null = null;

/** The app URL that streams a stored key through the authenticated audio route. */
export function audioUrl(key: string): string {
  return `/api/audio/${key}`;
}

export function activeStorageKind(): ActiveStorage {
  const { kind, warning } = selectStorage();
  return { kind, warning };
}

export function getAudioStorage(): AudioStorage {
  const selection = selectStorage();
  switch (selection.kind) {
    case "s3":
      return s3Storage(selection.config);
    case "vercel_blob":
      vercelBlobStorage ??= createVercelBlobAudioStorage();
      return vercelBlobStorage;
    case "local":
      return createLocalAudioStorage(readEnv("AUDIO_STORAGE_DIR") ?? DEFAULT_AUDIO_STORAGE_DIR);
  }
}

function selectStorage(): StorageSelection {
  const s3 = readS3Env();
  if (s3.config) return { kind: "s3", config: s3.config, warning: null };

  const kind = isVercelBlobConfigured() ? "vercel_blob" : "local";
  const s3IsPartial = s3.missing.length < Object.keys(S3_ENV_VARS).length;
  if (s3IsPartial) {
    return {
      kind,
      warning: `S3 storage is partially configured (missing ${s3.missing.join(", ")}); using ${STORAGE_NAMES[kind]} instead.`,
    };
  }
  if (kind === "local" && readEnv("VERCEL")) return { kind, warning: LOCAL_ON_VERCEL_WARNING };
  return { kind, warning: null };
}

/** Mirrors the credential order of @vercel/blob: OIDC paired with a store id, then a read-write token. */
function isVercelBlobConfigured(): boolean {
  const hasOidc = readEnv("VERCEL_OIDC_TOKEN") !== undefined && readEnv("BLOB_STORE_ID") !== undefined;
  return hasOidc || readEnv("BLOB_READ_WRITE_TOKEN") !== undefined;
}

function readS3Env(): { config: S3Config; missing: [] } | { config: null; missing: string[] } {
  const endpoint = readEnv(S3_ENV_VARS.endpoint);
  const region = readEnv(S3_ENV_VARS.region);
  const bucket = readEnv(S3_ENV_VARS.bucket);
  const accessKeyId = readEnv(S3_ENV_VARS.accessKeyId);
  const secretAccessKey = readEnv(S3_ENV_VARS.secretAccessKey);
  if (endpoint && region && bucket && accessKeyId && secretAccessKey) {
    return { config: { endpoint, region, bucket, accessKeyId, secretAccessKey }, missing: [] };
  }
  const missing = Object.values(S3_ENV_VARS).filter((name) => readEnv(name) === undefined);
  return { config: null, missing };
}

function s3Storage(config: S3Config): AudioStorage {
  const signature = JSON.stringify(config);
  if (cachedS3?.signature !== signature) {
    cachedS3 = { signature, storage: createS3AudioStorage(config) };
  }
  return cachedS3.storage;
}
