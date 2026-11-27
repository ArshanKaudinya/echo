import "server-only";
import type { ApiError, ApiErrorCode } from "@/contracts/common";

export function apiError(status: number, code: ApiErrorCode, message: string): Response {
  return Response.json({ error: { code, message } } satisfies ApiError, { status });
}
