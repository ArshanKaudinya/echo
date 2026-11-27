import "server-only";
import { apiError } from "./api-error";

export function databaseUnavailable(scope: string, error: unknown): Response {
  console.error(`[${scope}] database request failed`, error);
  return apiError(503, "database_unavailable", "Echo can't reach its database right now. Please try again soon.");
}
