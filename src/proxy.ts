import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/server/auth/session-cookie";

/** A signed-out visitor to a join link signs in first and comes back to the same link. */
export function signInRedirect(requestUrl: URL, hasSessionCookie: boolean): URL | null {
  if (hasSessionCookie) return null;
  const signIn = new URL("/", requestUrl);
  signIn.searchParams.set("next", requestUrl.pathname + requestUrl.search);
  return signIn;
}

export function proxy(request: NextRequest) {
  const target = signInRedirect(new URL(request.url), request.cookies.has(SESSION_COOKIE));
  return target ? NextResponse.redirect(target) : NextResponse.next();
}

export const config = { matcher: "/join" };
