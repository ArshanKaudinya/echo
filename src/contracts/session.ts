import { z } from "zod";
import { HOME_LANGUAGES, ROLES } from "./enums";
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
});
export type SignInRequest = z.infer<typeof SignInRequest>;

export const SignInResponse = z.object({ user: SessionUser });
export type SignInResponse = z.infer<typeof SignInResponse>;

/** GET /api/session */
export const GetSessionResponse = z.object({ user: SessionUser.nullable() });
export type GetSessionResponse = z.infer<typeof GetSessionResponse>;

/** DELETE /api/session → 204 */

/** GET /api/me */
export const Profile = z.object({
  id: Id,
  name: PersonName,
  role: z.enum(ROLES),
  homeLanguage: z.enum(HOME_LANGUAGES).nullable(),
});
export type Profile = z.infer<typeof Profile>;

export const GetProfileResponse = z.object({ profile: Profile });
export type GetProfileResponse = z.infer<typeof GetProfileResponse>;

/** PATCH /api/me */
export const UpdateProfileRequest = z.object({
  homeLanguage: z.enum(HOME_LANGUAGES).nullable(),
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequest>;

export const UpdateProfileResponse = GetProfileResponse;
export type UpdateProfileResponse = GetProfileResponse;
