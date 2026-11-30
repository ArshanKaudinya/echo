import type { Catalog } from "../catalog";

const en = {
  title: "My doubts",
  acrossLectures: "Across all lectures",
  teacherReplied: "Your teacher replied",
  tabsLabel: "My doubts by where they stand",
  groupInClass: "In class",
  groupStillUnclear: "Still unclear",
  groupAnswered: "Answered",
  groupDone: "Done",
  empty: (className: string) => `No doubts in ${className} yet. Open a lecture, tap a line, and ask.`,
};

export const myDoubtsMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "मेरे डाउट",
    acrossLectures: "सभी लेक्चर के डाउट",
    teacherReplied: "टीचर ने जवाब दिया",
    tabsLabel: "मेरे डाउट, उनकी स्थिति के हिसाब से",
    groupInClass: "क्लास में",
    groupStillUnclear: "समझ नहीं आया",
    groupAnswered: "जवाब मिले",
    groupDone: "पूरे हुए",
    empty: (className: string) =>
      `${className} में अभी कोई डाउट नहीं है। कोई लेक्चर खोलें, किसी लाइन पर टैप करें और पूछें।`,
  },
};
