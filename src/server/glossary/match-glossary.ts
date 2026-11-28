import type { GlossaryAmbiguity } from "@/contracts/questions";

/** Deepgram keyterm prompting degrades past a few hundred tokens; this stays well inside it. */
export const KEY_TERM_BUDGET = { maxTerms: 50, maxChars: 1000 } as const;

export type KeyTermBudget = { maxTerms: number; maxChars: number };

const KEY_WEIGHT = 0.6;
const LETTER_WEIGHT = 0.4;
/** Speech-to-text splitting one unfamiliar word into several familiar ones ("lee chat liar") is strong evidence. */
const SPLIT_WORD_ACCEPT_SCORE = 0.82;
/** Word-for-word swaps need more, because the heard word may be a different, correctly heard word ("conduction"). */
const SAME_WORDS_ACCEPT_SCORE = 0.88;
const AMBIGUITY_MARGIN = 0.05;
const MIN_KEY_LENGTH = 4;
/** A term of w words is compared with every run of w−1 to w+2 heard words. */
const WINDOW_SHRINK = 1;
const WINDOW_GROWTH = 2;

const STOPWORDS = new Set([
  // English
  "a", "about", "after", "all", "also", "am", "an", "and", "any", "are", "as", "at", "be", "because", "been",
  "before", "but", "by", "can", "could", "did", "do", "does", "doing", "done", "for", "from", "get", "give", "had",
  "has", "have", "he", "her", "here", "him", "his", "how", "i", "if", "in", "into", "is", "it", "its", "just", "know",
  "let", "lets", "like", "make", "many", "me", "mean", "means", "more", "most", "much", "my", "no", "not", "now", "of",
  "off", "ok", "okay", "on", "one", "only", "or", "our", "out", "over", "please", "same", "say", "she", "should",
  "so", "some", "tell", "than", "that", "the", "their", "them", "then", "there", "these", "they", "thing", "this",
  "those", "to", "too", "two", "under", "up", "us", "very", "want", "was", "we", "were", "what", "when", "where",
  "which", "who", "why", "will", "with", "would", "yes", "you", "your", "explain", "sir", "maam", "madam",
  // Hinglish
  "aap", "abhi", "agar", "aur", "bata", "batao", "bhi", "chahiye", "dena", "dijiye", "ek", "gaya", "haan", "hai",
  "hain", "hi", "ho", "hoga", "hota", "hote", "hoti", "hum", "iska", "isko", "ka", "kab", "kahan", "kaise", "kar",
  "karna", "karo", "karte", "kaun", "ke", "ki", "kitna", "ko", "kuch", "kya", "kyon", "kyu", "kyun", "lekin",
  "matlab", "mai", "main", "mein", "mujhe", "na", "nahi", "nahin", "par", "pe", "phir", "raha", "rahi", "sab",
  "samajh", "samjha", "samjhao", "se", "tha", "thi", "toh", "tum", "uska", "usko", "vo", "wala", "wale", "wali",
  "wo", "woh", "ya", "ye", "yeh",
]);

type Token = { start: number; end: number; letters: string; matchable: boolean };

type PreparedTerm = { term: string; wordLetters: string[]; key: string };

type Candidate = { term: string; first: number; last: number; score: number; replace: boolean };

export type Correction = { correctedText: string; ambiguity: GlossaryAmbiguity | null };

/**
 * Replaces runs of heard words that sound like a glossary term with the term's spelling. A run that sounds about
 * equally like two terms is left as heard and reported as an ambiguity instead.
 */
