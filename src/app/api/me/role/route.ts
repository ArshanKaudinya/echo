import { and, eq, isNull } from "drizzle-orm";
import { ChooseRoleRequest } from "@/contracts/session";
import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { getAccount } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

/** Someone who signed up with Google says once whether they teach or learn; a role never changes after that. */
export async function POST(request: Request) {
  try {
    const account = await getAccount();
    if (!account) return apiError(401, "unauthenticated", "Sign in to continue.");
    const body = ChooseRoleRequest.safeParse(await request.json().catch(() => null));
    if (!body.success) return apiError(400, "invalid_request", "Choose Teacher or Student.");

    const updated = await getDb()
      .update(users)
      .set(
        body.data.role === "student" && body.data.appLanguage
          ? { role: body.data.role, appLanguage: body.data.appLanguage }
          : { role: body.data.role },
      )
      .where(and(eq(users.id, account.userId), isNull(users.role)))
      .returning({ id: users.id });
    if (updated.length === 0) return apiError(409, "conflict", "Your account already has a role.");
    return new Response(null, { status: 204 });
  } catch (error) {
    return failureResponse("role", error);
  }
}
