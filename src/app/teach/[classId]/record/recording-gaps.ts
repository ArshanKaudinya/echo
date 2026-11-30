import type { LectureCoverage } from "@/contracts/teacher";
import type { Messages } from "@/i18n/messages";

/**
 * What the teacher must accept before sharing, one sentence each: parts that never arrived and parts without captions.
 * A part with no speech is complete, so it is never a gap.
 */
export function recordingGaps(coverage: LectureCoverage, copy: Messages["record"]): string[] {
  const gaps: string[] = [];
  if (coverage.missingPositions.length > 0) {
    gaps.push(copy.partsMissing(coverage.missingPositions, coverage.expectedParts ?? coverage.receivedParts));
  }
  if (coverage.failedParts > 0) gaps.push(copy.partsUncaptioned(coverage.failedParts));
  return gaps;
}
