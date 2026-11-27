import { JoinClassRequest, type JoinClassResponse } from "@/contracts/classes";
import { getSession } from "@/server/auth/session";
import { joinClassByCode } from "@/server/classes/classes";
import { apiError } from "@/server/http/api-error";
import { databaseUnavailable } from "@/server/http/database-unavailable";

export async function POST(request: Request) {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to join a class.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can join classes.");

  const body = JoinClassRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return apiError(400, "invalid_request", "A class code is six letters or digits.");

  try {
    const joined = await joinClassByCode(user, body.data.code);
    if (!joined) return apiError(404, "not_found", "No class has that code.");
    return Response.json({ class: joined } satisfies JoinClassResponse);
  } catch (error) {
    return databaseUnavailable("classes", error);
  }
}
