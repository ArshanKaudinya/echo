import type { TranscriptLine } from "@/contracts/lines";
import type { KeyMoment } from "@/contracts/moments";

/**
 * The title of each titled moment, keyed by the line it falls in: the last line starting at or before it. `lines` are
 * in lecture order. Moments before the first line belong to no line.
 */
export function titledMomentsByLine(
  lines: readonly Pick<TranscriptLine, "id" | "startMs">[],
  moments: readonly KeyMoment[],
): Map<string, string> {
  const byLine = new Map<string, string>();
  for (const moment of moments) {
    if (moment.title === null) continue;
    const line = lines.findLast((candidate) => candidate.startMs <= moment.atMs);
    if (line && !byLine.has(line.id)) byLine.set(line.id, moment.title);
  }
  return byLine;
}
