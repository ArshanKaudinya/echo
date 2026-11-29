import type { Catalog } from "../catalog";

const counted = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`);

const en = {
  title: "Your classes",
  homeHint: "Open a class to record a lecture, share its code or see where students got stuck.",
  studentCount: (count: number) => counted(count, "student", "students"),
  lectureCount: (count: number) => counted(count, "lecture", "lectures"),
  openDoubtCount: (count: number) => counted(count, "open doubt", "open doubts"),
  newClass: "New class",
  newClassHint: "Create a class and share its code with your students.",
  welcomeTitle: "Welcome to Echo",
  welcomeBody: "Set up your class in three steps.",
  stepCreate: "Create your class",
  stepShare: "Share its code with your students",
  stepRecord: "Record your first lecture",
  studentsJoined: (count: number) => (count === 1 ? "1 student joined" : `${count} students joined`),
  noStudents: "No students yet. Share the code so they can join.",
  shareInvite: "Share invite link",
  inviteCopied: "Invite link copied.",
  inviteCopyFailed: "Couldn't copy the link. Show the code to your students instead.",
  showToClass: "Show to class",
  joinTitle: (className: string) => `Join ${className}`,
  joinHint: "Open this link, or tap Join a class in Echo and type the code.",
  editClass: "Edit class name or subject",
  editClassTitle: "Edit class",
  save: "Save",
  classSaved: "Class updated.",
  invalidClass: "Give the class a name of up to 80 characters and a subject of up to 40.",
};

const hiCounted = (count: number, noun: string) => `${count} ${noun}`;

export const teacherHomeMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "आपकी क्लास",
    homeHint: "लेक्चर रिकॉर्ड करने, कोड शेयर करने या यह देखने के लिए कि छात्र कहाँ अटके, कोई क्लास खोलें।",
    studentCount: (count) => hiCounted(count, "छात्र"),
    lectureCount: (count) => hiCounted(count, "लेक्चर"),
    openDoubtCount: (count) => hiCounted(count, "खुले डाउट"),
    newClass: "नई क्लास",
    newClassHint: "क्लास बनाएँ और उसका कोड अपने छात्रों के साथ शेयर करें।",
    welcomeTitle: "Echo में आपका स्वागत है",
    welcomeBody: "तीन आसान स्टेप में अपनी क्लास तैयार करें।",
    stepCreate: "अपनी क्लास बनाएँ",
    stepShare: "उसका कोड अपने छात्रों के साथ शेयर करें",
    stepRecord: "अपना पहला लेक्चर रिकॉर्ड करें",
    studentsJoined: (count) => `${count} छात्र जुड़ चुके हैं`,
    noStudents: "अभी कोई छात्र नहीं जुड़ा। कोड शेयर करें ताकि वे जुड़ सकें।",
    shareInvite: "इनवाइट लिंक शेयर करें",
    inviteCopied: "इनवाइट लिंक कॉपी हो गया।",
    inviteCopyFailed: "लिंक कॉपी नहीं हो सका। छात्रों को कोड दिखा दें।",
    showToClass: "क्लास को दिखाएँ",
    joinTitle: (className) => `${className} जॉइन करें`,
    joinHint: "यह लिंक खोलें, या Echo में क्लास जॉइन करें पर टैप करके कोड डालें।",
    editClass: "क्लास का नाम या विषय बदलें",
    editClassTitle: "क्लास बदलें",
    save: "सेव करें",
    classSaved: "क्लास अपडेट हो गई।",
    invalidClass: "क्लास का नाम 80 अक्षरों तक और विषय 40 अक्षरों तक रखें।",
  },
};
