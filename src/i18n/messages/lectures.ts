import type { Catalog } from "../catalog";

const en = {
  listLabel: "Lectures",
  continueLabel: "Continue",
  start: "Start",
  resume: "Resume",
  newBadge: "New",
  done: "Done",
  played: "Played",
  minutes: (minutes: number) => `${minutes} min`,
  thisWeek: "This week",
  lastWeek: "Last week",
  earlier: "Earlier",
  noLectures: "No lectures yet. When your teacher shares a lecture, it shows up here.",
  noLecturesFromTeacher: (teacherName: string) => `No lectures yet. ${teacherName}'s recordings appear here.`,
  allCaughtUp: "You've finished every lecture. Pick one from the list to replay it.",
  notMember: "You haven't joined this class. Ask your teacher for the class code.",
};

const hi: typeof en = {
  listLabel: "लेक्चर",
  continueLabel: "जारी रखें",
  start: "शुरू करें",
  resume: "आगे सुनें",
  newBadge: "नया",
  done: "पूरा",
  played: "सुना गया",
  minutes: (minutes: number) => `${minutes} मिनट`,
  thisWeek: "इस हफ़्ते",
  lastWeek: "पिछले हफ़्ते",
  earlier: "पहले",
  noLectures: "अभी कोई लेक्चर नहीं है। जब आपके टीचर कोई लेक्चर शेयर करेंगे, तो वह यहाँ दिखेगा।",
  noLecturesFromTeacher: (teacherName: string) => `अभी कोई लेक्चर नहीं है। ${teacherName} की रिकॉर्डिंग यहाँ दिखेंगी।`,
  allCaughtUp: "आपने सारे लेक्चर पूरे कर लिए हैं। दोबारा सुनने के लिए लिस्ट से कोई भी लेक्चर चुनें।",
  notMember: "आपने यह क्लास जॉइन नहीं की है। क्लास कोड के लिए अपने टीचर से पूछें।",
};

export const lecturesMessages: Catalog<typeof en> = { en, hi };
