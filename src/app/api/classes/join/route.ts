import { JoinClassRequest, type JoinClassResponse } from "@/contracts/classes";
import { getSession } from "@/server/auth/session";
import { joinClassByCode } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { enforceRateLimit } from "@/server/http/rate-limit";
import { failureResponse } from "@/server/http/route-failure";

export async function POST(request: Request) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to join a class.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can join classes.");

  const body = JoinClassRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "A class code is six letters or digits.");

  const limited = await enforceRateLimit("classJoin", user.userId);
  if (limited) return limited;

  try {
    const joined = await joinClassByCode(user, body.data.code);
    if (!joined) return apiError(404, "not_found", "No class has that code.");
    return Response.json(joined satisfies JoinClassResponse);
  } catch (error) {
    return failureResponse("classes", error);
  }
}
