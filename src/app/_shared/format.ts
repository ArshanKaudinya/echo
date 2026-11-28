import type { AppLanguage } from "@/contracts/enums";

/** Echo serves Indian schools, so dates read in India time whatever the server's zone. */
export const DISPLAY_TIME_ZONE = "Asia/Kolkata";

const dayMonthFormats: Record<AppLanguage, Intl.DateTimeFormat> = {
  en: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE }),
  hi: new Intl.DateTimeFormat("hi-IN", { day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE }),
};

/** mm:ss, with minutes past 59 kept as minutes, e.g. 75:04. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

/** e.g. "10 Nov" or "10 नव॰", as on lecture cards. */
export function formatDayMonth(isoDateTime: string, language: AppLanguage): string {
  return dayMonthFormats[language].format(new Date(isoDateTime));
}
