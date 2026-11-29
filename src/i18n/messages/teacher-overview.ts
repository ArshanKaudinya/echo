import type { Catalog } from "../catalog";

const en = {
  asksChartHeading: "Questions by minute",
  asksChartNote: "Questions students asked about each minute. Bars are smoothed across neighbouring minutes.",
  asksTableMinute: "Minute",
  asksTableCount: "Questions asked",
  minuteRange: (start: number) => `Minute ${start}–${start + 1}`,
  axisLastMinute: (minutes: number) => `${minutes} min`,
  noDoubtsYet: "No doubts on this lecture yet.",
  momentsHeading: "Most-asked moments",
  timesAsked: (count: number) => (count === 1 ? "Asked once" : `Asked ${count} times`),
  checklistHeading: "Class doubts, by votes",
  takenUpInClass: "Taken up in class",
  votes: (count: number) => (count === 1 ? "1 vote" : `${count} votes`),
  newSuffix: " · new",
  checklistEmpty: "Nothing yet. Doubts students ask the class, without their names, show up here, ranked by votes.",
  clearedToggleFailed: "Couldn’t update that doubt. Try again.",
};

export const teacherOverviewMessages: Catalog<typeof en> = {
  en,
  hi: {
    asksChartHeading: "हर मिनट के सवाल",
    asksChartNote: "लेक्चर के हर मिनट पर छात्रों ने कितने सवाल पूछे। बार में आस-पास के मिनट भी थोड़े जोड़े गए हैं।",
    asksTableMinute: "मिनट",
    asksTableCount: "पूछे गए सवाल",
    minuteRange: (start: number) => `मिनट ${start}–${start + 1}`,
    axisLastMinute: (minutes: number) => `${minutes} मिनट`,
    noDoubtsYet: "इस लेक्चर पर अभी तक कोई डाउट नहीं।",
    momentsHeading: "सबसे ज़्यादा पूछे गए पल",
    timesAsked: (count: number) => (count === 1 ? "एक बार पूछा गया" : `${count} बार पूछा गया`),
    checklistHeading: "क्लास के डाउट, वोट के हिसाब से",
    takenUpInClass: "क्लास में लिया गया",
    votes: (count: number) => `${count} वोट`,
    newSuffix: " · नया",
    checklistEmpty: "अभी कुछ नहीं। छात्र बिना नाम के जो डाउट क्लास से पूछते हैं, वे यहाँ वोटों के हिसाब से दिखते हैं।",
    clearedToggleFailed: "यह डाउट अपडेट नहीं हो सका। फिर से कोशिश करें।",
  },
};
