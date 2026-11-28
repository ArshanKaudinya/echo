import { getDb } from "@/db/client";
import { users } from "@/db/schema";
import { SignInRequest, type GetSessionResponse, type SignInResponse } from "@/contracts/session";
import { endSession, getSession, startSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

export async function GET() {
  return Response.json({ user: await getSession() } satisfies GetSessionResponse);
}

export async function POST(request: Request) {
  const signIn = SignInRequest.safeParse(await request.json().catch(() => null));
  if (!signIn.success) {
    return apiError(400, "invalid_request", "Enter your name and choose Teacher or Student.");
  }

  try {
    const [row] = await getDb()
      .insert(users)
      .values(signIn.data)
      .returning({ id: users.id });
    if (!row) throw new Error("Inserting a user returned no row.");
    const user = { userId: row.id, ...signIn.data };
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
