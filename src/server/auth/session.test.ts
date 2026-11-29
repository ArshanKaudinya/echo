import { afterEach, describe, expect, it, vi } from "vitest";
import { getAuth } from "./auth";
import { getAccount, getSession, requireSession } from "./session";

type SessionReply = { user: { id: string; name: string; email: string; role: string | null } } | null;

const request = vi.hoisted(() => ({ headers: new Headers(), session: null as SessionReply }));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => request.headers }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`redirect ${path}`);
  },
}));
vi.mock("./auth", () => ({ getAuth: vi.fn(() => ({ api: { getSession: async () => request.session } })) }));

afterEach(() => {
  request.headers = new Headers();
  request.session = null;
  vi.mocked(getAuth).mockClear();
});

const SESSION_COOKIE = "echo.session_token=token.signature";

const RIYA_ID = "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21";
const LECTURE_PATH = "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d";

describe("requireSession", () => {
  it("returns the signed-in user", async () => {
    request.headers = new Headers({ cookie: SESSION_COOKIE });
    request.session = { user: { id: RIYA_ID, name: "Riya", email: "riya@example.com", role: "student" } };

    expect(await requireSession()).toEqual({ userId: RIYA_ID, name: "Riya", role: "student" });
  });

  it("sends a signed-out visitor to sign-in, keeping the path the proxy passed on", async () => {
    request.headers = new Headers({ "x-echo-request-path": LECTURE_PATH });

    await expect(requireSession()).rejects.toThrow(`redirect /?${new URLSearchParams({ next: LECTURE_PATH })}`);
  });

  it("sends a signed-out visitor to plain sign-in when no path was passed on", async () => {
    await expect(requireSession()).rejects.toThrow("redirect /");
  });

  it("sends someone who signed up with Google but hasn't chosen a role to choose one", async () => {
    request.headers = new Headers({ cookie: SESSION_COOKIE });
    request.session = { user: { id: RIYA_ID, name: "Riya", email: "riya@example.com", role: null } };

    await expect(requireSession()).rejects.toThrow("redirect /welcome");
  });
});

describe("getSession", () => {
  it("treats an account without a role as signed out", async () => {
    request.headers = new Headers({ cookie: SESSION_COOKIE });
    request.session = { user: { id: RIYA_ID, name: "Riya", email: "riya@example.com", role: null } };

    expect(await getSession()).toBeNull();
  });

  it("treats an unknown role as no role", async () => {
    request.headers = new Headers({ cookie: SESSION_COOKIE });
    request.session = { user: { id: RIYA_ID, name: "Riya", email: "riya@example.com", role: "parent" } };

    expect(await getSession()).toBeNull();
  });
});

describe("getAccount", () => {
  it("answers a visitor without a session cookie without building auth, so no database is needed", async () => {
    request.headers = new Headers({ cookie: "theme=dark" });

    expect(await getAccount()).toBeNull();
    expect(getAuth).not.toHaveBeenCalled();
  });

  it("treats a cookie the database no longer knows as signed out", async () => {
    request.headers = new Headers({ cookie: SESSION_COOKIE });

    expect(await getAccount()).toBeNull();
    expect(getAuth).toHaveBeenCalled();
  });
});
