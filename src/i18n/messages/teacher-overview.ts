import type { Catalog } from "../catalog";

const en = {
  stuckHeading: "Where students got stuck",
  stuckTableMinute: "Minute",
  stuckTableQuestionsAsked: "Questions asked",
  minuteRange: (start: number) => `Minute ${start}–${start + 1}`,
  axisLastMinute: (minutes: number) => `${minutes} min`,
  noDoubtsYet: "No doubts on this lecture yet.",
  momentsHeading: "Most-asked moments",
  timesAsked: (count: number) => (count === 1 ? "Asked once" : `Asked ${count} times`),
  checklistHeading: "Class doubts, by votes",
  takenUpInClass: "Taken up in class",
  votes: (count: number) => (count === 1 ? "1 vote" : `${count} votes`),
  newSuffix: " · new",
  checklistEmpty: "Nothing yet. Doubts students mark “still unclear” show up here, ranked by anonymous votes.",
  clearedToggleFailed: "Couldn’t update that doubt. Try again.",
};

export const teacherOverviewMessages: Catalog<typeof en> = {
  en,
  hi: {
    stuckHeading: "छात्र कहाँ अटके",
    stuckTableMinute: "मिनट",
    stuckTableQuestionsAsked: "पूछे गए सवाल",
    minuteRange: (start: number) => `मिनट ${start}–${start + 1}`,
    axisLastMinute: (minutes: number) => `${minutes} मिनट`,
    noDoubtsYet: "इस लेक्चर पर अभी तक कोई डाउट नहीं।",
    momentsHeading: "सबसे ज़्यादा पूछे गए पल",
    timesAsked: (count: number) => (count === 1 ? "एक बार पूछा गया" : `${count} बार पूछा गया`),
    checklistHeading: "क्लास के डाउट, वोट के हिसाब से",
    takenUpInClass: "क्लास में लिया गया",
    votes: (count: number) => `${count} वोट`,
    newSuffix: " · नया",
    checklistEmpty:
      "अभी कुछ नहीं। जिन डाउट को छात्र “अभी भी समझ नहीं आया” मार्क करते हैं, वे यहाँ बिना नाम के वोटों के हिसाब से दिखते हैं।",
    clearedToggleFailed: "यह डाउट अपडेट नहीं हो सका। फिर से कोशिश करें।",
  },
};
