import type { GlossaryAmbiguity } from "@/contracts/questions";
import { normalizeReply } from "./reply-intent";

/** The question with the ambiguous words replaced by the chosen term; unchanged if the student already edited them away. */
export function withCandidate(question: string, ambiguity: GlossaryAmbiguity, candidate: string): string {
  return question.replace(ambiguity.heard, () => candidate);
}

/** The one candidate the student said, e.g. "Le Chatelier wala", or null when they said none or several. */
export function spokenCandidate(spoken: string, candidates: readonly string[]): string | null {
  const said = ` ${normalizeReply(spoken)} `;
  const matches = candidates.filter((candidate) => said.includes(` ${normalizeReply(candidate)} `));
  return matches.length === 1 ? matches[0]! : null;
}
