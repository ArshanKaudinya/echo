import { describe, expect, it } from "vitest";
import type { Segment } from "@/contracts/segments";
import { segmentsWithText } from "./publish-lecture";

function segment(position: number, text: string, transcription: Segment["transcription"]): Segment {
  return {
    id: `00000000-0000-4000-8000-00000000000${position}`,
    lectureId: "c1d2e3f4-a5b6-4c7d-8e9f-0a1b2c3d4e5f",
    position,
    startMs: position * 30_000,
    endMs: (position + 1) * 30_000,
    text,
    transcription,
    audioUrl: `/api/audio/lectures/x/000${position}.webm`,
  };
}

describe("segmentsWithText", () => {
  it("keeps segments with text, in order", () => {
    const kept = segmentsWithText([
      segment(0, "Pressure shifts it.", "transcribed"),
      segment(1, "", "key_not_set"),
      segment(2, "", "failed"),
      segment(3, "   ", "transcribed"),
      segment(4, "Fewer moles of gas.", "transcribed"),
    ]);

    expect(kept.map(({ position }) => position)).toEqual([0, 4]);
  });

  it("returns nothing when no segment has text", () => {
    expect(segmentsWithText([segment(0, "", "key_not_set")])).toEqual([]);
  });
});
