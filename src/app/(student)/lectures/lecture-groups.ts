import type { StudentLectureSummary } from "@/contracts/student";
import { DISPLAY_TIME_ZONE } from "@/app/_shared/format";

export type LectureGroupKey = "thisWeek" | "lastWeek" | "earlier";
export type LectureGroup = { key: LectureGroupKey; lectures: StudentLectureSummary[] };

const GROUP_ORDER: readonly LectureGroupKey[] = ["thisWeek", "lastWeek", "earlier"];
const DAYS_PER_WEEK = 7;
const MS_PER_DAY = 86_400_000;

const kolkataDateFormat = new Intl.DateTimeFormat("en-CA", { timeZone: DISPLAY_TIME_ZONE });

function kolkataDayNumber(date: Date): number {
  return Date.parse(kolkataDateFormat.format(date)) / MS_PER_DAY;
}

function groupKey(daysAgo: number): LectureGroupKey {
  if (daysAgo < DAYS_PER_WEEK) return "thisWeek";
  if (daysAgo < 2 * DAYS_PER_WEEK) return "lastWeek";
  return "earlier";
}

/** Splits lectures by calendar days since publishing in India time, keeping their order and dropping empty groups. */
export function groupLecturesByWeek(lectures: readonly StudentLectureSummary[], now: Date): LectureGroup[] {
  const today = kolkataDayNumber(now);
  const byKey = new Map<LectureGroupKey, StudentLectureSummary[]>();
  for (const lecture of lectures) {
    const key = groupKey(today - kolkataDayNumber(new Date(lecture.publishedAt)));
    byKey.set(key, [...(byKey.get(key) ?? []), lecture]);
  }
  return GROUP_ORDER.flatMap((key) => {
    const grouped = byKey.get(key);
    return grouped ? [{ key, lectures: grouped }] : [];
  });
}
