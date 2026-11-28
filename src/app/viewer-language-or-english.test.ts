import { afterEach, describe, expect, it, vi } from "vitest";
import { DatabaseNotConfiguredError } from "@/db/client";
import { viewerLanguageOrEnglish } from "./viewer-language-or-english";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), viewerLanguage: vi.fn() }));

vi.mock("@/server/auth/session", () => ({ getSession: mocks.getSession }));
vi.mock("@/i18n/viewer-language", () => ({ viewerLanguage: mocks.viewerLanguage }));

afterEach(() => {
  mocks.getSession.mockReset();
  mocks.viewerLanguage.mockReset();
  vi.restoreAllMocks();
});

const student = { userId: "00000000-0000-4000-8000-000000000002", name: "Aarav", role: "student" } as const;

describe("viewerLanguageOrEnglish", () => {
  it("is the signed-in student's chosen language", async () => {
    mocks.getSession.mockResolvedValue(student);
    mocks.viewerLanguage.mockResolvedValue("hi");

    expect(await viewerLanguageOrEnglish()).toBe("hi");
    expect(mocks.viewerLanguage).toHaveBeenCalledWith(student);
  });

  it("is English when the database is not configured", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSession.mockResolvedValue(student);
    mocks.viewerLanguage.mockRejectedValue(new DatabaseNotConfiguredError());

    expect(await viewerLanguageOrEnglish()).toBe("en");
  });

  it("is English when the session cannot be read", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getSession.mockRejectedValue(new Error("cookies unavailable"));

    expect(await viewerLanguageOrEnglish()).toBe("en");
    expect(mocks.viewerLanguage).not.toHaveBeenCalled();
  });
});
