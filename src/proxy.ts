import { NextResponse, type NextRequest } from "next/server";
import { REQUEST_PATH_HEADER } from "@/server/auth/request-path-header";
import { getSessionCookie } from "better-auth/cookies";
import { AUTH_COOKIE_PREFIX } from "@/server/auth/auth-cookie";

/** A signed-out visitor to a join, class or lecture link signs in first and comes back to the same link. */
export function signInRedirect(requestUrl: URL, hasSessionCookie: boolean): URL | null {
  if (hasSessionCookie) return null;
  const signIn = new URL("/", requestUrl);
  signIn.searchParams.set("next", requestPath(requestUrl));
  return signIn;
}

/** Passes the requested path on, so `requireSession` can keep it when the cookie turns out to be expired or invalid. */
export function withRequestPath(requestUrl: URL, requestHeaders: Headers): Headers {
  const forwarded = new Headers(requestHeaders);
  forwarded.set(REQUEST_PATH_HEADER, requestPath(requestUrl));
  return forwarded;
}

export function proxy(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const target = signInRedirect(requestUrl, getSessionCookie(request, { cookiePrefix: AUTH_COOKIE_PREFIX }) !== null);
  if (target) return NextResponse.redirect(target);
  return NextResponse.next({ request: { headers: withRequestPath(requestUrl, request.headers) } });
}

function requestPath(url: URL): string {
  return url.pathname + url.search;
}

export const config = { matcher: ["/join", "/classes/:path*"] };
