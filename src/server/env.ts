import "server-only";

/** Returns the trimmed value, or undefined when the variable is unset or blank. */
export function readEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}
