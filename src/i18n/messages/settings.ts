import type { Catalog } from "../catalog";

/** Language names are endonyms, the same in both catalogs, so a student can always find their language. */
const languageNames = {
  appLanguageEnglish: "English",
  appLanguageHindi: "हिंदी",
  answerLanguageEnglish: "English",
  answerLanguageHinglish: "Hinglish",
  answerLanguageHindi: "Hindi (हिंदी)",
};

const en = {
  title: "Settings",
  language: "Language",
  appLanguage: "App language",
  answerLanguage: "Answers to my doubts",
  ...languageNames,
  reading: "Reading",
  textSize: "Text size",
  textSizeSmall: "Small",
  textSizeMedium: "Medium",
  textSizeLarge: "Large",
  saveFailed: "Couldn't save that setting. Check your connection and try again.",
  yourClasses: "Your classes",
  joinCodeLabel: "Class code",
  joinSubmit: "Join",
  joinNotFound: "No class has that code. Check it with your teacher.",
  joinInvalidCode: "Class codes have 6 letters or numbers.",
  joinOffline: "You're offline. Try again when you're back online.",
  joinFailed: "Couldn't join the class. Try again.",
  joined: (className: string) => `Joined ${className}.`,
  joinTitle: "Join your class",
  joinHint: "Ask your teacher for the class code.",
  goToLectures: "Go to lectures",
};

export const settingsMessages: Catalog<typeof en> = {
  en,
  hi: {
    title: "सेटिंग्स",
    language: "भाषा",
    appLanguage: "ऐप की भाषा",
    answerLanguage: "डाउट के जवाब",
    ...languageNames,
    reading: "पढ़ना",
    textSize: "अक्षर का आकार",
    textSizeSmall: "छोटा",
    textSizeMedium: "मध्यम",
    textSizeLarge: "बड़ा",
    saveFailed: "यह सेटिंग सेव नहीं हुई। इंटरनेट देखें और फिर से कोशिश करें।",
    yourClasses: "आपकी क्लास",
    joinCodeLabel: "क्लास कोड",
    joinSubmit: "जॉइन करें",
    joinNotFound: "इस कोड की कोई क्लास नहीं है। अपने टीचर से कोड जाँच लें।",
    joinInvalidCode: "क्लास कोड में 6 अक्षर या अंक होते हैं।",
    joinOffline: "आप ऑफ़लाइन हैं। इंटरनेट वापस आने पर फिर से कोशिश करें।",
    joinFailed: "क्लास जॉइन नहीं हो पाई। फिर से कोशिश करें।",
    joined: (className: string) => `${className} जॉइन हो गई।`,
    joinTitle: "अपनी क्लास जॉइन करें",
    joinHint: "अपने टीचर से क्लास कोड माँगें।",
    goToLectures: "लेक्चर पर जाएँ",
  },
};
