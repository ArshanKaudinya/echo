import { getDb, isDatabaseConfigured } from "@/db/client";
import { users } from "@/db/schema";
import { SignInRequest, type GetSessionResponse, type SignInResponse } from "@/contracts/session";
import { endSession, getSession, startSession } from "@/server/auth/session";
import { apiError } from "@/server/http/api-error";

export async function GET() {
  return Response.json({ user: await getSession() } satisfies GetSessionResponse);
}

export async function POST(request: Request) {
  const signIn = SignInRequest.safeParse(await request.json().catch(() => null));
  if (!signIn.success) {
    return apiError(400, "invalid_request", "Enter your name and choose Teacher or Student.");
  }

  const userId = isDatabaseConfigured() ? await insertUser(signIn.data) : null;
  if (!userId) {
    return apiError(
      503,
      "database_unavailable",
      "Echo can't reach its database right now, so sign-in is paused. Please try again soon.",
    );
  }

  const user = { userId, ...signIn.data };
  await startSession(user, request);
  return Response.json({ user } satisfies SignInResponse);
}

export async function DELETE() {
  await endSession();
  return new Response(null, { status: 204 });
}

async function insertUser({ name, role }: SignInRequest): Promise<string | null> {
  try {
    const [row] = await getDb().insert(users).values({ name, role }).returning({ id: users.id });
    return row?.id ?? null;
  } catch (error) {
    console.error("[session] could not create user", error);
    return null;
  }
}
