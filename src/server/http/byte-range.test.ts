import { describe, expect, it } from "vitest";
import { parseByteRange } from "./byte-range";

describe("parseByteRange", () => {
  it("parses a closed range", () => {
    expect(parseByteRange("bytes=0-1")).toEqual({ start: 0, end: 1 });
  });

  it("parses an open-ended range", () => {
    expect(parseByteRange("bytes=1024-")).toEqual({ start: 1024 });
  });

  it("accepts the unit in any case", () => {
    expect(parseByteRange("Bytes=5-9")).toEqual({ start: 5, end: 9 });
  });

  it("ignores a missing header", () => {
    expect(parseByteRange(null)).toBeNull();
  });

  it("ignores suffix ranges", () => {
    expect(parseByteRange("bytes=-500")).toBeNull();
  });

  it("ignores multi-part ranges", () => {
    expect(parseByteRange("bytes=0-1,5-9")).toBeNull();
  });

  it("ignores a range whose end comes before its start", () => {
    expect(parseByteRange("bytes=9-5")).toBeNull();
  });

  it("ignores other units and garbage", () => {
    expect(parseByteRange("items=0-1")).toBeNull();
    expect(parseByteRange("bytes=abc")).toBeNull();
    expect(parseByteRange("bytes=99999999999999999999-")).toBeNull();
  });
});
