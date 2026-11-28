import { UpdateProfileRequest, type UpdateProfileResponse } from "@/contracts/session";
import { getSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";
import { setHomeLanguage } from "@/server/users/profile";

export async function PATCH(request: Request) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to change your home language.");

  const body = UpdateProfileRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) {
    return apiError(400, "invalid_request", "Choose one of Echo's home languages, or English only.");
  }

  try {
    const profile = await setHomeLanguage(user.userId, body.data.homeLanguage);
    if (!profile) return apiError(404, "not_found", "Your account no longer exists. Sign in again.");
    return Response.json({ profile } satisfies UpdateProfileResponse);
  } catch (error) {
    return failureResponse("me", error);
  }
}
