import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { SessionUser } from "@/contracts/session";
import { getSessionSecret } from "./session-secret";
import { SESSION_MAX_AGE_SECONDS, signSessionToken, verifySessionToken } from "./session-token";
import { SESSION_COOKIE } from "./session-cookie";


export const getSession = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token, getSessionSecret());
});

/** For pages: sends anyone who is not signed in back to the sign-in screen. */
export async function requireSession(): Promise<SessionUser> {
  const user = await getSession();
  if (!user) redirect("/");
  return user;
}

export async function startSession(user: SessionUser, request: Request): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, await signSessionToken(user, getSessionSecret()), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
    secure: isHttpsRequest(request),
  });
}

export async function endSession(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

// Browsers drop Secure cookies on plain http://localhost, which Docker serves.
function isHttpsRequest(request: Request): boolean {
  const forwardedProtocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  if (forwardedProtocol) return forwardedProtocol === "https";
  return new URL(request.url).protocol === "https:";
}
