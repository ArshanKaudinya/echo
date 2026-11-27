import "server-only";

const ALLOWED_CHARACTERS = /^[A-Za-z0-9._/-]+$/;
const FILE_EXTENSION = /\.[A-Za-z0-9]+$/;

export class InvalidAudioKeyError extends Error {
  override readonly name = "InvalidAudioKeyError";

  constructor(key: string, problem: string) {
    super(`Invalid audio key ${JSON.stringify(key)}: ${problem}.`);
  }
}

/** Keys are relative POSIX paths ending in a file extension, e.g. `lectures/<uuid>/0003.webm`. */
export function assertValidAudioKey(key: string): void {
  if (!ALLOWED_CHARACTERS.test(key)) {
    throw new InvalidAudioKeyError(key, "only letters, digits, '.', '_', '-' and '/' are allowed");
  }
  if (key.startsWith("/")) throw new InvalidAudioKeyError(key, "it must be relative");
  const segments = key.split("/");
  if (segments.some((segment) => segment === "")) {
    throw new InvalidAudioKeyError(key, "it has an empty path segment");
  }
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new InvalidAudioKeyError(key, "it has a '.' or '..' segment");
  }
  if (!FILE_EXTENSION.test(segments.at(-1) ?? "")) {
    throw new InvalidAudioKeyError(key, "it must end in a file extension");
  }
}