export function correctTranscript(heard: string, terms: readonly string[]): Correction {
  const tokens = tokenize(heard);
  const candidates = prepareTerms(terms).flatMap((term) => candidatesFor(term, tokens, heard));
  candidates.sort((a, b) => b.score - a.score || b.last - b.first - (a.last - a.first));

  const claimed: Candidate[] = [];
  let ambiguity: GlossaryAmbiguity | null = null;
  for (const [index, candidate] of candidates.entries()) {
    if (claimed.some((taken) => overlaps(taken, candidate))) continue;
    const rival = candidates.slice(index + 1).find((other) => isRival(other, candidate));
    if (rival && candidate.score - rival.score < AMBIGUITY_MARGIN) {
      ambiguity ??= { heard: spanText(heard, tokens, candidate), candidates: [candidate.term, rival.term] };
      claimed.push({ ...candidate, replace: false });
      continue;
    }
    claimed.push(candidate);
  }

  return { correctedText: applyReplacements(heard, tokens, claimed), ambiguity };
}

/** The terms to send Deepgram, in the order given (newest first), without repeats, within the budget. */
export function selectKeyTerms(terms: readonly string[], budget: KeyTermBudget = KEY_TERM_BUDGET): string[] {
  const seen = new Set<string>();
  const selected: string[] = [];
  let chars = 0;
  for (const raw of terms) {
    const term = raw.trim();
    const folded = term.toLowerCase();
    if (term === "" || seen.has(folded) || chars + term.length > budget.maxChars) continue;
    seen.add(folded);
    selected.push(term);
    chars += term.length;
    if (selected.length === budget.maxTerms) break;
  }
  return selected;
}

/**
 * An Indian-English consonant skeleton: digraphs simplified, soft and hard c told apart, v and w merged, z heard as j,
 * then vowels and h dropped after the first letter and repeats collapsed.
 */
export function phoneticKey(letters: string): string {
  const consonants = letters
    .replace(/ch/g, "C")
    .replace(/ph/g, "f")
    .replace(/([tdbkgs])h/g, "$1")
    .replace(/ck/g, "k")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/[cq]/g, "k")
    .replace(/x/g, "ks")
    .replace(/w/g, "v")
    .replace(/z/g, "j");
  const skeleton = (consonants.slice(0, 1) + consonants.slice(1).replace(/[aeiouyh]/g, "")).toLowerCase();
  return skeleton.replace(/(.)\1+/g, "$1");
}

/** Optimal-string-alignment Damerau–Levenshtein similarity from 0 to 1. */
export function similarity(a: string, b: string): number {
  const longest = Math.max(a.length, b.length);
  return longest === 0 ? 1 : 1 - editDistance(a, b) / longest;
}

