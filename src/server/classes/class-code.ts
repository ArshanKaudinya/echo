import "server-only";
import { randomBytes } from "node:crypto";
import { CLASS_CODE_LENGTH } from "@/contracts/enums";

/** Uppercase letters and digits without the look-alikes 0/O and 1/I. 32 symbols, so a random byte maps without bias. */
export const CLASS_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateClassCode(random: (size: number) => Uint8Array = randomBytes): string {
  return Array.from(random(CLASS_CODE_LENGTH), (byte) => CLASS_CODE_ALPHABET[byte % CLASS_CODE_ALPHABET.length]).join("");
}
