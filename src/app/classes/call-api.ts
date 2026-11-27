import type { z } from "zod";
import { ApiError, type ApiErrorCode } from "@/contracts/common";

export type ApiCall<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; code: ApiErrorCode | null; message: string };

const UNREACHABLE = "Couldn't reach Echo. Check your connection and try again.";
const UNEXPECTED = "Echo sent a reply it didn't understand. Please try again.";

/** Never throws: network failures, error replies and malformed bodies all come back as `ok: false`. */
export async function callApi<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<ApiCall<T>> {
  const response = await fetch(url, init).catch(() => null);
  if (!response) return { ok: false, status: null, code: null, message: UNREACHABLE };

  const body: unknown = response.status === 204 ? null : await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = ApiError.safeParse(body);
    return error.success
      ? { ok: false, status: response.status, code: error.data.error.code, message: error.data.error.message }
      : { ok: false, status: response.status, code: null, message: UNEXPECTED };
  }

  const parsed = schema.safeParse(body);
  return parsed.success
    ? { ok: true, data: parsed.data }
    : { ok: false, status: response.status, code: null, message: UNEXPECTED };
}

export function jsonPost(body: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}
