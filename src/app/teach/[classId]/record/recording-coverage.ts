import { formatClock } from "@/app/_shared/format";
import type { LectureCoverage } from "@/contracts/teacher";
import { isSettled, type ChunkUpload } from "./upload-queue";

export type TimeRange = { startMs: number; endMs: number };

/** How much of a recording reached Echo, counted in parts (one per recorded chunk). */
export type RecordingCoverage = {
  recorded: number;
  received: number;
  captioned: number;
  sending: number;
  /** Refused parts still kept on this device, which the teacher can send again or leave out. */
  refused: { count: number; reason: string } | null;
  /** Stretches of the recording, in order, that students won't get; adjacent missing parts are merged. */
  missing: TimeRange[];
};

/** `retranscribed` is the server's count after "Retry captions", which supersedes what the uploads reported. */
export function recordingCoverageOf(
  uploads: readonly ChunkUpload[],
  retranscribed: LectureCoverage | null,
): RecordingCoverage {
  const received = uploads.filter((upload) => upload.state.kind === "uploaded");
  const refusals = uploads.flatMap((upload) => (upload.state.kind === "rejected" ? [upload.state.message] : []));
  return {
    recorded: uploads.length,
    received: received.length,
    captioned:
      retranscribed?.captionedParts ??
      received.filter((upload) => upload.state.kind === "uploaded" && upload.state.transcription === "transcribed").length,
    sending: uploads.filter((upload) => !isSettled(upload.state)).length,
    refused: refusals[0] === undefined ? null : { count: refusals.length, reason: refusals[0] },
    missing: missingRangesOf(uploads),
  };
}

function missingRangesOf(uploads: readonly ChunkUpload[]): TimeRange[] {
  const ranges: TimeRange[] = [];
  let previousPosition: number | null = null;
  for (const upload of uploads) {
    if (upload.state.kind === "uploaded") continue;
    const last = ranges.at(-1);
    if (last && previousPosition === upload.position - 1) last.endMs = upload.endMs;
    else ranges.push({ startMs: upload.startMs, endMs: upload.endMs });
    previousPosition = upload.position;
  }
  return ranges;
}

export function hasGaps(coverage: RecordingCoverage): boolean {
  return coverage.received < coverage.recorded || coverage.captioned < coverage.received;
}

/** e.g. "1:00–1:30, 3:00–4:00" */
export function formatTimeRanges(ranges: readonly TimeRange[]): string {
  return ranges.map((range) => `${formatClock(range.startMs)}–${formatClock(range.endMs)}`).join(", ");
}
