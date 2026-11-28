export type ReplyIntent = "yes" | "no" | "wrong";

/** Whole replies only: a question that merely contains "no" or "wrong" is not a reply. */
const REPLY_LEXICON: Record<ReplyIntent, readonly string[]> = {
  yes: [
    "yes",
    "yes please",
    "yeah",
    "yep",
    "yup",
    "sure",
    "ok",
    "okay",
    "ok sure",
    "okay sure",
    "haan",
    "haa",
    "han",
    "ha",
    "haan ji",
    "ha ji",
    "ji",
    "ji haan",
    "theek hai",
    "thik hai",
    "हाँ",
    "हां",
    "हाँ जी",
    "हां जी",
    "जी",
    "जी हाँ",
    "जी हां",
    "ठीक है",
    "हो",
    "ஆம்",
    "ஆமா",
    "சரி",
    "అవును",
    "సరే",
    "ಹೌದು",
    "ಸರಿ",
    "হ্যাঁ",
    "হাঁ",
    "ঠিক আছে",
    "હા",
    "હાં",
    "બરાબર",
  ],
  no: [
    "no",
    "no thanks",
    "no thank you",
    "nope",
    "nah",
    "nahi",
    "nahin",
    "na",
    "nai",
    "nahi chahiye",
    "नहीं",
    "नही",
    "ना",
    "नको",
    "இல்லை",
    "வேண்டாம்",
    "కాదు",
    "వద్దు",
    "ಇಲ್ಲ",
    "ಬೇಡ",
    "না",
    "નહીં",
    "ના",
  ],
  wrong: [
    "wrong",
    "that's wrong",
    "that is wrong",
    "no, that's wrong",
    "you heard wrong",
    "that's not what I said",
    "not that",
    "no not that",
    "galat",
    "galat hai",
    "ye galat hai",
    "yeh galat hai",
    "गलत",
    "ग़लत",
    "गलत है",
    "ग़लत है",
    "ये गलत है",
    "यह गलत है",
  ],
};

const INTENT_BY_REPLY = new Map(
  (Object.entries(REPLY_LEXICON) as [ReplyIntent, readonly string[]][]).flatMap(([intent, replies]) =>
    replies.map((reply) => [normalizeReply(reply), intent] as const),
  ),
);

/** Lowercase, without punctuation and apostrophes, single-spaced. Indic vowel signs are marks, so they stay. */
export function normalizeReply(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(/['’]/gu, "")
    .replace(/[\p{P}\p{S}]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

/** What a short spoken or typed reply means, or null when it is not one of the known replies. */
export function classifyReply(text: string): ReplyIntent | null {
  return INTENT_BY_REPLY.get(normalizeReply(text)) ?? null;
}
