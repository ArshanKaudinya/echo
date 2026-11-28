import "server-only";
import type { SessionSecretStatus } from "@/contracts/enums";

// Kept on globalThis so every server bundle in the process shares one secret.
const EPHEMERAL_SECRET = Symbol.for("echo.ephemeralSessionSecret");
type ProcessGlobal = typeof globalThis & { [EPHEMERAL_SECRET]?: string };

export function sessionSecretStatus(): SessionSecretStatus {
  return process.env.SESSION_SECRET ? "configured" : "ephemeral";
}

export function getSessionSecret(): string {
  return process.env.SESSION_SECRET || ephemeralSecret();
}

function ephemeralSecret(): string {
  const processGlobal = globalThis as ProcessGlobal;
  processGlobal[EPHEMERAL_SECRET] ??= Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString(
    "base64url",
  );
  return processGlobal[EPHEMERAL_SECRET];
}
