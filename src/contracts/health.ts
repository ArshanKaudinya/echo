import { z } from "zod";
import { SESSION_SECRET_STATUSES, STORAGE_KINDS } from "./enums";

export const ADAPTER_STATUSES = ["configured", "key_not_set"] as const;
export const AdapterStatus = z.enum(ADAPTER_STATUSES);
export type AdapterStatus = z.infer<typeof AdapterStatus>;

export const DatabaseHealth = z.discriminatedUnion("status", [
  z.object({ status: z.literal("connected"), host: z.string() }),
  z.object({ status: z.literal("down"), host: z.string(), error: z.string() }),
  z.object({ status: z.literal("not_configured") }),
]);
export type DatabaseHealth = z.infer<typeof DatabaseHealth>;

/** GET /api/health — always 200 so the UI can render it; `ok` is false when anything needs attention. */
export const HealthResponse = z.object({
  ok: z.boolean(),
  database: DatabaseHealth,
  storage: z.object({
    active: z.enum(STORAGE_KINDS),
    warning: z.string().nullable(),
  }),
  adapters: z.object({
    speechToText: AdapterStatus,
    languageModel: AdapterStatus,
    embeddings: AdapterStatus,
  }),
  session: z.object({
    secret: z.enum(SESSION_SECRET_STATUSES),
  }),
});
export type HealthResponse = z.infer<typeof HealthResponse>;
