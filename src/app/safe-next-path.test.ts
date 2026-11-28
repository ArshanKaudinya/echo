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

  it("rejects other Echo pages", () => {
    expect(safeNextPath("/classes")).toBeNull();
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
