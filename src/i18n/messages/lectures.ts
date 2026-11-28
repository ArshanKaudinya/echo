import type { Catalog } from "../catalog";

const en = {
  listLabel: "Lectures",
  subjectFilter: "Subject",
  allSubjects: "All subjects",
  continueLabel: "Continue",
  resume: "Resume",
  newBadge: "New",
  done: "Done",
  played: "Played",
  minutes: (minutes: number) => `${minutes} min`,
  thisWeek: "This week",
  lastWeek: "Last week",
  earlier: "Earlier",
  noLecturesForSubject: "No lectures for this subject yet.",
  noLectures: "No lectures yet. When your teacher shares a lecture, it shows up here.",
  openingLecture: "Opening your lecture…",
};

const hi: typeof en = {
  listLabel: "लेक्चर",
  subjectFilter: "विषय",
  allSubjects: "सभी विषय",
  continueLabel: "जारी रखें",
  resume: "आगे सुनें",
  newBadge: "नया",
  done: "पूरा",
  played: "सुना गया",
  minutes: (minutes: number) => `${minutes} मिनट`,
  thisWeek: "इस हफ़्ते",
  lastWeek: "पिछले हफ़्ते",
  earlier: "पहले",
  noLecturesForSubject: "इस विषय का अभी कोई लेक्चर नहीं है।",
  noLectures: "अभी कोई लेक्चर नहीं है। जब आपके टीचर कोई लेक्चर शेयर करेंगे, तो वह यहाँ दिखेगा।",
  openingLecture: "आपका लेक्चर खुल रहा है…",
};

export const lecturesMessages: Catalog<typeof en> = { en, hi };
