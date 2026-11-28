import { Id } from "@/contracts/common";
import type { ClassDoubtResponse } from "@/contracts/student";
import { getSession } from "@/server/auth/session";
import { setVote } from "@/server/doubts/class-doubts";
import { apiError } from "@/server/http/api-error";
import { failureResponse } from "@/server/http/route-failure";

const DOUBT_NOT_FOUND = "That doubt doesn't exist.";

type VoteContext = RouteContext<"/api/doubts/[doubtId]/vote">;

export async function PUT(_request: Request, context: VoteContext) {
  return respond(context, true);
}

export async function DELETE(_request: Request, context: VoteContext) {
  return respond(context, false);
}

async function respond({ params }: VoteContext, voted: boolean): Promise<Response> {
  const user = await getSession();
  if (!user) return apiError(401, "unauthenticated", "Sign in to vote on a doubt.");
  if (user.role !== "student") return apiError(403, "forbidden", "Only students can vote on doubts.");

  const { doubtId } = await params;
  if (!Id.safeParse(doubtId).success) return apiError(404, "not_found", DOUBT_NOT_FOUND);

  try {
    const outcome = await setVote(doubtId, user.userId, voted);
    switch (outcome.kind) {
      case "updated":
        return Response.json({ doubt: outcome.doubt } satisfies ClassDoubtResponse);
      case "doubt_not_found":
        return apiError(404, "not_found", DOUBT_NOT_FOUND);
      case "own_doubt":
        return apiError(409, "conflict", "This is your doubt.");
    }
  } catch (error) {
    return failureResponse("doubts", error);
  }
}
