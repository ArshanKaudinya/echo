import type { Catalog } from "../catalog";

const en = {
  title: "My doubts",
  groupInClass: "In class doubts",
  groupAnswered: "Answered",
  groupDone: "Done",
  statusAnswered: "Answered",
  statusResolved: "Understood",
  statusUnclear: "In class doubts",
  statusCleared: "Taken up in class",
  empty: (className: string) => `No doubts in ${className} yet. Open a lecture, tap a line, and ask.`,
};

export const myDoubtsMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "मेरे डाउट",
    groupInClass: "क्लास के डाउट",
    groupAnswered: "जवाब मिले",
    groupDone: "पूरे हुए",
    statusAnswered: "जवाब मिला",
    statusResolved: "समझ आ गया",
    statusUnclear: "क्लास डाउट में",
    statusCleared: "क्लास में लिया गया",
    empty: (className: string) =>
      `${className} में अभी कोई डाउट नहीं है। कोई लेक्चर खोलें, किसी लाइन पर टैप करें और पूछें।`,
  },
};
