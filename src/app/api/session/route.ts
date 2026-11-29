import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { SignInRequest, type SessionUser, type SignInResponse } from "@/contracts/session";
import { endSession, startSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

export async function POST(request: Request) {
  const signIn = SignInRequest.safeParse(await request.json().catch(() => null));
  if (!signIn.success) {
    return apiError(400, "invalid_request", "Enter your name and choose Teacher or Student.");
  }

  const { name, role, appLanguage } = signIn.data;
  try {
    const [row] = await getDb()
      .insert(users)
      .values({ name, role, appLanguage: role === "student" ? appLanguage : undefined })
      .returning({ id: users.id });
    if (!row) throw new Error("Inserting a user returned no row.");
    const user: SessionUser = { userId: row.id, name, role };
    await startSession(user, request);
    return Response.json({ user } satisfies SignInResponse);
  } catch (error) {
    return failureResponse("session", error);
  }
}

export async function DELETE() {
  await endSession();
  return new Response(null, { status: 204 });
}
