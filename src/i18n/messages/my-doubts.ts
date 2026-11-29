import type { Catalog } from "../catalog";

const en = {
  title: "My doubts",
  groupInClass: "In class doubts",
  groupStillUnclear: "Still unclear",
  groupAnswered: "Answered",
  groupDone: "Done",
  empty: (className: string) => `No doubts in ${className} yet. Open a lecture, tap a line, and ask.`,
};

export const myDoubtsMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "मेरे डाउट",
    groupInClass: "क्लास के डाउट",
    groupStillUnclear: "अभी भी समझ नहीं आया",
    groupAnswered: "जवाब मिले",
    groupDone: "पूरे हुए",
    empty: (className: string) =>
      `${className} में अभी कोई डाउट नहीं है। कोई लेक्चर खोलें, किसी लाइन पर टैप करें और पूछें।`,
  },
};
