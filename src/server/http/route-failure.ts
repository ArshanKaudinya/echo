import "server-only";
import { DatabaseNotConfiguredError } from "@/db/client";
import { apiError } from "./api-error";

export type FailureKind = "database_unreachable" | "unexpected";

const UNREACHABLE_NETWORK_CODES = new Set(["ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "ETIMEDOUT", "EAI_AGAIN"]);
/** Postgres SQLSTATEs for a server that is down, restarting or full. */
const UNREACHABLE_SQLSTATES = new Set(["57P01", "57P02", "57P03", "53300"]);
const UNREACHABLE_MESSAGES = /connection terminated|timeout exceeded when trying to connect|connection refused/i;

/** Drizzle wraps the driver's error, so the whole cause chain is searched. */
export function classifyFailure(error: unknown): FailureKind {
  for (const link of causeChain(error)) {
    if (link instanceof DatabaseNotConfiguredError) return "database_unreachable";
    const code = stringField(link, "code");
    if (code && (UNREACHABLE_NETWORK_CODES.has(code) || UNREACHABLE_SQLSTATES.has(code) || code.startsWith("08"))) {
      return "database_unreachable";
    }
    if (link instanceof Error && UNREACHABLE_MESSAGES.test(link.message)) return "database_unreachable";
  }
  return "unexpected";
}

/** The response for an error a route did not expect; every route's catch-all ends here. */
export async function failureResponse(scope: string, error: unknown): Promise<Response> {
  const kind = classifyFailure(error);
  switch (kind) {
    case "database_unreachable":
      console.error(`[${scope}] database unreachable`, error);
      return apiError(503, "database_unavailable", "Echo can't reach its database right now. Please try again soon.");
    case "unexpected":
      console.error(`[${scope}] unexpected failure`, error);
      return apiError(500, "internal", "Something went wrong on Echo's side. Please try again.");
  }
}

function* causeChain(error: unknown): Generator<unknown> {
  const seen = new Set<unknown>();
  let current = error;
  while (current !== undefined && current !== null && !seen.has(current)) {
    seen.add(current);
    yield current;
    current = current instanceof Error ? current.cause : undefined;
  }
}

function stringField(value: unknown, field: string): string | undefined {
  if (typeof value !== "object" || value === null || !(field in value)) return undefined;
  const fieldValue = (value as Record<string, unknown>)[field];
  return typeof fieldValue === "string" ? fieldValue : undefined;
}
