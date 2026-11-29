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

/** Whoever is signed in. `role` is null until someone who signed up with Google says whether they teach or learn. */
export type Account = { userId: string; name: string; email: string; role: Role | null };

export const WELCOME_PATH = "/welcome";

/** Without a session cookie there is no account, so a signed-out visit never needs the database. */
export const getAccount = cache(async (): Promise<Account | null> => {
  const requestHeaders = await headers();
  if (getSessionCookie(requestHeaders, { cookiePrefix: AUTH_COOKIE_PREFIX }) === null) return null;
  const session = await getAuth().api.getSession({ headers: requestHeaders });
  if (!session) return null;
  const { id, name, email, role } = session.user;
  return { userId: id, name, email, role: ROLES.includes(role as Role) ? (role as Role) : null };
});

/** Someone signed in who has chosen a role; everyone else is treated as signed out by routes and pages. */
export const getSession = cache(async (): Promise<SessionUser | null> => {
  const account = await getAccount();
  return account?.role ? { userId: account.userId, name: account.name, role: account.role } : null;
});

/**
 * For pages: sends anyone who is not signed in to the sign-in screen, which brings them back to this page when the
 * proxy passed its path on, and someone without a role yet to choose one.
 */
export async function requireSession(): Promise<SessionUser> {
  const account = await getAccount();
  if (!account) redirect(await signInPath());
  if (!account.role) redirect(WELCOME_PATH);
  return { userId: account.userId, name: account.name, role: account.role };
}

async function signInPath(): Promise<string> {
  const requestPath = (await headers()).get(REQUEST_PATH_HEADER);
  return requestPath ? `/?${new URLSearchParams({ next: requestPath })}` : "/";
}
