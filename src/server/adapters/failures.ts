import "server-only";
import type { AdapterFailure } from "@/contracts/adapters";

export function keyNotSet(envVar: string): AdapterFailure {
  return { ok: false, reason: "key_not_set", missing: [envVar] };
}

export function providerError(message: string): AdapterFailure {
  return { ok: false, reason: "provider_error", message };
}

export function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
