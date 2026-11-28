import { z } from "zod";

export const Id = z.uuid();
export const IsoDateTime = z.iso.datetime({ offset: true });

export const API_ERROR_CODES = [
  "invalid_request",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "database_unavailable",
  "key_not_set",
  "provider_error",
  "rate_limited",
  "internal",
] as const;
export const ApiErrorCode = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof ApiErrorCode>;

export const ApiError = z.object({
  error: z.object({
    code: ApiErrorCode,
    message: z.string(),
  }),
});
export type ApiError = z.infer<typeof ApiError>;
