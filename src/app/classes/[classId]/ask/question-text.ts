import { MIN_HEARD_WORDS } from "@/contracts/enums";

export function countWords(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

export function isHeardClearly(heardText: string): boolean {
  return countWords(heardText) >= MIN_HEARD_WORDS;
}
