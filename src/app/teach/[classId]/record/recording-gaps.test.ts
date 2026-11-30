import { describe, expect, it } from "vitest";
import { recordMessages } from "@/i18n/messages/record";
import { recordingGaps } from "./recording-gaps";

const copy = recordMessages.en;

describe("recordingGaps", () => {
  it("names nothing for a recording that arrived whole, even with a part that had no speech", () => {
    expect(
      recordingGaps(
        { expectedParts: 3, receivedParts: 3, captionedParts: 2, silentParts: 1, failedParts: 0, missingPositions: [] },
        copy,
      ),
    ).toEqual([]);
  });

  it("names the one missing part by its number, counting from 1", () => {
    expect(
      recordingGaps(
        { expectedParts: 5, receivedParts: 4, captionedParts: 4, silentParts: 0, failedParts: 0, missingPositions: [2] },
        copy,
      ),
    ).toEqual(["Part 3 of 5 is missing"]);
  });

  it("lists several missing parts, then the parts without captions", () => {
    expect(
      recordingGaps(
        { expectedParts: 6, receivedParts: 3, captionedParts: 2, silentParts: 0, failedParts: 1, missingPositions: [0, 3, 5] },
        copy,
      ),
    ).toEqual(["Parts 1, 4 and 6 of 6 are missing", "1 part has no captions"]);
  });

  it("names uncaptioned parts of a lecture recorded before parts were counted", () => {
    expect(
      recordingGaps(
        { expectedParts: null, receivedParts: 4, captionedParts: 2, silentParts: 0, failedParts: 2, missingPositions: [] },
        copy,
      ),
    ).toEqual(["2 parts have no captions"]);
  });

  it("says the same in Hindi", () => {
    expect(
      recordingGaps(
        { expectedParts: 5, receivedParts: 3, captionedParts: 2, silentParts: 0, failedParts: 1, missingPositions: [1, 2] },
        recordMessages.hi,
      ),
    ).toEqual(["5 में से हिस्से 2 और 3 नहीं मिले", "1 हिस्से का कैप्शन नहीं है"]);
  });
});
