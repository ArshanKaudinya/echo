import type { AnswerReference } from "@/contracts/questions";
import { formatDayLongMonth } from "@/app/_shared/format";
import { buildsOnLine } from "./ask-copy";

export interface ArrangedReferences {
  references: AnswerReference[];
  /** Shown above the second card and spoken after the answer; null unless it comes from an earlier day's class. */
  buildsOnLine: string | null;
}

/** Two references from classes on different days read as today's class first, then the earlier one it builds on. */
export function arrangeReferences(references: readonly AnswerReference[]): ArrangedReferences {
  const [first, second] = references;
  if (!first || !second || first.lectureId === second.lectureId) return { references: [...references], buildsOnLine: null };

  const [later, earlier] =
    Date.parse(first.lectureStartedAt) >= Date.parse(second.lectureStartedAt) ? [first, second] : [second, first];
  const earlierDay = formatDayLongMonth(earlier.lectureStartedAt);
  if (earlierDay === formatDayLongMonth(later.lectureStartedAt)) return { references: [...references], buildsOnLine: null };
  return { references: [later, earlier], buildsOnLine: buildsOnLine(earlierDay) };
}
