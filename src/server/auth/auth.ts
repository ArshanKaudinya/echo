import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError } from "better-auth/api";
import { APP_LANGUAGES, ROLES, type AppLanguage, type Role } from "@/contracts/enums";
import { getDb } from "@/db/client";
import { authAccounts, authRateLimits, authSessions, authVerifications, users } from "@/db/schema";
import { AUTH_COOKIE_PREFIX } from "./auth-cookie";
import { getSessionSecret } from "./session-secret";

const DAY_SECONDS = 24 * 60 * 60;
const LOCAL_BASE_URL = "http://localhost:3000";
export const MIN_PASSWORD_LENGTH = 8;

/** The hosts Echo answers on: the configured URL, Vercel's deployment URLs and any local port. */
function allowedHosts(): string[] {
  const configured = [process.env.BETTER_AUTH_URL, process.env.VERCEL_PROJECT_PRODUCTION_URL, process.env.VERCEL_URL]
    .filter((value): value is string => Boolean(value))
    .map((value) => (value.includes("://") ? new URL(value).host : value));
  return [...configured, "localhost:*", "127.0.0.1:*"];
}

/**
 * Where Echo answers and over which protocol. The protocol also decides whether cookies are `Secure`: Vercel always
 * serves https, elsewhere the configured URL says, so a local `next start` over http keeps a cookie Safari accepts.
 */
export function authBaseURL() {
  const configuredUrl = process.env.BETTER_AUTH_URL;
  const servedOverHttps = Boolean(process.env.VERCEL) || Boolean(configuredUrl?.startsWith("https://"));
  return {
    allowedHosts: allowedHosts(),
    fallback: configuredUrl || LOCAL_BASE_URL,
    protocol: servedOverHttps ? ("https" as const) : ("http" as const),
  };
}

function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}

function isAppLanguage(value: unknown): value is AppLanguage {
  return APP_LANGUAGES.includes(value as AppLanguage);
}

/** Every account is a teacher or a student from sign-up on; a chosen app language is kept only for a student. */
function newAccountFields(fields: Record<string, unknown>): { role: Role; appLanguage: AppLanguage } {
  if (!isRole(fields.role)) throw new APIError("BAD_REQUEST", { message: "Choose Teacher or Student." });
  const appLanguage = fields.role === "student" && isAppLanguage(fields.appLanguage) ? fields.appLanguage : "en";
  return { role: fields.role, appLanguage };
}

function createAuth() {
  return betterAuth({
    appName: "Echo",
    secret: getSessionSecret(),
    baseURL: authBaseURL(),
    database: drizzleAdapter(getDb(), {
      provider: "pg",
      schema: {
        user: users,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
        rateLimit: authRateLimits,
      },
    }),
    advanced: { database: { generateId: "uuid" }, cookiePrefix: AUTH_COOKIE_PREFIX },
    emailAndPassword: { enabled: true, minPasswordLength: MIN_PASSWORD_LENGTH, autoSignIn: true },
    user: {
      additionalFields: {
        role: { type: "string", required: true, input: true },
        appLanguage: { type: "string", required: false, input: true, defaultValue: "en" },
      },
    },
    session: { expiresIn: 30 * DAY_SECONDS, updateAge: DAY_SECONDS },
    rateLimit: { enabled: true, storage: "database" },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({ data: { ...user, ...newAccountFields(user) } }),
        },
      },
    },
    /** Role and language are chosen once at sign-up; preferences change through Echo's own routes. */
    disabledPaths: ["/update-user"],
  });
}

type Auth = ReturnType<typeof createAuth>;

// Kept on globalThis so every server bundle in the process shares one instance; built on first use, so builds need no env.
const AUTH = Symbol.for("echo.auth");
type ProcessGlobal = typeof globalThis & { [AUTH]?: Auth };

export function getAuth(): Auth {
  const processGlobal = globalThis as ProcessGlobal;
  processGlobal[AUTH] ??= createAuth();
  return processGlobal[AUTH];
}
