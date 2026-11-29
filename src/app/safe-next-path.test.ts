import { describe, expect, it } from "vitest";
import { safeNextPath } from "./safe-next-path";

describe("safeNextPath", () => {
  it("allows the join page on its own", () => {
    expect(safeNextPath("/join")).toBe("/join");
  });

  it("allows the join page with a class code", () => {
    expect(safeNextPath("/join?code=AB12CD")).toBe("/join?code=AB12CD");
  });

  it("upper-cases a class code typed in lower case", () => {
    expect(safeNextPath("/join?code=ab12cd")).toBe("/join?code=AB12CD");
  });

  it("is null when next is missing", () => {
    expect(safeNextPath(undefined)).toBeNull();
  });

  it("is null when next is repeated", () => {
    expect(safeNextPath(["/join", "/join"])).toBeNull();
  });

  it("rejects an absolute URL to another site", () => {
    expect(safeNextPath("https://evil.example/join")).toBeNull();
  });

  it("rejects a protocol-relative URL", () => {
    expect(safeNextPath("//evil.example/join")).toBeNull();
  });

  it("rejects a backslash that browsers read as a protocol-relative URL", () => {
    expect(safeNextPath("/\\evil.example/join")).toBeNull();
  });

  it("rejects a javascript: URL", () => {
    expect(safeNextPath("javascript:alert(1)")).toBeNull();
  });

  it("allows a class page", () => {
    expect(safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d")).toBe(
      "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
    );
  });

  it("allows a lecture page, the link a teacher copies for students", () => {
    expect(
      safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d"),
    ).toBe("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d");
  });

  it("rejects a class id that is not a uuid", () => {
    expect(safeNextPath("/classes/science")).toBeNull();
  });

  it("rejects a lecture id that is not a uuid", () => {
    expect(safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/latest")).toBeNull();
  });

  it("rejects other pages inside a class", () => {
    expect(safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/doubts")).toBeNull();
  });

  it("rejects paths below a lecture page", () => {
    expect(
      safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d/x"),
    ).toBeNull();
  });

  it("rejects a query on a lecture page", () => {
    expect(
      safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d?line=3"),
    ).toBeNull();
  });

  it("rejects a hash on a class page", () => {
    expect(safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d#top")).toBeNull();
  });

  it("rejects a dot segment that climbs out of a class page", () => {
    expect(safeNextPath("/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/../../teach")).toBeNull();
  });

  it("rejects the class list and the teacher's pages", () => {
    expect(safeNextPath("/classes")).toBeNull();
    expect(safeNextPath("/teach/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d")).toBeNull();
  });

  it("rejects paths under the join page", () => {
    expect(safeNextPath("/join/AB12CD")).toBeNull();
  });

  it("rejects a dot segment that resolves elsewhere", () => {
    expect(safeNextPath("/join/../teach")).toBeNull();
  });

  it("rejects a class code in the wrong format", () => {
    expect(safeNextPath("/join?code=AB12")).toBeNull();
  });

  it("rejects query parameters other than the code", () => {
    expect(safeNextPath("/join?code=AB12CD&next=https://evil.example")).toBeNull();
  });

  it("rejects a repeated code", () => {
    expect(safeNextPath("/join?code=AB12CD&code=ZZ99ZZ")).toBeNull();
  });
});
