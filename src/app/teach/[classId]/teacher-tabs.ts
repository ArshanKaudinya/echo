import type { NavTab } from "@/components/ui/nav-tabs";

/** `segments` are the route segments below `/teach/[classId]`; Lectures stays active on that class's lecture pages. */
export function teacherTabs(
  classId: string,
  segments: readonly string[],
  labels: { lectures: string; record: string },
): NavTab[] {
  const recording = segments[0] === "record";
  return [
    { href: `/teach/${classId}`, label: labels.lectures, active: !recording },
    { href: `/teach/${classId}/record`, label: labels.record, active: recording },
  ];
}
