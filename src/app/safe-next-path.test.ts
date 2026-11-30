import { describe, expect, it } from "vitest";
import { invitedClassPath, safeNextPath } from "./safe-next-path";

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

  it("keeps a join link's destination, so signing in from an invite still lands on the lecture", () => {
    expect(
      safeNextPath(
        "/join?code=AB12CD&next=%2Fclasses%2F0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d%2Flectures%2F5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
      ),
    ).toBe(
      "/join?code=AB12CD&next=/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
    );
  });

  it("rejects a join destination that is not a class or lecture page", () => {
    expect(safeNextPath("/join?code=AB12CD&next=%2Fteach")).toBeNull();
  });

  it("rejects a join destination that is another join link", () => {
    expect(safeNextPath("/join?code=AB12CD&next=%2Fjoin%3Fcode%3DZZ99ZZ")).toBeNull();
  });

  it("rejects a join destination without a class code", () => {
    expect(safeNextPath("/join?next=%2Fclasses%2F0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d")).toBeNull();
  });
});

describe("invitedClassPath", () => {
  const classId = "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d";

  it("opens the invited class's lecture named in next", () => {
    expect(invitedClassPath(`/classes/${classId}/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d`, classId)).toBe(
      `/classes/${classId}/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d`,
    );
  });

  it("opens the class page when next is missing", () => {
    expect(invitedClassPath(undefined, classId)).toBe(`/classes/${classId}`);
  });

  it("ignores a lecture in another class and opens the invited class", () => {
    expect(
      invitedClassPath("/classes/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d", classId),
    ).toBe(`/classes/${classId}`);
  });

  it("ignores a class id that only starts with the invited one", () => {
    expect(invitedClassPath(`/classes/${classId}0/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d`, classId)).toBe(
      `/classes/${classId}`,
    );
  });

  it("ignores a next that leaves the invited class's pages", () => {
    expect(invitedClassPath(`/classes/${classId}/doubts`, classId)).toBe(`/classes/${classId}`);
    expect(invitedClassPath("https://evil.example/", classId)).toBe(`/classes/${classId}`);
  });
});
