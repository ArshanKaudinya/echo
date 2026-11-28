import { UpdatePreferencesRequest, type PreferencesResponse } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { updatePreferences } from "@/server/users/preferences";

export async function PATCH(request: Request) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to change your settings.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students have these settings.");

  const body = UpdatePreferencesRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "Choose at least one setting from Echo's options.");

  try {
    const preferences = await updatePreferences(user.userId, body.data);
    if (!preferences) return apiError(404, "not_found", "Your account no longer exists. Sign in again.");
    return Response.json({ preferences } satisfies PreferencesResponse);
  } catch (error) {
    return failureResponse("me", error);
  }
}
