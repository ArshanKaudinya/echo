import type { NavTab } from "@/components/ui/nav-tabs";

function isRecording(segments: readonly string[]): boolean {
  return segments[0] === "record";
}

/** `segments` are the route segments below `/teach/[classId]`; Lectures stays active on that class's lecture pages. */
export function teacherTabs(
  classId: string,
  segments: readonly string[],
  labels: { lectures: string; record: string },
): NavTab[] {
  const recording = isRecording(segments);
  return [
    { href: `/teach/${classId}`, label: labels.lectures, active: !recording },
    { href: `/teach/${classId}/record`, label: labels.record, active: recording },
  ];
}

/** The same section in another class. A lecture belongs to one class, so its page maps to the other class's page. */
export function classSectionHref(classId: string, segments: readonly string[]): string {
  return isRecording(segments) ? `/teach/${classId}/record` : `/teach/${classId}`;
}
