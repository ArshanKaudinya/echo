import type { Catalog } from "../catalog";

const en = {
  back: "Back",
  meta: (teacherName: string, date: string, minutes: number) => `${teacherName} · ${date} · ${minutes} min`,
  noTranscript: "This lecture has no transcript yet.",
};

const hi: typeof en = {
  back: "वापस",
  meta: (teacherName: string, date: string, minutes: number) => `${teacherName} · ${date} · ${minutes} मिनट`,
  noTranscript: "इस लेक्चर का ट्रांसक्रिप्ट अभी नहीं है।",
};

export const lectureMessages: Catalog<typeof en> = { en, hi };
