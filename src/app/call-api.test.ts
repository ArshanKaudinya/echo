import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { callApi, isOffline, jsonPost } from "./call-api";

const Greeting = z.object({ greeting: z.string() });

function stubWindow() {
  const assign = vi.fn();
  vi.stubGlobal("window", { location: { origin: "https://echo.example", assign } });
  return assign;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("callApi", () => {
  it("returns the parsed body of a successful reply", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ greeting: "namaste" })));

    expect(await callApi("/api/greeting", { method: "GET" }, Greeting)).toEqual({
      ok: true,
      data: { greeting: "namaste" },
    });
  });

  it("reports a request that never reached Echo as offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );

    const result = await callApi("/api/greeting", { method: "GET" }, Greeting);

    expect(result.ok).toBe(false);
    expect(!result.ok && isOffline(result.failure)).toBe(true);
  });

  it("passes on the server's error code and message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "not_found", message: "No class has that code." } }, { status: 404 }),
      ),
    );

    expect(await callApi("/api/classes/join", jsonPost({ code: "AB12CD" }), Greeting)).toEqual({
      ok: false,
      failure: { status: 404, code: "not_found", message: "No class has that code." },
    });
  });

  it("reports a successful reply in the wrong shape as unexpected", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ farewell: "bye" })));

    expect(await callApi("/api/greeting", { method: "GET" }, Greeting)).toEqual({
      ok: false,
      failure: { status: 200, code: null, message: "Echo sent a reply it didn't understand. Please try again." },
    });
  });

  it("sends the browser to sign-in when the session has expired", async () => {
    const assign = stubWindow();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "unauthenticated", message: "Sign in to vote on a doubt." } }, { status: 401 }),
      ),
    );

    const result = await callApi("/api/doubts/00000000-0000-4000-8000-000000000003/vote", jsonPost({}), Greeting);

    expect(assign).toHaveBeenCalledWith(new URL("https://echo.example/?expired=1"));
    expect(result).toEqual({
      ok: false,
      failure: { status: 401, code: "unauthenticated", message: "Sign in to vote on a doubt." },
    });
  });

  it("stays on the page and reports the 401 when the caller asks for that", async () => {
    const assign = stubWindow();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Response.json({ error: { code: "unauthenticated", message: "Sign in again." } }, { status: 401 }),
      ),
    );

    const call = await callApi("/api/lectures/x/segments", { method: "POST" }, Greeting, "report");

    expect(assign).not.toHaveBeenCalled();
    expect(call).toEqual({ ok: false, failure: { status: 401, code: "unauthenticated", message: "Sign in again." } });
  });

  it("stays on the page for a 401 with another code", async () => {
    const assign = stubWindow();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "forbidden", message: "Not your class." } }, { status: 401 })),
    );

    await callApi("/api/classes", { method: "GET" }, Greeting);

    expect(assign).not.toHaveBeenCalled();
  });

  it("stays on the page when a signed-in user is forbidden", async () => {
    const assign = stubWindow();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ error: { code: "forbidden", message: "Teachers only." } }, { status: 403 })),
    );

    await callApi("/api/classes", { method: "POST" }, Greeting);

    expect(assign).not.toHaveBeenCalled();
  });
});
