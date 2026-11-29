import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { requireSession } from "./session";
import { SESSION_MAX_AGE_SECONDS, signSessionToken } from "./session-token";

const request = vi.hoisted(() => ({ cookie: undefined as string | undefined, headers: new Headers() }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => (request.cookie === undefined ? undefined : { value: request.cookie }) }),
  headers: async () => request.headers,
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));

afterEach(() => {
  request.cookie = undefined;
  request.headers = new Headers();
});

const LECTURE_PATH = "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d";

describe("requireSession", () => {
  it("returns the signed-in user", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-with-enough-entropy");
    const riya: SessionUser = { userId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21", name: "Riya", role: "student" };
    request.cookie = await signSessionToken(riya, "test-secret-with-enough-entropy");

    expect(await requireSession()).toEqual(riya);
  });

  it("sends a visitor with an expired cookie to sign-in with the lecture as next", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-with-enough-entropy");
    request.cookie = await signSessionToken(
      { userId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21", name: "Riya", role: "student" },
      "test-secret-with-enough-entropy",
      Date.now() - (SESSION_MAX_AGE_SECONDS + 60) * 1000,
    );
    request.headers = new Headers({ "x-echo-request-path": LECTURE_PATH });

    expect(await requireSession().catch((error: Error) => error.message)).toBe(
      `redirect /?next=${encodeURIComponent(LECTURE_PATH)}`,
    );
  });

  it("sends a visitor to plain sign-in on a page the proxy did not pass a path for", async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-with-enough-entropy");
    request.cookie = "not-a-token";

    expect(await requireSession().catch((error: Error) => error.message)).toBe("redirect /");
  });
});
