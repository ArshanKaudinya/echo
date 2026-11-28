import { Id } from "@/contracts/common";
import type { DoubtResponse } from "@/contracts/doubts";
import { getSession } from "@/server/auth/session";
import { addMeToo, removeMeToo, type MeTooOutcome } from "@/server/doubts/doubt-wall";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

type MeTooContext = RouteContext<"/api/doubts/[doubtId]/me-too">;

export async function PUT(_request: Request, context: MeTooContext) {
  return respond(context, addMeToo);
}

export async function DELETE(_request: Request, context: MeTooContext) {
  return respond(context, removeMeToo);
}

async function respond(
  { params }: MeTooContext,
  change: (doubtId: string, studentId: string) => Promise<MeTooOutcome>,
): Promise<Response> {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to tap “Me too”.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can tap “Me too”.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    const outcome = await change(doubtId, user.userId);
    switch (outcome.kind) {
      case "updated":
        return Response.json({ doubt: outcome.doubt } satisfies DoubtResponse);
      case "doubt_not_found":
        return apiError(404, "not_found", DOUBT_NOT_FOUND);
      case "own_doubt":
        return apiError(409, "conflict", "This is your doubt.");
    }
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
