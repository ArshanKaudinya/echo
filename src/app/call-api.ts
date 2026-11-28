import type { z } from "zod";
import { ApiError, type ApiErrorCode } from "@/contracts/common";

/** `status` is null when the request never reached Echo, e.g. while offline. */
export type ApiFailure = { status: number | null; code: ApiErrorCode | null; message: string };

export type ApiCall<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

const UNREACHABLE = "Couldn't reach Echo. Check your connection and try again.";
const UNEXPECTED = "Echo sent a reply it didn't understand. Please try again.";

/** The one way the browser calls Echo's API. Never throws: network failures, error replies and malformed bodies all come back as `ok: false`. */
export async function callApi<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<ApiCall<T>> {
  const response = await fetch(url, init).catch(() => null);
  if (!response) return failed(null, null, UNREACHABLE);

  const body: unknown = response.status === 204 ? null : await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = ApiError.safeParse(body);
    return error.success
      ? failed(response.status, error.data.error.code, error.data.error.message)
      : failed(response.status, null, UNEXPECTED);
  }

  const parsed = schema.safeParse(body);
  return parsed.success ? { ok: true, data: parsed.data } : failed(response.status, null, UNEXPECTED);
}

export function isOffline(failure: ApiFailure): boolean {
  return failure.status === null;
}

export function jsonPost(body: unknown): RequestInit {
  return jsonRequest("POST", body);
}

export function jsonRequest(method: "POST" | "PUT" | "PATCH", body: unknown): RequestInit {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

function failed(status: number | null, code: ApiErrorCode | null, message: string): ApiCall<never> {
  return { ok: false, failure: { status, code, message } };
}
