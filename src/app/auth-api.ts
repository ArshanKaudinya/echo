import type { AppLanguage, Role } from "@/contracts/enums";

/**
 * Calls to Better Auth's own endpoints under /api/auth. They reply in Better Auth's error shape (`{ code, message }`),
 * not Echo's, so they don't go through `callApi`; a refused sign-in must also never trigger its expired-session redirect.
 */
export type AuthFailure = "wrong_credentials" | "email_taken" | "weak_password" | "invalid_email" | "too_many_attempts" | "unreachable" | "unexpected";

export type AuthCall<T> = { ok: true; data: T } | { ok: false; failure: AuthFailure };

const FAILURE_BY_CODE: Record<string, AuthFailure> = {
  INVALID_EMAIL_OR_PASSWORD: "wrong_credentials",
  INVALID_PASSWORD: "wrong_credentials",
  USER_NOT_FOUND: "wrong_credentials",
  USER_ALREADY_EXISTS: "email_taken",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "email_taken",
  PASSWORD_TOO_SHORT: "weak_password",
  PASSWORD_TOO_LONG: "weak_password",
  INVALID_EMAIL: "invalid_email",
};

async function postAuth<T>(path: string, body: unknown): Promise<AuthCall<T>> {
  const response = await fetch(`/api/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, failure: "unreachable" };
  const reply: unknown = await response.json().catch(() => null);
  if (response.ok) return { ok: true, data: reply as T };
  if (response.status === 429) return { ok: false, failure: "too_many_attempts" };
  const code = reply && typeof reply === "object" && "code" in reply ? String(reply.code) : "";
  return { ok: false, failure: FAILURE_BY_CODE[code] ?? "unexpected" };
}

export function signUpWithEmail(account: {
  name: string;
  email: string;
  password: string;
  role: Role;
  appLanguage: AppLanguage;
}): Promise<AuthCall<unknown>> {
  return postAuth("sign-up/email", account);
}

export function signInWithEmail(credentials: { email: string; password: string }): Promise<AuthCall<unknown>> {
  return postAuth("sign-in/email", { ...credentials, rememberMe: true });
}

/** Resolves with Google's consent page to send the browser to. A new account picks its role on /welcome in `language`. */
export async function startGoogleSignIn(destination: string, language: AppLanguage): Promise<AuthCall<{ url: string }>> {
  return postAuth<{ url: string }>("sign-in/social", {
    provider: "google",
    callbackURL: destination,
    newUserCallbackURL: `/welcome?lang=${language}`,
    errorCallbackURL: "/?google=failed",
  });
}

export function signOut(): Promise<AuthCall<unknown>> {
  return postAuth("sign-out", {});
}
