import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy, signInRedirect, withRequestPath } from "./proxy";

const LECTURE_PATH = "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d/lectures/5a6b7c8d-1e2f-4a3b-8c4d-9e0f1a2b3c4d";

describe("signInRedirect", () => {
  it("sends a signed-out visitor to sign-in with the join link as next", () => {
    const target = signInRedirect(new URL("https://echo.example/join?code=3XAM8H"), false);

    expect(target?.href).toBe("https://echo.example/?next=%2Fjoin%3Fcode%3D3XAM8H");
  });

  it("keeps a bare /join as next when the link has no code", () => {
    const target = signInRedirect(new URL("https://echo.example/join"), false);

    expect(target?.href).toBe("https://echo.example/?next=%2Fjoin");
  });

  it("sends a fresh visitor to a lecture link to sign-in with the lecture as next", () => {
    const target = signInRedirect(new URL(`https://echo.example${LECTURE_PATH}`), false);

    expect(target?.searchParams.get("next")).toBe(LECTURE_PATH);
    expect(target?.pathname).toBe("/");
  });

  it("lets a visitor with a session cookie through", () => {
    expect(signInRedirect(new URL("https://echo.example/join?code=3XAM8H"), true)).toBeNull();
  });
});

describe("withRequestPath", () => {
  it("adds the requested path and keeps the other request headers", () => {
    const forwarded = withRequestPath(
      new URL(`https://echo.example${LECTURE_PATH}`),
      new Headers({ cookie: "echo.session_token=abc", "x-echo-request-path": "/teach" }),
    );

    expect(forwarded.get("x-echo-request-path")).toBe(LECTURE_PATH);
    expect(forwarded.get("cookie")).toBe("echo.session_token=abc");
  });
});

describe("proxy", () => {
  it("redirects a lecture link without a session cookie to sign-in", () => {
    const response = proxy(new NextRequest(`https://echo.example${LECTURE_PATH}`));

    expect(response.status).toBe(307);
    expect(new URL(response.headers.get("location")!).searchParams.get("next")).toBe(LECTURE_PATH);
  });

  it("lets a lecture link with a session cookie through to the page", () => {
    const response = proxy(
      new NextRequest(`https://echo.example${LECTURE_PATH}`, { headers: { cookie: "echo.session_token=abc" } }),
    );

    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});

describe("proxy matcher", () => {
  it("runs on the join page", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/join?code=3XAM8H" })).toBe(true);
  });

  it("runs on class and lecture pages", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/classes/0b3c7d2e-8f41-4a6b-9c5d-2e1f0a9b8c7d" })).toBe(true);
    expect(unstable_doesMiddlewareMatch({ config, url: LECTURE_PATH })).toBe(true);
  });

  it("leaves every other page alone", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, url: "/settings" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, url: "/teach" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, url: "/api/classes/join" })).toBe(false);
  });
});
