import type { Catalog } from "../catalog";

const en = {
  transcript: "Transcript",
  jumpTo: (clock: string) => `Jump to ${clock}`,
  playFromHere: "Play from here",
  askAboutThis: "Ask about this",
  askedCount: (count: number) => `${count} asked`,
  timesAsked: (count: number) => (count === 1 ? "Asked once" : `Asked ${count} times`),
  skipToPlayer: "Skip to player",
  skipToAsk: "Skip to ask a doubt",
  tapLineHint: "Tap a sentence to replay it or ask",
  tapLineHintDismiss: "Got it",
};

export const transcriptMessages: Catalog<typeof en> = {
  en,
  hi: {
    transcript: "ट्रांसक्रिप्ट",
    jumpTo: (clock: string) => `${clock} पर जाएँ`,
    playFromHere: "यहाँ से चलाएँ",
    askAboutThis: "इस पर पूछें",
    askedCount: (count: number) => `${count} बार पूछा`,
    timesAsked: (count: number) => (count === 1 ? "एक बार पूछा गया" : `${count} बार पूछा गया`),
    skipToPlayer: "प्लेयर पर जाएँ",
    skipToAsk: "डाउट पूछने पर जाएँ",
    tapLineHint: "किसी भी वाक्य पर टैप करके उसे दोबारा सुनें या उस पर पूछें",
    tapLineHintDismiss: "ठीक है",
  },
};
