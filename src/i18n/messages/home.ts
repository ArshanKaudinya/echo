import type { Catalog } from "../catalog";

const en = {
  title: "Your classes",
  lectureCount: (count: number) => (count === 1 ? "1 lecture" : `${count} lectures`),
  newCount: (count: number) => `${count} new`,
  continueOn: (lectureTitle: string) => `Continue: ${lectureTitle}`,
  startOn: (lectureTitle: string) => `Start: ${lectureTitle}`,
  homeHint: "Open a class to replay its lectures and ask about any line.",
  joinAnother: "Join another class",
  joinHint: "Type the code your teacher gave you.",
  alreadyInClass: "You're already in this class.",
  openClass: "Open class",
};

export const homeMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "आपकी क्लास",
    lectureCount: (count: number) => `${count} लेक्चर`,
    newCount: (count: number) => `${count} नए`,
    continueOn: (lectureTitle: string) => `जारी रखें: ${lectureTitle}`,
    startOn: (lectureTitle: string) => `शुरू करें: ${lectureTitle}`,
    homeHint: "लेक्चर दोबारा सुनने और किसी भी लाइन पर सवाल पूछने के लिए कोई क्लास खोलें।",
    joinAnother: "दूसरी क्लास जॉइन करें",
    joinHint: "टीचर से मिला कोड डालें।",
    alreadyInClass: "आप इस क्लास में पहले से हैं।",
    openClass: "क्लास खोलें",
  },
};
