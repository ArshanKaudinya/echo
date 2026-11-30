import "server-only";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { ROLES, type Role } from "@/contracts/enums";
import type { SessionUser } from "@/contracts/session";
import { getAuth } from "./auth";
import { AUTH_COOKIE_PREFIX } from "./auth-cookie";
import { REQUEST_PATH_HEADER } from "./request-path-header";

/** Whoever is signed in, or null; a session whose user has no valid role counts as signed out. */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const requestHeaders = await headers();
  if (getSessionCookie(requestHeaders, { cookiePrefix: AUTH_COOKIE_PREFIX }) === null) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, name, role } = session.user;
  return ROLES.includes(role as Role) ? { userId: id, name, role: role as Role } : null;
});

/** For pages: sends anyone who is not signed in to the sign-in screen, which brings them back here when the proxy passed its path on. */
export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect(await signInPath());
  return session;
}

async function signInPath(): Promise<string> {
  const requestPath = (await headers()).get(REQUEST_PATH_HEADER);
  return requestPath ? `/?${new URLSearchParams({ next: requestPath })}` : "/";
}
