/** Where switching to another class goes from the current student segments: My doubts stays on My doubts; anything else opens the class's lectures. */
export function classSwitchHref(segments: readonly string[], targetClassId: string): string {
  const [, , section] = segments;
  return section === "doubts" ? `/classes/${targetClassId}/doubts` : `/classes/${targetClassId}`;
}
