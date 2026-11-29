import { afterEach, describe, expect, it, vi } from "vitest";
import { authBaseURL } from "./auth";

vi.mock("server-only", () => ({}));

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("authBaseURL", () => {
  it("uses http on a local server, so the session cookie isn't Secure and Safari keeps it", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BETTER_AUTH_URL", "");

    expect(authBaseURL()).toMatchObject({ protocol: "http", fallback: "http://localhost:3000" });
  });

  it("uses http for docker compose's configured local URL", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");

    expect(authBaseURL().protocol).toBe("http");
  });

  it("uses https on Vercel, even before BETTER_AUTH_URL is set", () => {
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("BETTER_AUTH_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "echo.example.com");

    expect(authBaseURL()).toMatchObject({ protocol: "https" });
    expect(authBaseURL().allowedHosts).toContain("echo.example.com");
  });

  it("uses https for a self-hosted server configured with an https URL", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BETTER_AUTH_URL", "https://echo.school.example");

    expect(authBaseURL()).toMatchObject({ protocol: "https", fallback: "https://echo.school.example" });
    expect(authBaseURL().allowedHosts).toContain("echo.school.example");
  });
});
