import { z } from "zod";
import { ANSWER_LANGUAGES, APP_LANGUAGES, ROLES, TEXT_SIZES } from "./enums";
import { Id } from "./common";

export const PersonName = z.string().trim().min(1).max(60);

export const SessionUser = z.object({
  userId: Id,
  name: PersonName,
  role: z.enum(ROLES),
});
export type SessionUser = z.infer<typeof SessionUser>;

/** POST /api/session */
export const SignInRequest = z.object({
  name: PersonName,
  role: z.enum(ROLES),
  /** The language chosen on the sign-in screen; a student's app language starts as this. */
  appLanguage: z.enum(APP_LANGUAGES).optional(),
});
export type SignInRequest = z.infer<typeof SignInRequest>;

export const SignInResponse = z.object({ user: SessionUser });
export type SignInResponse = z.infer<typeof SignInResponse>;

/** DELETE /api/session → 204 */

export const Preferences = z.object({
  appLanguage: z.enum(APP_LANGUAGES),
  answerLanguage: z.enum(ANSWER_LANGUAGES),
  textSize: z.enum(TEXT_SIZES),
});
export type Preferences = z.infer<typeof Preferences>;

/** PATCH /api/me/preferences (student) — any subset of the preferences */
export const UpdatePreferencesRequest = Preferences.partial().refine((body) => Object.keys(body).length > 0, {
  message: "Send at least one preference.",
});
export type UpdatePreferencesRequest = z.infer<typeof UpdatePreferencesRequest>;

export const PreferencesResponse = z.object({ preferences: Preferences });
export type PreferencesResponse = z.infer<typeof PreferencesResponse>;
