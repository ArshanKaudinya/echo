import type { Catalog } from "../catalog";

const en = {
  title: "Your classes",
  lectureCount: (count: number) => (count === 1 ? "1 lecture" : `${count} lectures`),
  newCount: (count: number) => `${count} new`,
  continueOn: (lectureTitle: string) => `Continue: ${lectureTitle}`,
  startOn: (lectureTitle: string) => `Start: ${lectureTitle}`,
  joinAnother: "Join another class",
};

export const homeMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "आपकी क्लास",
    lectureCount: (count: number) => `${count} लेक्चर`,
    newCount: (count: number) => `${count} नए`,
    continueOn: (lectureTitle: string) => `जारी रखें: ${lectureTitle}`,
    startOn: (lectureTitle: string) => `शुरू करें: ${lectureTitle}`,
    joinAnother: "दूसरी क्लास जॉइन करें",
  },
};
