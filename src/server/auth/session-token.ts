import "server-only";
import { z } from "zod";
import { SessionUser } from "@/contracts/session";

export const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

const SessionPayload = SessionUser.extend({ iat: z.number().int().nonnegative() });
type SessionPayload = z.infer<typeof SessionPayload>;

const encoder = new TextEncoder();

function importSigningKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function signSessionToken(user: SessionUser, secret: string, now = Date.now()): Promise<string> {
  const payload: SessionPayload = {
    userId: user.userId,
    name: user.name,
    role: user.role,
    iat: Math.floor(now / 1000),
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = await crypto.subtle.sign("HMAC", await importSigningKey(secret), encoder.encode(encodedPayload));
  return `${encodedPayload}.${Buffer.from(signature).toString("base64url")}`;
}

/** Resolves null for any token that is malformed, forged, or older than the session max age. */
export async function verifySessionToken(
  token: string,
  secret: string,
  now = Date.now(),
): Promise<SessionUser | null> {
  const parts = token.split(".");
  const [encodedPayload, encodedSignature] = parts;
  if (parts.length !== 2 || !encodedPayload || !encodedSignature) return null;

  // subtle.verify compares the signature in constant time.
  const isAuthentic = await crypto.subtle.verify(
    "HMAC",
    await importSigningKey(secret),
    new Uint8Array(Buffer.from(encodedSignature, "base64url")),
    encoder.encode(encodedPayload),
  );
  if (!isAuthentic) return null;

  const payload = SessionPayload.safeParse(parseJson(Buffer.from(encodedPayload, "base64url").toString("utf8")));
  if (!payload.success) return null;

  const { iat, ...user } = payload.data;
  if (Math.floor(now / 1000) - iat > SESSION_MAX_AGE_SECONDS) return null;
  return user;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
