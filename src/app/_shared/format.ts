/** Echo serves Indian schools, so dates read in India time whatever the server's zone. */
const DISPLAY_TIME_ZONE = "Asia/Kolkata";

const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: DISPLAY_TIME_ZONE });
const dayMonthFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: DISPLAY_TIME_ZONE });
const dayLongMonthFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", timeZone: DISPLAY_TIME_ZONE });

/** mm:ss, with minutes past 59 kept as minutes, e.g. 75:04. */
export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatDate(isoDateTime: string): string {
  return dateFormat.format(new Date(isoDateTime));
}

/** e.g. "10 Nov", as on lecture cards and answer references. */
export function formatDayMonth(isoDateTime: string): string {
  return dayMonthFormat.format(new Date(isoDateTime));
}

/** e.g. "29 October", as Echo says it: "This builds on the 29 October class." */
export function formatDayLongMonth(isoDateTime: string): string {
  return dayLongMonthFormat.format(new Date(isoDateTime));
}
