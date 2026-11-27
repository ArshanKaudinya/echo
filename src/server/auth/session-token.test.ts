import { describe, expect, it } from "vitest";
import type { SessionUser } from "@/contracts/session";
import { SESSION_MAX_AGE_SECONDS, signSessionToken, verifySessionToken } from "./session-token";

const secret = "test-secret-with-enough-entropy";
const riya: SessionUser = { userId: "8b0f7a4e-2f0e-4b8e-9a51-0c6a3c5f7d21", name: "Riya", role: "student" };

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

describe("session token", () => {
  it("round-trips the signed-in user", async () => {
    const token = await signSessionToken(riya, secret);
    expect(await verifySessionToken(token, secret)).toEqual(riya);
  });

  it("round-trips names outside ASCII", async () => {
    const user: SessionUser = { ...riya, name: "प्रिया" };
    const token = await signSessionToken(user, secret);
    expect(await verifySessionToken(token, secret)).toEqual(user);
  });

  it("rejects a payload changed after signing", async () => {
    const token = await signSessionToken(riya, secret);
    const [, signature] = token.split(".");
    const forgedPayload = encode({ ...riya, role: "teacher", iat: Math.floor(Date.now() / 1000) });
    expect(await verifySessionToken(`${forgedPayload}.${signature}`, secret)).toBeNull();
  });

  it("rejects a token signed with a different secret", async () => {
    const token = await signSessionToken(riya, "some-other-secret");
    expect(await verifySessionToken(token, secret)).toBeNull();
  });

  it("rejects malformed values", async () => {
    const token = await signSessionToken(riya, secret);
    for (const value of ["", ".", "abc", `${token}.extra`, `.${token.split(".")[1]}`, `${token.split(".")[0]}.`]) {
      expect(await verifySessionToken(value, secret)).toBeNull();
    }
  });

  it("rejects a correctly signed payload that is not a session", async () => {
    const token = await signSessionToken({ ...riya, userId: "not-a-uuid" }, secret);
    expect(await verifySessionToken(token, secret)).toBeNull();
  });

  it("rejects a token older than the session max age", async () => {
    const issuedAt = Date.UTC(2026, 0, 1);
    const token = await signSessionToken(riya, secret, issuedAt);
    const justValid = issuedAt + SESSION_MAX_AGE_SECONDS * 1000;
    expect(await verifySessionToken(token, secret, justValid)).toEqual(riya);
    expect(await verifySessionToken(token, secret, justValid + 1000)).toBeNull();
  });
});
