import type { DatabaseHealth } from "@/contracts/health";

export const DATABASE_PROBE_TIMEOUT_MS = 3_000;

const MAX_ERROR_LENGTH = 200;
const UNKNOWN_HOST = "unknown";
const REDACTED = "***";

export async function probeDatabase(
  connectionString: string | undefined,
  selectOne: () => Promise<unknown>,
  timeoutMs: number = DATABASE_PROBE_TIMEOUT_MS,
): Promise<DatabaseHealth> {
  if (!connectionString) return { status: "not_configured" };
  const host = hostnameOf(connectionString);
  try {
    await withTimeout(selectOne, timeoutMs);
    return { status: "connected", host };
  } catch (error) {
    return { status: "down", host, error: redactCredentials(describeError(error), connectionString) };
  }
}

function hostnameOf(connectionString: string): string {
  try {
    return new URL(connectionString).hostname || UNKNOWN_HOST;
  } catch {
    return UNKNOWN_HOST;
  }
}

async function withTimeout(run: () => Promise<unknown>, timeoutMs: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`no response within ${timeoutMs} ms`)), timeoutMs);
  });
  try {
    await Promise.race([run(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.message) return error.message;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : error.name;
}

function redactCredentials(message: string, connectionString: string): string {
  let safe = message.replace(/(\w[\w+.-]*:\/\/[^\s:/@]*:)[^\s@]*@/g, `$1${REDACTED}@`);
  for (const secret of passwordForms(connectionString)) {
    safe = safe.split(secret).join(REDACTED);
  }
  return safe.length > MAX_ERROR_LENGTH ? `${safe.slice(0, MAX_ERROR_LENGTH - 1)}…` : safe;
}

function passwordForms(connectionString: string): string[] {
  let encoded: string;
  try {
    encoded = new URL(connectionString).password;
  } catch {
    return [connectionString];
  }
  return encoded ? [...new Set([encoded, decodeOrKeep(encoded)])] : [];
}

function decodeOrKeep(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}
