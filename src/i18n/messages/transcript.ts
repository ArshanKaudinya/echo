import type { Catalog } from "../catalog";

const en = {
  transcript: "Transcript",
  jumpTo: (clock: string) => `Jump to ${clock}`,
  playFromHere: "Play from here",
  askAboutThis: "Ask about this",
  askedCount: (count: number) => `${count} asked`,
  classmatesAsked: (count: number) => (count === 1 ? "1 classmate asked" : `${count} classmates asked`),
  skipToPlayer: "Skip to player",
  skipToAsk: "Skip to ask a doubt",
};

export const transcriptMessages: Catalog<typeof en> = {
  en,
  hi: {
    transcript: "ट्रांसक्रिप्ट",
    jumpTo: (clock: string) => `${clock} पर जाएँ`,
    playFromHere: "यहाँ से चलाएँ",
    askAboutThis: "इस पर पूछें",
    askedCount: (count: number) => `${count} ने पूछा`,
    classmatesAsked: (count: number) => (count === 1 ? "1 सहपाठी ने पूछा" : `${count} सहपाठियों ने पूछा`),
    skipToPlayer: "प्लेयर पर जाएँ",
    skipToAsk: "डाउट पूछने पर जाएँ",
  },
};
