import { describe, expect, it } from "vitest";
import { joinPageView } from "./join-page-view";

const chemistry = {
  id: "0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
  name: "Class 11-B",
  subject: "Chemistry",
  teacherName: "Ms. Verma",
};

describe("joinPageView", () => {
  it("offers a member the invited class instead of joining it again", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: chemistry,
        lookupLimited: false,
        joinedClassIds: [chemistry.id],
        next: undefined,
      }),
    ).toEqual({
      kind: "invited",
      invitedClass: chemistry,
      code: "3XAM8H",
      isMember: true,
      destination: "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
    });
  });

  it("asks a student from another class to join", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: chemistry,
        lookupLimited: false,
        joinedClassIds: ["9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f"],
        next: undefined,
      }),
    ).toMatchObject({ kind: "invited", isMember: false });
  });

  it("lands a member on the lecture the invite names", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: chemistry,
        lookupLimited: false,
        joinedClassIds: [chemistry.id],
        next: "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
      }),
    ).toMatchObject({
      destination:
        "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
    });
  });

  it("lands a new member on the lecture the invite names", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: chemistry,
        lookupLimited: false,
        joinedClassIds: [],
        next: "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
      }),
    ).toMatchObject({
      isMember: false,
      destination:
        "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
    });
  });

  it("ignores a next that points at a lecture in another class", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: chemistry,
        lookupLimited: false,
        joinedClassIds: [],
        next: "/classes/9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d",
      }),
    ).toMatchObject({
      destination: "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d",
    });
  });

  it("says no class has the code when a well-formed code finds nothing", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: null,
        lookupLimited: false,
        joinedClassIds: [],
        next: undefined,
      }),
    ).toEqual({
      kind: "enter_code",
      notice: "not_found",
    });
  });

  it("asks for a code when the link has none or a malformed one", () => {
    expect(
      joinPageView({
        code: null,
        invitedClass: null,
        lookupLimited: false,
        joinedClassIds: [],
        next: undefined,
      }),
    ).toEqual({
      kind: "enter_code",
      notice: "hint",
    });
  });

  it("asks a student who has looked up too many codes to wait, without saying whether this one exists", () => {
    expect(
      joinPageView({
        code: "3XAM8H",
        invitedClass: null,
        lookupLimited: true,
        joinedClassIds: [],
        next: undefined,
      }),
    ).toEqual({ kind: "enter_code", notice: "too_many_tries" });
  });
});
