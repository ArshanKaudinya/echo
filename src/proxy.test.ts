import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { config, signInRedirect } from "./proxy";

describe("signInRedirect", () => {
  it("sends a signed-out visitor to sign-in with the join link as next", () => {
    const target = signInRedirect(new URL("https://echo.example/join?code=3XAM8H"), false);

    expect(target?.href).toBe("https://echo.example/?next=%2Fjoin%3Fcode%3D3XAM8H");
  });

  it("keeps a bare /join as next when the link has no code", () => {
    const target = signInRedirect(new URL("https://echo.example/join"), false);

    expect(target?.href).toBe("https://echo.example/?next=%2Fjoin");
  });

  it("lets a visitor with a session cookie through", () => {
    expect(signInRedirect(new URL("https://echo.example/join?code=3XAM8H"), true)).toBeNull();
  });
});

describe("proxy matcher", () => {
  it("runs on the join page", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/join?code=3XAM8H" })).toBe(true);
  });

  it("leaves every other page alone", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, url: "/settings" })).toBe(false);
    expect(unstable_doesMiddlewareMatch({ config, url: "/api/classes/join" })).toBe(false);
  });
});
