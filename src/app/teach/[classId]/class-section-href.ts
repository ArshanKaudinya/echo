/**
 * The same section in another class. `segments` are the route segments below `/teach/[classId]`. A lecture belongs to
 * one class, so its page maps to the other class's page.
 */
export function classSectionHref(classId: string, segments: readonly string[]): string {
  return segments[0] === "record" ? `/teach/${classId}/record` : `/teach/${classId}`;
}
