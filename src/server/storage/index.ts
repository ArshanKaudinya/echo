import "server-only";
import type { ActiveStorage, AudioStorage } from "@/contracts/adapters";
import { readEnv } from "@/server/env";
import { createLocalAudioStorage } from "./local";
import { createS3AudioStorage, type S3Config } from "./s3";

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

let cachedS3: { signature: string; storage: AudioStorage } | null = null;

export function activeStorageKind(): ActiveStorage {
  const missing = missingS3EnvVars();
  if (missing.length === 0) return { kind: "s3", warning: null };
  if (missing.length === Object.keys(S3_ENV_VARS).length) return { kind: "local", warning: null };
  return {
    kind: "local",
    warning: `S3 storage is partially configured (missing ${missing.join(", ")}); using local storage instead.`,
  };
}

export function getAudioStorage(): AudioStorage {
  const config = readS3Config();
  if (!config) return createLocalAudioStorage(readEnv("AUDIO_STORAGE_DIR") ?? DEFAULT_AUDIO_STORAGE_DIR);

  const signature = JSON.stringify(config);
  if (cachedS3?.signature !== signature) {
    cachedS3 = { signature, storage: createS3AudioStorage(config) };
  }
  return cachedS3.storage;
}

function missingS3EnvVars(): string[] {
  return Object.values(S3_ENV_VARS).filter((name) => readEnv(name) === undefined);
}

function readS3Config(): S3Config | null {
  const endpoint = readEnv(S3_ENV_VARS.endpoint);
  const region = readEnv(S3_ENV_VARS.region);
  const bucket = readEnv(S3_ENV_VARS.bucket);
  const accessKeyId = readEnv(S3_ENV_VARS.accessKeyId);
  const secretAccessKey = readEnv(S3_ENV_VARS.secretAccessKey);
  if (!endpoint || !region || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { endpoint, region, bucket, accessKeyId, secretAccessKey };
}