function editDistance(a: string, b: string): number {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => {
    const row = new Array<number>(b.length + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= b.length; j++) rows[0]![j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(rows[i - 1]![j]! + 1, rows[i]![j - 1]! + 1, rows[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) best = Math.min(best, rows[i - 2]![j - 2]! + 1);
      rows[i]![j] = best;
    }
  }
  return rows[a.length]![b.length]!;
}

function tokenize(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{M}\p{N}]+(?:['’][\p{L}\p{M}\p{N}]+)*/gu)].map((match) => {
    const word = match[0];
    const letters = latinLetters(word);
    const isLatinWord = /^[\p{Script=Latin}\p{M}'’]+$/u.test(word) && letters !== "";
    return { start: match.index, end: match.index + word.length, letters, matchable: isLatinWord };
  });
}

/** Lowercase a–z only, with accents removed and a possessive 's dropped, so "Bernoulli's" compares as "bernoulli". */
function latinLetters(word: string): string {
  return word
    .normalize("NFD")
    .replace(/['’]s$/i, "")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}

function prepareTerms(terms: readonly string[]): PreparedTerm[] {
  const byFolded = new Map<string, PreparedTerm>();
  for (const raw of terms) {
    const term = raw.trim();
    const words = tokenize(term);
    if (words.length === 0 || !words.every((word) => word.matchable)) continue;
    const wordLetters = words.map((word) => word.letters);
    const key = phoneticKey(wordLetters.join(""));
    if (key.length < MIN_KEY_LENGTH || byFolded.has(term.toLowerCase())) continue;
    byFolded.set(term.toLowerCase(), { term, wordLetters, key });
  }
  return [...byFolded.values()];
}

function candidatesFor(term: PreparedTerm, tokens: readonly Token[], heard: string): Candidate[] {
  const candidates: Candidate[] = [];
  const termWords = term.wordLetters.length;
  for (let size = Math.max(1, termWords - WINDOW_SHRINK); size <= termWords + WINDOW_GROWTH; size++) {
    for (let first = 0; first + size <= tokens.length; first++) {
      const window = tokens.slice(first, first + size);
      if (!window.every((token) => token.matchable)) continue;
      if (window.every((token) => STOPWORDS.has(token.letters))) continue;
      const heardWords = window.map((token) => token.letters);
      if (phoneticKey(heardWords.join("")).length < MIN_KEY_LENGTH) continue;

      const score = scoreWords(heardWords, term.wordLetters);
      if (score === null) continue;
      const last = first + size - 1;
      const asWritten = spanText(heard, tokens, { first, last }).toLowerCase() === term.term.toLowerCase();
      candidates.push({ term: term.term, first, last, score: score.value, replace: !score.inflected && !asWritten });
    }
  }
  return candidates;
}

/**
 * Words the heard run and the term share at either end prove nothing, so only the differing middle is scored: "chemical
 * reaction" is not a mishearing of "chemical equation". A plural of the term counts as the term, left as heard.
 */
function scoreWords(heardWords: readonly string[], termWords: readonly string[]): { value: number; inflected: boolean } | null {
  let lead = 0;
  while (lead < heardWords.length && lead < termWords.length && heardWords[lead] === termWords[lead]) lead++;
  let trail = 0;
  while (
    trail < heardWords.length - lead &&
    trail < termWords.length - lead &&
    heardWords[heardWords.length - 1 - trail] === termWords[termWords.length - 1 - trail]
  ) {
    trail++;
  }
  const heardRest = heardWords.slice(lead, heardWords.length - trail);
  const termRest = termWords.slice(lead, termWords.length - trail);
  const heardLetters = heardRest.join("");
  const termLetters = termRest.join("");

  if (heardLetters === termLetters) return { value: 1, inflected: false };
  const endsTheTerm = trail === 0;
  if (endsTheTerm && (heardLetters === `${termLetters}s` || heardLetters === `${termLetters}es`)) {
    return { value: 1, inflected: true };
  }

  const value =
    KEY_WEIGHT * similarity(phoneticKey(heardLetters), phoneticKey(termLetters)) +
    LETTER_WEIGHT * similarity(heardLetters, termLetters);
  const accept = heardRest.length > termRest.length ? SPLIT_WORD_ACCEPT_SCORE : SAME_WORDS_ACCEPT_SCORE;
  return value >= accept ? { value, inflected: false } : null;
}

/** Two different terms competing for the same heard words; a term inside the other ("Le Chatelier" in "Le Chatelier's principle") is not a rival. */
function isRival(other: Candidate, candidate: Candidate): boolean {
  const a = other.term.toLowerCase();
  const b = candidate.term.toLowerCase();
  return overlaps(other, candidate) && !a.includes(b) && !b.includes(a);
}

function overlaps(a: Pick<Candidate, "first" | "last">, b: Pick<Candidate, "first" | "last">): boolean {
  return a.first <= b.last && b.first <= a.last;
}

function spanText(heard: string, tokens: readonly Token[], span: Pick<Candidate, "first" | "last">): string {
  return heard.slice(tokens[span.first]!.start, tokens[span.last]!.end);
}

function applyReplacements(heard: string, tokens: readonly Token[], claimed: readonly Candidate[]): string {
  let corrected = heard;
  for (const candidate of claimed.filter((claim) => claim.replace).sort((a, b) => b.first - a.first)) {
    corrected = corrected.slice(0, tokens[candidate.first]!.start) + candidate.term + corrected.slice(tokens[candidate.last]!.end);
  }
  return corrected;
}
