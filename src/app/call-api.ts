import type { z } from "zod";
import { ApiError, type ApiErrorCode } from "@/contracts/common";

/** `status` is null when the request never reached Echo, e.g. while offline. */
export type ApiFailure = { status: number | null; code: ApiErrorCode | null; message: string };

export type ApiCall<T> = { ok: true; data: T } | { ok: false; failure: ApiFailure };

const UNREACHABLE = "Couldn't reach Echo. Check your connection and try again.";
const UNEXPECTED = "Echo sent a reply it didn't understand. Please try again.";

const SIGN_IN_URL = "/api/session";
const SESSION_EXPIRED_PATH = "/?expired=1";

/**
 * What an expired session does: "sign_in" sends the browser back to sign-in with a full page load, which drops every page
 * cached for the old session; "report" only returns the 401, for callers that must keep the page (the recorder).
 */
export type SessionExpiryHandling = "sign_in" | "report";

/** The one way the browser calls Echo's API. Never throws: network failures, error replies and malformed bodies all come back as `ok: false`. */
export async function callApi<T>(
  url: string,
  init: RequestInit,
  schema: z.ZodType<T>,
  onSessionExpiry: SessionExpiryHandling = "sign_in",
): Promise<ApiCall<T>> {
  const response = await fetch(url, init).catch(() => null);
  if (!response) return failed(null, null, UNREACHABLE);

  const body: unknown = response.status === 204 ? null : await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = ApiError.safeParse(body);
    if (onSessionExpiry === "sign_in" && error.success && isSessionExpiry(url, response.status, error.data.error.code)) {
      window.location.assign(new URL(SESSION_EXPIRED_PATH, window.location.origin));
    }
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

function isSessionExpiry(url: string, status: number, code: ApiErrorCode): boolean {
  return status === 401 && code === "unauthenticated" && url !== SIGN_IN_URL;
}

function failed(status: number | null, code: ApiErrorCode | null, message: string): ApiCall<never> {
  return { ok: false, failure: { status, code, message } };
}
